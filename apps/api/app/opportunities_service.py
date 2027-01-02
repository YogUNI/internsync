"""Eksplor Magang discovery service: DB feed + deterministic matching + Google CSE (ADR 0016).

Privacy & Golden Rules:
- Golden Rule #1 & #3: profile matching runs 100% deterministically in-process; user profiles
  or PII are NEVER transmitted to Google CSE or any external provider.
- Golden Rule #4 (ADR 0016): zero scraping; live search uses only the official Google Custom
  Search JSON API with 6-12h Supabase caching and graceful fallback to `opportunity_feed`.
"""

from __future__ import annotations

import hashlib
import logging
import re
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any, Protocol
from urllib.parse import urlparse

import httpx
from internsync_ai.discovery import (
    OpportunityRecord,
    StudentDiscoveryProfile,
    build_smart_radar_links,
    rank_opportunities,
)
from internsync_ai.preprocess.pii import redact_pii

from app.config import Settings
from app.confirm_service import _infer_domain, _platform_from_url, _safe_http_url
from app.db import SupabaseAdmin, SupabaseError
from app.schemas.opportunities import (
    MatchBreakdownOut,
    OpportunitiesResponse,
    OpportunityItemOut,
    RadarLinkOut,
)

logger = logging.getLogger("internsync.opportunities")

GOOGLE_CSE_ENDPOINT = "https://www.googleapis.com/customsearch/v1"
_WORK_MODE_HINTS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("remote", ("remote", "wfh", "work from home", "daring")),
    ("hybrid", ("hybrid", "hibrida")),
    ("onsite", ("onsite", "on-site", "wfo", "di kantor")),
)
_SPLIT_TITLE_RE = re.compile(r"\s[-|–—]\s")


class GoogleCseClient(Protocol):
    async def search(self, query: str, *, num: int = 8) -> list[dict[str, Any]]: ...

    async def aclose(self) -> None: ...


class HttpGoogleCseClient:
    """Official Google Programmable Search Engine JSON API client (0 scraping)."""

    def __init__(
        self,
        *,
        api_key: str,
        cx: str,
        timeout_seconds: float = 6.0,
    ) -> None:
        self._api_key = api_key.strip()
        self._cx = cx.strip()
        self._client = httpx.AsyncClient(timeout=timeout_seconds)

    async def search(self, query: str, *, num: int = 8) -> list[dict[str, Any]]:
        cleaned_q = " ".join(query.strip().split())[:120]
        if not cleaned_q:
            return []
        search_q = (
            cleaned_q
            if "magang" in cleaned_q.lower() or "intern" in cleaned_q.lower()
            else f"lowongan magang {cleaned_q}"
        )
        response = await self._client.get(
            GOOGLE_CSE_ENDPOINT,
            params={
                "key": self._api_key,
                "cx": self._cx,
                "q": search_q,
                "num": str(max(1, min(10, num))),
                "gl": "id",
                "hl": "id",
            },
        )
        response.raise_for_status()
        payload = response.json()
        raw_items = payload.get("items") if isinstance(payload, dict) else None
        if not isinstance(raw_items, list):
            return []
        return [item for item in raw_items if isinstance(item, dict)]

    async def aclose(self) -> None:
        await self._client.aclose()


def _parse_date(raw: Any) -> date | None:
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        return date.fromisoformat(raw.strip()[:10])
    except ValueError:
        return None


def _str_tuple(raw: Any) -> tuple[str, ...]:
    if not isinstance(raw, list):
        return ()
    return tuple(str(x).strip() for x in raw if isinstance(x, str) and x.strip())


def _detect_work_mode(text: str) -> str:
    lowered = text.lower()
    for mode, hints in _WORK_MODE_HINTS:
        if any(h in lowered for h in hints):
            return mode
    return "tidak_disebutkan"


def _row_to_record(row: dict[str, Any]) -> OpportunityRecord:
    min_sem_raw = row.get("min_semester")
    min_sem = int(min_sem_raw) if isinstance(min_sem_raw, (int, float)) else None
    min_gpa_raw = row.get("min_gpa")
    min_gpa = float(min_gpa_raw) if isinstance(min_gpa_raw, (int, float)) else None
    dur_raw = row.get("duration_months")
    dur = float(dur_raw) if isinstance(dur_raw, (int, float)) else None

    return OpportunityRecord(
        id=str(row.get("id") or row.get("slug") or uuid.uuid4()),
        slug=str(row.get("slug") or ""),
        title=str(row.get("title") or "Lowongan Magang"),
        company=str(row.get("company") or "Perusahaan Indonesia"),
        domain=str(row.get("domain") or "lainnya"),
        location=str(row.get("location") or "Indonesia"),
        work_mode=str(row.get("work_mode") or "tidak_disebutkan"),
        program_type=str(row.get("program_type") or "mandiri"),
        min_semester=min_sem,
        min_gpa=min_gpa,
        duration_months=dur,
        majors=_str_tuple(row.get("majors")),
        skills=_str_tuple(row.get("skills")),
        required_documents=_str_tuple(row.get("required_documents")) or ("cv",),
        deadline=_parse_date(row.get("deadline")),
        source_platform=str(row.get("source_platform") or "INTERNSYNC"),
        source_url=_safe_http_url(row.get("source_url")),
        source_type=str(row.get("source_type") or "curated"),
        description=str(row.get("description") or ""),
    )


def cse_item_to_record(item: dict[str, Any]) -> OpportunityRecord | None:
    """Convert one Google CSE search result into a sanitized `OpportunityRecord`."""
    safe_url = _safe_http_url(item.get("link"))
    raw_title = str(item.get("title") or "").strip()
    raw_snippet = str(item.get("snippet") or "").strip()
    if not safe_url or not raw_title:
        return None

    clean_title = redact_pii(raw_title).strip()
    clean_snippet = redact_pii(" ".join(raw_snippet.split())).strip()
    parts = [p.strip() for p in _SPLIT_TITLE_RE.split(clean_title) if p.strip()]
    title = parts[0][:140] if parts else clean_title[:140]
    platform = _platform_from_url(safe_url)
    host = urlparse(safe_url).netloc.lower().removeprefix("www.")
    company = (
        parts[1][:120]
        if len(parts) >= 2 and parts[1].lower() not in {"glints", "dealls", "linkedin", "kalibrr"}
        else (platform if platform != "Komunitas INTERNSYNC" else host)
    )
    fake_result = {
        "position": {"value": title},
        "field_area": {"value": clean_snippet[:160]},
    }
    domain = _infer_domain(fake_result)
    work_mode = _detect_work_mode(f"{title} {clean_snippet}")
    slug_digest = hashlib.sha256(safe_url.encode("utf-8")).hexdigest()[:16]
    description = clean_snippet or f"Info lowongan magang {title} dari {platform}."

    return OpportunityRecord(
        id=f"cse-{slug_digest}",
        slug=f"cse-{slug_digest}",
        title=title,
        company=company,
        domain=domain,
        location="Indonesia",
        work_mode=work_mode,
        program_type="mandiri",
        majors=(),
        skills=(),
        required_documents=("cv",),
        deadline=None,
        source_platform=platform if platform != "Komunitas INTERNSYNC" else host,
        source_url=safe_url,
        source_type="google_cse",
        description=description[:600],
    )


def _record_to_cache_dict(record: OpportunityRecord) -> dict[str, Any]:
    return {
        "id": record.id,
        "slug": record.slug,
        "title": record.title,
        "company": record.company,
        "domain": record.domain,
        "location": record.location,
        "work_mode": record.work_mode,
        "program_type": record.program_type,
        "majors": list(record.majors),
        "skills": list(record.skills),
        "required_documents": list(record.required_documents),
        "deadline": record.deadline.isoformat() if record.deadline else None,
        "source_platform": record.source_platform,
        "source_url": record.source_url,
        "source_type": "google_cse",
        "description": record.description,
    }


def _query_hash(query: str, domain: str | None, work_mode: str | None) -> str:
    key = "|".join(
        [
            " ".join(query.strip().lower().split()),
            (domain or "").strip().lower(),
            (work_mode or "").strip().lower(),
        ]
    )
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


class OpportunitiesService:
    """Orchestrates `opportunity_feed`, profile ranking, Google CSE cache, and radar links."""

    def __init__(
        self,
        *,
        settings: Settings,
        admin: SupabaseAdmin | None,
        cse_client: GoogleCseClient | None = None,
    ) -> None:
        self._settings = settings
        self._admin = admin
        if cse_client is not None:
            self._cse: GoogleCseClient | None = cse_client
        elif settings.google_cse_api_key.strip() and settings.google_cse_cx.strip():
            self._cse = HttpGoogleCseClient(
                api_key=settings.google_cse_api_key,
                cx=settings.google_cse_cx,
            )
        else:
            self._cse = None

    async def aclose(self) -> None:
        if self._cse is not None:
            await self._cse.aclose()

    @property
    def google_cse_active(self) -> bool:
        return self._cse is not None

    async def list_opportunities(
        self,
        *,
        user_id: uuid.UUID | None,
        query: str = "",
        domain: str | None = None,
        work_mode: str | None = None,
        source_type: str | None = None,
        include_live: bool = True,
        limit: int = 24,
    ) -> OpportunitiesResponse:
        clean_q = " ".join(query.strip().split())[:120]
        profile = await self._load_student_profile(user_id) if user_id else None
        feed_records = await self._load_feed_records(
            domain=domain,
            work_mode=work_mode,
            source_type=source_type,
        )

        live_records: list[OpportunityRecord] = []
        from_cache = False
        if (
            include_live
            and clean_q
            and self._cse is not None
            and (source_type in (None, "", "all", "google_cse"))
        ):
            live_records, from_cache = await self._search_cse_with_cache(
                query=clean_q,
                domain=domain,
                work_mode=work_mode,
            )

        merged = self._merge_unique(feed_records, live_records)
        ranked = rank_opportunities(
            merged,
            profile=profile,
            query=clean_q,
            domain=domain,
            work_mode=work_mode,
            source_type=source_type,
        )
        sliced = ranked[: max(1, min(50, limit))]

        sources_used: list[str] = []
        for item in sliced:
            st = item.opportunity.source_type
            if st not in sources_used:
                sources_used.append(st)

        radar = build_smart_radar_links(
            query=clean_q,
            profile=profile,
            domain=domain,
            work_mode=work_mode,
        )

        return OpportunitiesResponse(
            items=[self._to_item_out(r) for r in sliced],
            total=len(ranked),
            radar_links=[
                RadarLinkOut(
                    platform=link.platform,
                    label=link.label,
                    query=link.query,
                    url=link.url,
                )
                for link in radar
            ],
            sources_used=sources_used,
            google_cse_active=self.google_cse_active,
            profile_applied=bool(profile and profile.is_populated),
            from_cache=from_cache,
        )

    async def _load_student_profile(
        self, user_id: uuid.UUID
    ) -> StudentDiscoveryProfile | None:
        if self._admin is None:
            return None
        try:
            row = await self._admin.select_one(
                "profiles",
                params={
                    "user_id": f"eq.{user_id}",
                    "select": (
                        "program_name,semester,gpa,interests,skills,"
                        "documents_owned,final_year"
                    ),
                },
            )
        except SupabaseError as exc:
            logger.warning(
                "opportunities_profile_load_failed",
                extra={"reason": type(exc).__name__},
            )
            return None
        if not row:
            return None
        sem_raw = row.get("semester")
        gpa_raw = row.get("gpa")
        return StudentDiscoveryProfile(
            program_name=str(row["program_name"]).strip() if row.get("program_name") else None,
            semester=int(sem_raw) if isinstance(sem_raw, (int, float)) else None,
            gpa=float(gpa_raw) if isinstance(gpa_raw, (int, float)) else None,
            interests=_str_tuple(row.get("interests")),
            skills=_str_tuple(row.get("skills")),
            documents_owned=_str_tuple(row.get("documents_owned")),
            final_year=bool(row.get("final_year", False)),
        )

    async def _load_feed_records(
        self,
        *,
        domain: str | None = None,
        work_mode: str | None = None,
        source_type: str | None = None,
    ) -> list[OpportunityRecord]:
        if self._admin is None:
            return []
        norm_source = (source_type or "").strip().lower()
        if norm_source == "google_cse":
            return []
        params: dict[str, str] = {
            "is_active": "eq.true",
            "order": "created_at.desc",
        }
        norm_domain = (domain or "").strip().lower()
        if norm_domain and norm_domain != "all":
            params["domain"] = f"eq.{norm_domain}"
        norm_mode = (work_mode or "").strip().lower()
        if norm_mode and norm_mode != "all":
            params["work_mode"] = f"eq.{norm_mode}"
        if norm_source and norm_source != "all":
            params["source_type"] = f"eq.{norm_source}"
        try:
            rows = await self._admin.select(
                "opportunity_feed",
                params=params,
                limit=200,
            )
        except SupabaseError as exc:
            logger.warning(
                "opportunities_feed_load_failed",
                extra={"reason": type(exc).__name__},
            )
            return []

        now_utc = datetime.now(UTC)
        records: list[OpportunityRecord] = []
        for row in rows:
            exp_raw = row.get("expires_at")
            if isinstance(exp_raw, str) and exp_raw.strip():
                try:
                    exp_dt = datetime.fromisoformat(exp_raw.replace("Z", "+00:00"))
                    if exp_dt <= now_utc:
                        continue
                except ValueError:
                    pass
            records.append(_row_to_record(row))
        return records

    async def _search_cse_with_cache(
        self,
        *,
        query: str,
        domain: str | None,
        work_mode: str | None,
    ) -> tuple[list[OpportunityRecord], bool]:
        assert self._cse is not None
        q_hash = _query_hash(query, domain, work_mode)
        now_utc = datetime.now(UTC)

        if self._admin is not None:
            try:
                cached = await self._admin.select_one(
                    "opportunity_search_cache",
                    params={
                        "query_hash": f"eq.{q_hash}",
                        "expires_at": f"gt.{now_utc.isoformat()}",
                    },
                )
                if cached and isinstance(cached.get("items"), list):
                    return (
                        [
                            _row_to_record(item)
                            for item in cached["items"]
                            if isinstance(item, dict)
                        ],
                        True,
                    )
            except SupabaseError as exc:
                logger.warning(
                    "opportunities_cache_read_failed",
                    extra={"reason": type(exc).__name__},
                )

        # Build strictly PII-free public search query
        q_parts = [redact_pii(query).strip()]
        if work_mode in ("remote", "hybrid", "onsite"):
            q_parts.append(work_mode)
        effective_q = " ".join(p for p in q_parts if p)

        try:
            raw_items = await self._cse.search(effective_q, num=8)
        except (httpx.HTTPError, ValueError, RuntimeError) as exc:
            logger.warning(
                "google_cse_search_failed",
                extra={"reason": type(exc).__name__},
            )
            return [], False

        records = [
            rec
            for item in raw_items
            if (rec := cse_item_to_record(item)) is not None
        ]

        if self._admin is not None:
            ttl_hours = max(1, min(24, self._settings.google_cse_cache_ttl_hours))
            exp_at = (now_utc + timedelta(hours=ttl_hours)).isoformat()
            try:
                await self._admin.upsert(
                    "opportunity_search_cache",
                    [
                        {
                            "query_hash": q_hash,
                            "query_text": effective_q[:160],
                            "provider": "google_cse",
                            "items": [_record_to_cache_dict(r) for r in records],
                            "expires_at": exp_at,
                        }
                    ],
                    on_conflict="query_hash",
                )
            except SupabaseError as exc:
                logger.warning(
                    "opportunities_cache_write_failed",
                    extra={"reason": type(exc).__name__},
                )

        return records, False

    @staticmethod
    def _merge_unique(
        primary: list[OpportunityRecord], secondary: list[OpportunityRecord]
    ) -> list[OpportunityRecord]:
        seen_slugs: set[str] = set()
        seen_urls: set[str] = set()
        merged: list[OpportunityRecord] = []
        for rec in (*primary, *secondary):
            if rec.slug and rec.slug in seen_slugs:
                continue
            norm_url = rec.source_url.rstrip("/").lower() if rec.source_url else ""
            if norm_url and rec.source_type == "google_cse" and norm_url in seen_urls:
                continue
            if rec.slug:
                seen_slugs.add(rec.slug)
            if norm_url:
                seen_urls.add(norm_url)
            merged.append(rec)
        return merged

    @staticmethod
    def _to_item_out(ranked: Any) -> OpportunityItemOut:
        opp: OpportunityRecord = ranked.opportunity
        match_out: MatchBreakdownOut | None = None
        if ranked.match is not None:
            m = ranked.match
            match_out = MatchBreakdownOut(
                score=m.score,
                label=m.label,
                reasons=list(m.reasons),
                matched_skills=list(m.matched_skills),
                missing_skills=list(m.missing_skills),
                major_fit=m.major_fit,
                semester_fit=m.semester_fit,
                gpa_fit=m.gpa_fit,
            )
        source_type = (
            opp.source_type
            if opp.source_type in ("curated", "community_optin", "google_cse")
            else "curated"
        )
        return OpportunityItemOut(
            id=opp.id,
            slug=opp.slug,
            title=opp.title,
            company=opp.company,
            domain=opp.domain,
            location=opp.location,
            work_mode=opp.work_mode,
            program_type=opp.program_type,
            min_semester=opp.min_semester,
            min_gpa=opp.min_gpa,
            duration_months=opp.duration_months,
            majors=list(opp.majors),
            skills=list(opp.skills),
            required_documents=list(opp.required_documents),
            deadline=opp.deadline.isoformat() if opp.deadline else None,
            source_platform=opp.source_platform,
            source_url=opp.source_url,
            source_type=source_type,  # type: ignore[arg-type]
            description=opp.description,
            match=match_out,
            keyword_score=float(ranked.keyword_score),
        )

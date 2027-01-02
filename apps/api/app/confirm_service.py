"""Extraction confirmation: corrections → postings in one transaction (docs/10 3.9)."""

from __future__ import annotations

import hashlib
import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from typing import Any
from urllib.parse import urlparse

from internsync_ai.models import (
    JOB_REQUIREMENT_FIELDS,
    Field,
    JobRequirements,
    empty_requirements,
)
from internsync_ai.preprocess.hash import text_hash as compute_text_hash
from internsync_ai.preprocess.pii import redact_pii
from pydantic import ValidationError

from app.db import SupabaseAdmin, SupabaseError
from app.errors import ProblemError
from app.guest_ticket import GuestTickets
from app.schemas.extraction import (
    ConfirmRequest,
    Correction,
    GuestConfirmRequest,
    ManualConfirmRequest,
)

logger = logging.getLogger("internsync.confirm")

STORED_TEXT_CONSENT = "store_posting_text"
DATE_FIELDS = ("deadline", "start_date")
COMMUNITY_DEFAULT_TTL_DAYS = 45
COMMUNITY_DEADLINE_GRACE_DAYS = 3

_DOMAIN_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    (
        "data",
        (
            "data",
            "analyst",
            "analytics",
            "machine learning",
            "statistika",
            "sains data",
            "bi",
            "tableau",
            "power bi",
        ),
    ),
    (
        "desain",
        (
            "ui/ux",
            "ui ux",
            "desain",
            "design",
            "dkv",
            "figma",
            "grafis",
            "video",
            "motion",
            "photoshop",
            "illustrator",
        ),
    ),
    (
        "teknologi",
        (
            "software",
            "frontend",
            "backend",
            "fullstack",
            "developer",
            "engineer",
            "programmer",
            "mobile",
            "qa",
            "devops",
            "it ",
            "cyber",
            "informatika",
            "react",
            "python",
            "golang",
            "kotlin",
        ),
    ),
    (
        "pemasaran",
        (
            "marketing",
            "pemasaran",
            "social media",
            "media sosial",
            "copywriting",
            "content",
            "seo",
            "pr ",
            "public relations",
            "humas",
            "komunikasi",
            "e-commerce",
            "brand",
        ),
    ),
    (
        "keuangan",
        (
            "akuntansi",
            "accounting",
            "finance",
            "keuangan",
            "tax",
            "pajak",
            "perpajakan",
            "audit",
            "treasury",
            "perbankan",
        ),
    ),
    (
        "sdm",
        (
            "human resource",
            "hr ",
            "hrd",
            "people",
            "talent",
            "rekrutmen",
            "psikologi",
            "learning",
            "manajemen sdm",
        ),
    ),
    ("hukum", ("legal", "hukum", "compliance", "kepatuhan", "regulatory")),
    (
        "teknik",
        (
            "teknik industri",
            "teknik mesin",
            "teknik elektro",
            "teknik sipil",
            "teknik kimia",
            "manufaktur",
            "autocad",
            "energy",
        ),
    ),
    (
        "bisnis",
        (
            "business",
            "bisnis",
            "product management",
            "project management",
            "operations",
            "operasional",
            "supply chain",
            "sales",
            "partnership",
            "manajemen",
        ),
    ),
)

_PLATFORM_HOSTS: tuple[tuple[str, str], ...] = (
    ("glints.com", "Glints"),
    ("dealls.com", "Dealls"),
    ("kalibrr.com", "Kalibrr"),
    ("jobstreet", "JobStreet"),
    ("linkedin.com", "LinkedIn"),
    ("karirhub.kemnaker.go.id", "Karirhub Kemnaker"),
    ("magenta.bumn.go.id", "Magenta BUMN"),
    ("instagram.com", "Instagram"),
)


@dataclass(frozen=True)
class ConfirmOutcome:
    posting_id: uuid.UUID
    shared_to_community: bool = False


def apply_corrections(
    result: dict[str, Any], corrections: list[Correction]
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Apply user edits to the extracted fields and return an audit trail.

    A corrected field is user-confirmed: status `ditemukan` (or `tidak_disebutkan`
    when cleared), confidence 1.0, and the old evidence is dropped because it
    quoted the old value.
    """
    try:
        requirements = JobRequirements.model_validate(result)
    except ValidationError as exc:
        raise ProblemError(
            422, "validation_error", "Validation error", "Hasil ekstraksi tidak valid."
        ) from exc

    audit: list[dict[str, Any]] = []
    for correction in corrections:
        name = correction.field
        if name not in JOB_REQUIREMENT_FIELDS:
            raise ProblemError(
                422, "validation_error", "Validation error", f"Bidang tidak dikenal: {name}."
            )
        old_value = getattr(requirements, name).value
        value = correction.new_value

        if name in DATE_FIELDS and value is not None:
            if not isinstance(value, str):
                raise ProblemError(
                    422, "validation_error", "Validation error", f"{name} harus YYYY-MM-DD."
                )
            try:
                date.fromisoformat(value)
            except ValueError as exc:
                raise ProblemError(
                    422, "validation_error", "Validation error", f"{name} harus YYYY-MM-DD."
                ) from exc

        confirmed = Field[Any](
            value=value,
            status="ditemukan" if value is not None else "tidak_disebutkan",
            confidence=1.0,
            evidence=[],
        )
        candidate = requirements.model_copy(update={name: confirmed})
        try:
            requirements = JobRequirements.model_validate(
                candidate.model_dump(mode="json")
            )
        except ValidationError as exc:
            raise ProblemError(
                422,
                "validation_error",
                "Validation error",
                f"Nilai tidak valid untuk bidang {name}.",
            ) from exc

        audit.append({"field": name, "old_value": old_value, "new_value": value})

    return requirements.model_dump(mode="json"), audit


def _value(result: dict[str, Any], name: str) -> Any:
    field = result.get(name)
    if isinstance(field, dict):
        return field.get("value")
    return None


def _as_text(value: Any) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def _posting_deadline(result: dict[str, Any]) -> date | None:
    raw = _value(result, "deadline")
    if not isinstance(raw, str):
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError:
        return None


def _as_str_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    out: list[str] = []
    for item in value:
        if isinstance(item, str) and item.strip():
            cleaned = item.strip().lower()
            if cleaned not in out:
                out.append(cleaned)
    return out


def _safe_http_url(raw: Any) -> str | None:
    if not isinstance(raw, str):
        return None
    cleaned = raw.strip()
    if not cleaned:
        return None
    parsed = urlparse(cleaned)
    if parsed.scheme in ("http", "https") and parsed.netloc:
        return cleaned
    return None


def _platform_from_url(url: str | None) -> str:
    if not url:
        return "Komunitas INTERNSYNC"
    host = urlparse(url).netloc.lower()
    for needle, label in _PLATFORM_HOSTS:
        if needle in host:
            return label
    return "Komunitas INTERNSYNC"


def _infer_domain(result: dict[str, Any]) -> str:
    bag_parts: list[str] = []
    for key in ("field_area", "position"):
        txt = _as_text(_value(result, key))
        if txt:
            bag_parts.append(txt.lower())
    for key in ("accepted_majors", "required_skills", "preferred_skills"):
        bag_parts.extend(_as_str_list(_value(result, key)))
    haystack = " ".join(bag_parts) + " "
    for domain, keywords in _DOMAIN_KEYWORDS:
        if any(kw in haystack for kw in keywords):
            return domain
    return "lainnya"


def build_community_feed_row(
    *,
    result: dict[str, Any],
    job_type: str,
    text_hash: str,
    source_ref: Any,
) -> dict[str, Any] | None:
    """Build a strictly anonymized, PII-redacted `opportunity_feed` row (0 user_id/PII)."""
    title = _as_text(_value(result, "position"))
    company = _as_text(_value(result, "company"))
    if not title or not company:
        return None

    clean_title = redact_pii(title).strip()
    clean_company = redact_pii(company).strip()
    if not clean_title or not clean_company:
        return None

    location = _as_text(_value(result, "location")) or "Indonesia"
    work_mode_raw = _as_text(_value(result, "work_mode")) or "tidak_disebutkan"
    work_mode = (
        work_mode_raw
        if work_mode_raw in ("remote", "hybrid", "onsite", "tidak_disebutkan")
        else "tidak_disebutkan"
    )
    program_type = (
        job_type
        if job_type in ("mandiri", "wajib_kuliah", "program_resmi", "tidak_jelas")
        else "mandiri"
    )

    min_sem_raw = _value(result, "min_semester")
    min_semester: int | None = None
    if isinstance(min_sem_raw, int) and 1 <= min_sem_raw <= 14:
        min_semester = min_sem_raw

    min_gpa_raw = _value(result, "min_gpa")
    min_gpa: float | None = None
    if isinstance(min_gpa_raw, (int, float)) and 0.0 <= float(min_gpa_raw) <= 4.0:
        min_gpa = round(float(min_gpa_raw), 2)

    dur_raw = _value(result, "duration_months")
    duration_months: float | None = None
    if isinstance(dur_raw, (int, float)) and float(dur_raw) > 0:
        duration_months = round(float(dur_raw), 1)

    majors = _as_str_list(_value(result, "accepted_majors"))[:12]
    skills = _as_str_list(_value(result, "required_skills"))[:16]
    required_docs = _as_str_list(_value(result, "required_documents"))[:10] or ["cv"]
    deadline = _posting_deadline(result)

    now_utc = datetime.now(UTC)
    if deadline is not None:
        # B-12: Never publish or resurrect already-expired postings to community feed.
        if deadline < now_utc.date():
            return None
        exp_dt = datetime.combine(
            deadline + timedelta(days=COMMUNITY_DEADLINE_GRACE_DAYS),
            time(23, 59, 59),
            tzinfo=UTC,
        )
    else:
        exp_dt = now_utc + timedelta(days=COMMUNITY_DEFAULT_TTL_DAYS)

    safe_url = _safe_http_url(source_ref)
    summary_parts = [f"Lowongan {clean_title} di {clean_company} ({location})."]
    if work_mode != "tidak_disebutkan":
        summary_parts.append(f"Sistem kerja: {work_mode}.")
    if min_semester is not None:
        summary_parts.append(f"Minimal semester {min_semester}.")
    if min_gpa is not None:
        summary_parts.append(f"IPK minimal {min_gpa:.2f}.")
    if majors:
        summary_parts.append(f"Jurusan: {', '.join(majors[:6])}.")
    if skills:
        summary_parts.append(f"Keterampilan: {', '.join(skills[:8])}.")
    if duration_months is not None:
        summary_parts.append(f"Durasi sekitar {duration_months:g} bulan.")
    if deadline is not None:
        summary_parts.append(f"Tenggat pendaftaran: {deadline.isoformat()}.")
    description = redact_pii(" ".join(summary_parts))

    slug_key = (text_hash.strip() or uuid.uuid4().hex)[:16]
    return {
        "slug": f"community-{slug_key}",
        "title": clean_title[:160],
        "company": clean_company[:160],
        "domain": _infer_domain(result),
        "location": redact_pii(location).strip()[:120] or "Indonesia",
        "work_mode": work_mode,
        "program_type": program_type,
        "min_semester": min_semester,
        "min_gpa": min_gpa,
        "duration_months": duration_months,
        "majors": majors,
        "skills": skills,
        "required_documents": required_docs,
        "deadline": deadline.isoformat() if deadline else None,
        "source_platform": _platform_from_url(safe_url),
        "source_url": safe_url,
        "source_type": "community_optin",
        "description": description[:1200],
        "is_active": True,
        "expires_at": exp_dt.isoformat(),
    }


class ConfirmService:
    """Writes extraction confirmation rows through the `confirm_extraction` RPC."""

    def __init__(
        self, *, admin: SupabaseAdmin | None, tickets: GuestTickets | None
    ) -> None:
        self._admin = admin
        self._tickets = tickets

    def _require_admin(self) -> SupabaseAdmin:
        if self._admin is None:
            raise ProblemError(
                503, "internal_error", "Service unavailable", "Penyimpanan belum siap."
            )
        return self._admin

    async def confirm_user(
        self, extraction_id: uuid.UUID, user_id: uuid.UUID, request: ConfirmRequest
    ) -> ConfirmOutcome:
        admin = self._require_admin()
        stored = await admin.select_one(
            "extractions",
            params={"id": f"eq.{extraction_id}", "user_id": f"eq.{user_id}"},
        )
        if stored is None:
            raise ProblemError(404, "not_found", "Not found", "Ekstraksi tidak ditemukan.")
        if stored.get("status") == "confirmed":
            raise ProblemError(409, "conflict", "Conflict", "Ekstraksi sudah dikonfirmasi.")

        result, audit = apply_corrections(dict(stored.get("result") or {}), request.corrections)
        digest = str(stored.get("text_hash") or "")
        source_type = str(stored.get("source_type") or "text")
        doc_kind = str(stored.get("doc_kind") or "lowongan")
        source_ref = stored.get("source_ref")
        source_text = await self._source_text(
            user_id, request.source_text, digest, source_type=source_type
        )

        posting_id = await self._persist(
            admin,
            user_id=user_id,
            extraction_id=extraction_id,
            result=result,
            audit=audit,
            request=request,
            source_text=source_text,
            doc_kind=doc_kind,
            source_type=source_type,
            source_ref=source_ref,
            text_hash=digest,
            pipeline_version=str(stored.get("pipeline_version") or "0.1.0"),
        )
        shared = await self._maybe_share_community(
            admin,
            enabled=request.share_to_community and doc_kind == "lowongan",
            result=result,
            job_type=request.job_type,
            text_hash=digest,
            source_ref=source_ref,
        )
        return ConfirmOutcome(posting_id=posting_id, shared_to_community=shared)

    async def confirm_guest(
        self, user_id: uuid.UUID, request: GuestConfirmRequest
    ) -> ConfirmOutcome:
        if self._tickets is None:
            raise ProblemError(
                503, "internal_error", "Service unavailable", "Tiket tamu belum siap."
            )
        admin = self._require_admin()
        payload, jti = self._tickets.decode_with_jti(request.ticket)
        if self._tickets.is_spent(jti):
            raise ProblemError(
                409,
                "ticket_already_used",
                "Tiket sudah digunakan",
                "Hasil bedah dari tiket tamu ini sudah pernah disimpan.",
            )

        raw_result = payload.get("result")
        if not isinstance(raw_result, dict):
            raise ProblemError(422, "validation_error", "Validation error", "Isi tiket kosong.")
        digest = str(payload.get("text_hash") or "")
        if not digest:
            raise ProblemError(
                422,
                "validation_error",
                "Validation error",
                "Tiket lama tanpa hash; ulangi ekstraksi sebelum menyimpan.",
            )

        result, audit = apply_corrections(raw_result, request.corrections)
        source_type = str(payload.get("source_type") or "text")
        doc_kind = str(payload.get("doc_kind") or "lowongan")
        source_ref = payload.get("source_ref")
        source_text = await self._source_text(
            user_id, request.source_text, digest, source_type=source_type
        )

        posting_id = await self._persist(
            admin,
            user_id=user_id,
            extraction_id=None,
            result=result,
            audit=audit,
            request=request,
            source_text=source_text,
            doc_kind=doc_kind,
            source_type=source_type,
            source_ref=source_ref,
            text_hash=digest,
            pipeline_version=str(payload.get("pipeline_version") or "0.1.0"),
        )
        self._tickets.mark_spent(jti)
        shared = await self._maybe_share_community(
            admin,
            enabled=request.share_to_community and doc_kind == "lowongan",
            result=result,
            job_type=request.job_type,
            text_hash=digest,
            source_ref=source_ref,
        )
        return ConfirmOutcome(posting_id=posting_id, shared_to_community=shared)

    async def confirm_manual(
        self, user_id: uuid.UUID, request: ManualConfirmRequest
    ) -> ConfirmOutcome:
        """Persist a manually filled Lembar Bedah posting without a guest ticket (B-02)."""
        admin = self._require_admin()
        base_result = empty_requirements().model_dump(mode="json")
        result, audit = apply_corrections(base_result, request.corrections)

        pos = _value(result, "position")
        comp = _value(result, "company")
        if not (isinstance(pos, str) and pos.strip()) and not (
            isinstance(comp, str) and comp.strip()
        ):
            raise ProblemError(
                422,
                "validation_error",
                "Bidang utama belum diisi",
                "Isi minimal posisi atau nama perusahaan sebelum menyimpan.",
            )

        raw_source = (request.source_text or "").strip()
        hash_seed = raw_source or f"manual:{pos or ''}:{comp or ''}:{uuid.uuid4().hex}"
        digest = hashlib.sha256(hash_seed.encode("utf-8")).hexdigest()
        source_text = (
            await self._source_text(user_id, raw_source, digest, source_type="text")
            if raw_source
            else None
        )

        posting_id = await self._persist(
            admin,
            user_id=user_id,
            extraction_id=None,
            result=result,
            audit=audit,
            request=request,
            source_text=source_text,
            doc_kind="lowongan",
            source_type="text",
            source_ref=None,
            text_hash=digest,
            pipeline_version="manual-v1",
        )
        shared = await self._maybe_share_community(
            admin,
            enabled=request.share_to_community,
            result=result,
            job_type=request.job_type,
            text_hash=digest,
            source_ref=None,
        )
        return ConfirmOutcome(posting_id=posting_id, shared_to_community=shared)

    async def _maybe_share_community(
        self,
        admin: SupabaseAdmin,
        *,
        enabled: bool,
        result: dict[str, Any],
        job_type: str,
        text_hash: str,
        source_ref: Any,
    ) -> bool:
        """Fail-safe opt-in upsert into `opportunity_feed` (0 PII, never fails confirmation)."""
        if not enabled:
            return False
        row = build_community_feed_row(
            result=result,
            job_type=job_type,
            text_hash=text_hash,
            source_ref=source_ref,
        )
        if row is None:
            return False
        try:
            await admin.upsert("opportunity_feed", [row], on_conflict="slug")
            return True
        except SupabaseError as exc:
            logger.warning(
                "community_feed_share_failed",
                extra={"reason": type(exc).__name__},
            )
            return False

    async def _source_text(
        self,
        user_id: uuid.UUID,
        provided: str | None,
        expected_hash: str,
        *,
        source_type: str = "text",
    ) -> str | None:
        """Store raw text only with consent and only if it matches the extraction.

        Poster (`source_type="image"`) hashes binary image bytes, not text, so any
        client-supplied `source_text` is safely ignored instead of failing with 422.
        """
        if source_type == "image" or provided is None or not provided.strip():
            return None
        if compute_text_hash(provided) != expected_hash:
            raise ProblemError(
                422,
                "validation_error",
                "Validation error",
                "source_text tidak cocok dengan teks yang diekstrak.",
            )
        if not await self._consent_granted(user_id, STORED_TEXT_CONSENT):
            return None
        return provided

    async def _consent_granted(self, user_id: uuid.UUID, purpose: str) -> bool:
        admin = self._require_admin()
        row = await admin.select_one(
            "consents",
            params={
                "user_id": f"eq.{user_id}",
                "purpose": f"eq.{purpose}",
                "order": "created_at.desc",
            },
        )
        return bool(row and row.get("granted"))

    async def _persist(
        self,
        admin: SupabaseAdmin,
        *,
        user_id: uuid.UUID,
        extraction_id: uuid.UUID | None,
        result: dict[str, Any],
        audit: list[dict[str, Any]],
        request: ConfirmRequest,
        source_text: str | None,
        doc_kind: str,
        source_type: str,
        source_ref: Any,
        text_hash: str,
        pipeline_version: str,
    ) -> uuid.UUID:
        deadline = _posting_deadline(result)
        params: dict[str, Any] = {
            "p_user_id": str(user_id),
            "p_extraction_id": str(extraction_id) if extraction_id else None,
            "p_result": result,
            "p_corrections": audit,
            "p_title": _as_text(_value(result, "position")),
            "p_company": _as_text(_value(result, "company")),
            "p_job_type": request.job_type,
            "p_deadline": deadline.isoformat() if deadline else None,
            "p_source_text": source_text,
            "p_doc_kind": doc_kind,
            "p_source_type": source_type,
            "p_source_ref": source_ref,
            "p_text_hash": text_hash,
            "p_pipeline_version": pipeline_version,
        }
        try:
            posting_id = await admin.rpc("confirm_extraction", params)
        except SupabaseError as exc:
            raise _map_rpc_error(str(exc)) from exc
        return uuid.UUID(str(posting_id))


def _map_rpc_error(message: str) -> ProblemError:
    if "already_confirmed" in message:
        return ProblemError(409, "conflict", "Conflict", "Ekstraksi sudah dikonfirmasi.")
    if "not_found" in message:
        return ProblemError(404, "not_found", "Not found", "Ekstraksi tidak ditemukan.")
    if "missing_" in message or "invalid_" in message:
        return ProblemError(
            422, "validation_error", "Validation error", "Data konfirmasi tidak lengkap."
        )
    return ProblemError(503, "internal_error", "Service unavailable", "Konfirmasi gagal disimpan.")
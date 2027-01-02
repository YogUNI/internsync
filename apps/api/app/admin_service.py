"""Internal INTERNSYNC team admin service — strictly Zero-PII (ADR 0019 / docs/21)."""

from __future__ import annotations

import asyncio
import ipaddress
import json
import pathlib
import re
import time
import uuid
from datetime import UTC, date, datetime
from typing import Any
from urllib.parse import urljoin, urlparse

import httpx
from internsync_ai.assistant.rag import load_kb_chunks
from internsync_ai.preprocess.fetch_url import (
    MAX_REDIRECTS,
    USER_AGENT,
    FetchError,
    _validate_url,
)
from internsync_ai.preprocess.pii import redact_pii
from pydantic import ValidationError

from app.config import Settings
from app.db import SupabaseAdmin, SupabaseError
from app.errors import ProblemError
from app.extraction_service import ExtractionService
from app.schemas.admin import (
    AdminTeamRevokeRequest,
    AnnouncementCreateRequest,
    AnnouncementUpdateRequest,
    OpportunityBulkImportRequest,
    OpportunityCreateRequest,
    OpportunityDomain,
    OpportunityDraftRequest,
    OpportunityLinkCheckRequest,
    OpportunityUpdateRequest,
)
from app.schemas.extraction import ExtractionRequest

_SLUG_CLEAN_RE = re.compile(r"[^a-z0-9]+")

_DOMAIN_KEYWORDS: tuple[tuple[OpportunityDomain, tuple[str, ...]], ...] = (
    (
        "data",
        (
            "data analyst",
            "data scientist",
            "data engineer",
            "machine learning",
            "business intelligence",
            "analytics",
            "sql",
            "tableau",
            "power bi",
            "statistika",
        ),
    ),
    (
        "desain",
        (
            "ui/ux",
            "ui ux",
            "product design",
            "graphic design",
            "desain grafis",
            "visual design",
            "figma",
            "dkv",
            "ilustrator",
            "video editor",
        ),
    ),
    (
        "teknologi",
        (
            "software",
            "backend",
            "frontend",
            "full stack",
            "fullstack",
            "mobile",
            "android",
            "ios",
            "devops",
            "cloud",
            "cyber",
            "qa engineer",
            "web developer",
            "informatika",
            "it intern",
            "system development",
        ),
    ),
    (
        "pemasaran",
        (
            "marketing",
            "social media",
            "content writer",
            "copywriter",
            "brand",
            "seo",
            "digital ads",
            "public relations",
            "komunikasi",
        ),
    ),
    (
        "keuangan",
        (
            "finance",
            "accounting",
            "akuntansi",
            "audit",
            "tax",
            "pajak",
            "treasury",
            "investment",
            "perbankan",
        ),
    ),
    (
        "sdm",
        (
            "human resource",
            "hr intern",
            "people",
            "talent acquisition",
            "recruiter",
            "psikologi",
        ),
    ),
    (
        "hukum",
        ("legal", "hukum", "compliance", "paralegal", "corporate secretary"),
    ),
    (
        "teknik",
        (
            "teknik sipil",
            "teknik mesin",
            "teknik elektro",
            "teknik industri",
            "supply chain",
            "manufacturing",
            "quality control",
            "k3",
        ),
    ),
    (
        "bisnis",
        (
            "business development",
            "product manager",
            "project manager",
            "operations",
            "strategy",
            "consulting",
            "manajemen",
        ),
    ),
)

_ALLOWED_WORK_MODES = {"remote", "hybrid", "onsite", "tidak_disebutkan"}
_ALLOWED_PROGRAM_TYPES = {"mandiri", "wajib_kuliah", "program_resmi", "tidak_jelas"}
_FEEDBACK_TARGETS = ("assistant", "extraction", "eligibility", "practice")

_LOCATION_EDGE_PUNCT_RE = re.compile(
    r"^[\s\(\)\[\]\{\}:;,\.\-\/\"']+|[\s\(\)\[\]\{\}:;,\.\-\/\"']+$"
)
_ALPHA_RE = re.compile(r"[A-Za-z]")
_KNOWN_ID_LOCATIONS: tuple[str, ...] = (
    "Jakarta Selatan",
    "Jakarta Pusat",
    "Jakarta Barat",
    "Jakarta Timur",
    "Jakarta Utara",
    "Tangerang Selatan",
    "Jakarta",
    "Bandung",
    "Surabaya",
    "Yogyakarta",
    "Semarang",
    "Tangerang",
    "Depok",
    "Bekasi",
    "Bogor",
    "Medan",
    "Makassar",
    "Malang",
    "Denpasar",
    "Bali",
    "Balikpapan",
    "Palembang",
    "Batam",
    "Surakarta",
    "Solo",
    "Remote",
)


def _sanitize_location(raw: Any, source_text: str) -> str:
    """Clean extracted location, rejecting stray punctuation like '(' and falling back cleanly."""
    cleaned = str(raw or "").strip()
    # Strip trailing parenthetical mode tags like "Jakarta Selatan (Hybrid)" before edge trim
    cleaned = re.sub(
        r"\s*\((?:hybrid|remote|onsite|wfh|wfo)\)\s*$",
        "",
        cleaned,
        flags=re.I,
    )
    cleaned = _LOCATION_EDGE_PUNCT_RE.sub("", cleaned)
    if len(_ALPHA_RE.findall(cleaned)) >= 2:
        return cleaned[:120]

    haystack = (source_text or "").lower()
    for city in _KNOWN_ID_LOCATIONS:
        if re.search(rf"\b{re.escape(city.lower())}\b", haystack):
            return city
    return "Indonesia"


def _safe_model_folder_name(raw_path: str) -> str | None:
    """Return only a clean model identifier without exposing host disk paths."""
    cleaned = raw_path.strip()
    if not cleaned:
        return None
    path = pathlib.Path(cleaned)
    name = path.name
    if name.lower() in {"onnx_int8", "onnx", "best"} and path.parent.name:
        return path.parent.name
    return name or None


def _slugify(text: str) -> str:
    slug = _SLUG_CLEAN_RE.sub("-", text.lower()).strip("-")
    slug = re.sub(r"-{2,}", "-", slug)
    return slug[:80] or "lowongan-magang"


def _infer_domain(title: str, majors: list[str], skills: list[str]) -> OpportunityDomain:
    blob = " ".join([title, *majors, *skills]).lower()
    for domain, keywords in _DOMAIN_KEYWORDS:
        if any(kw in blob for kw in keywords):
            return domain
    return "lainnya"


_ACRONYM_TOKENS: dict[str, str] = {
    "sql": "SQL",
    "nosql": "NoSQL",
    "ui": "UI",
    "ux": "UX",
    "ui/ux": "UI/UX",
    "ai": "AI",
    "ml": "ML",
    "bi": "BI",
    "hr": "HR",
    "sdm": "SDM",
    "pr": "PR",
    "it": "IT",
    "ti": "TI",
    "si": "SI",
    "dkv": "DKV",
    "php": "PHP",
    "css": "CSS",
    "html": "HTML",
    "api": "API",
    "qa": "QA",
    "seo": "SEO",
    "sem": "SEM",
    "aws": "AWS",
    "gcp": "GCP",
    "erp": "ERP",
    "sap": "SAP",
    "k3": "K3",
    "rpl": "RPL",
    "bumn": "BUMN",
    "nextjs": "Next.js",
    "next.js": "Next.js",
    "nodejs": "Node.js",
    "node.js": "Node.js",
    "typescript": "TypeScript",
    "javascript": "JavaScript",
    "postgresql": "PostgreSQL",
    "mysql": "MySQL",
    "mongodb": "MongoDB",
    "devops": "DevOps",
}

_INTEREST_DOMAIN_RULES: tuple[tuple[OpportunityDomain, tuple[str, ...]], ...] = (
    (
        "data",
        (
            "analisis data",
            "sains data",
            "data science",
            "data analyst",
            "data engineer",
            "machine learning",
            "kecerdasan buatan",
            "business intelligence",
            "statistika",
            "analitik",
        ),
    ),
    (
        "desain",
        (
            "desain",
            "ui/ux",
            "ui ux",
            "product design",
            "grafis",
            "figma",
            "dkv",
            "ilustrasi",
            "multimedia",
        ),
    ),
    (
        "teknologi",
        (
            "perangkat lunak",
            "pengembangan web",
            "web",
            "software",
            "backend",
            "frontend",
            "full stack",
            "fullstack",
            "mobile",
            "teknologi",
            "informatika",
            "cloud",
            "cyber",
            "devops",
            "qa",
        ),
    ),
    (
        "pemasaran",
        (
            "pemasaran",
            "marketing",
            "public relations",
            "humas",
            "komunikasi",
            "media sosial",
            "konten",
            "copywriting",
            "seo",
            "brand",
        ),
    ),
    (
        "keuangan",
        (
            "keuangan",
            "finance",
            "akuntansi",
            "audit",
            "pajak",
            "perbankan",
            "investasi",
        ),
    ),
    (
        "sdm",
        (
            "sdm",
            "sumber daya manusia",
            "human resource",
            "people",
            "rekrutmen",
            "psikologi",
        ),
    ),
    ("hukum", ("hukum", "legal", "kepatuhan", "paralegal")),
    (
        "teknik",
        (
            "teknik sipil",
            "teknik mesin",
            "teknik elektro",
            "teknik industri",
            "manufaktur",
            "rantai pasok",
            "supply chain",
            "k3",
        ),
    ),
    (
        "bisnis",
        (
            "bisnis",
            "produk",
            "product",
            "manajemen",
            "operasional",
            "strategi",
            "konsultasi",
            "administrasi",
        ),
    ),
)

_ALL_DOMAINS: tuple[OpportunityDomain, ...] = (
    "teknologi",
    "data",
    "desain",
    "pemasaran",
    "keuangan",
    "sdm",
    "bisnis",
    "hukum",
    "teknik",
    "lainnya",
)

ROUTE_GROUP_LABELS: dict[str, str] = {
    "/": "Landing",
    "/masuk": "Masuk / Daftar",
    "/mulai": "Onboarding",
    "/beranda": "Beranda",
    "/bedah": "Bedah Lowongan",
    "/hasil": "Hasil Bedah",
    "/lowongan": "Eksplor Magang",
    "/kelayakan": "Cek Kelayakan",
    "/peta": "Peta Persiapan",
    "/papan": "Papan Lamaran",
    "/portofolio": "Auto-Portfolio",
    "/p/[slug]": "Portofolio Publik",
    "/latihan": "Ruang Latihan",
    "/akun": "Profil & Akun",
    "/privasi": "Privasi",
    "lainnya": "Halaman Lainnya",
}


def _pretty_term(raw: str) -> str:
    """Title-case Indonesian terms cleanly while preserving known acronyms."""
    cleaned = " ".join(str(raw or "").strip().split())
    if not cleaned:
        return ""
    tokens: list[str] = []
    for part in cleaned.split(" "):
        low = part.lower()
        if low in _ACRONYM_TOKENS:
            tokens.append(_ACRONYM_TOKENS[low])
        elif "/" in part:
            sub = [
                _ACRONYM_TOKENS.get(seg.lower(), seg.capitalize())
                for seg in part.split("/")
            ]
            tokens.append("/".join(sub))
        elif low in {"dan", "di", "ke", "dari", "untuk", "yang", "&"} and tokens:
            tokens.append(low)
        else:
            tokens.append(part[:1].upper() + part[1:].lower())
    return " ".join(tokens)


def _interest_to_domain(interest: str) -> OpportunityDomain:
    low = interest.strip().lower()
    for domain, keywords in _INTEREST_DOMAIN_RULES:
        if any(kw in low for kw in keywords):
            return domain
    return _infer_domain(low, [], [])


def _format_live_presence(raw: Any) -> dict[str, Any]:
    data = raw if isinstance(raw, dict) else {}
    pages_raw = data.get("active_pages")
    pages: list[dict[str, Any]] = []
    if isinstance(pages_raw, list):
        for item in pages_raw:
            if not isinstance(item, dict):
                continue
            rg = str(item.get("route_group") or "lainnya")
            pages.append(
                {
                    "route_group": rg,
                    "label": ROUTE_GROUP_LABELS.get(rg, "Halaman Lainnya"),
                    "count": int(item.get("count") or 0),
                }
            )
    online_logged_in = int(data.get("online_logged_in") or 0)
    online_guests = int(data.get("online_guests") or 0)
    online_total = int(data.get("online_total") or (online_logged_in + online_guests))
    return {
        "online_total": online_total,
        "online_logged_in": online_logged_in,
        "online_guests": online_guests,
        "active_tabs": int(data.get("active_tabs") or 0),
        "window_seconds": int(data.get("window_seconds") or 90),
        "active_pages": pages,
        "measured_at": str(data.get("measured_at") or datetime.now(UTC).isoformat()),
    }


def _build_supply_demand_gap(
    interest_counts: list[dict[str, Any]],
    active_by_domain: dict[str, int],
) -> list[dict[str, Any]]:
    demand_by_domain: dict[OpportunityDomain, int] = {d: 0 for d in _ALL_DOMAINS}
    for row in interest_counts:
        label = str(row.get("interest") or "").strip()
        cnt = int(row.get("count") or 0)
        if not label or cnt <= 0:
            continue
        dom = _interest_to_domain(label)
        demand_by_domain[dom] = demand_by_domain.get(dom, 0) + cnt

    items: list[dict[str, Any]] = []
    for dom in _ALL_DOMAINS:
        demand = demand_by_domain.get(dom, 0)
        supply = int(active_by_domain.get(dom) or 0)
        if demand == 0 and supply == 0:
            continue
        if demand > 0 and (supply == 0 or (demand / supply) >= 1.5):
            status = "kurang_lowongan"
        elif demand == 0 and supply > 0:
            status = "surplus"
        else:
            status = "seimbang"
        items.append(
            {
                "domain": dom,
                "student_demand": demand,
                "active_opportunities": supply,
                "status": status,
            }
        )

    order = {"kurang_lowongan": 0, "seimbang": 1, "surplus": 2}
    items.sort(
        key=lambda x: (
            order.get(str(x["status"]), 3),
            -int(x["student_demand"]),
            int(x["active_opportunities"]),
            str(x["domain"]),
        )
    )
    return items


def _field_value(result: dict[str, Any], key: str) -> Any:
    entry = result.get(key)
    if not isinstance(entry, dict):
        return None
    if entry.get("status") == "tidak_disebutkan":
        return None
    return entry.get("value")


def _eval_reports_dir() -> pathlib.Path:
    # apps/api/app/admin_service.py -> repo root -> eval/reports
    return pathlib.Path(__file__).resolve().parents[3] / "eval" / "reports"


def _read_json_safe(path: pathlib.Path) -> dict[str, Any] | None:
    try:
        if not path.is_file():
            return None
        loaded = json.loads(path.read_text(encoding="utf-8"))
        return loaded if isinstance(loaded, dict) else None
    except Exception:
        return None


def _load_golden_benchmarks(reports_dir: pathlib.Path | None = None) -> dict[str, Any]:
    """Load verified Golden Set JSON metrics fail-safely (returns None per card if missing)."""
    base = reports_dir or _eval_reports_dir()

    ner_raw = _read_json_safe(base / "ner-indobert-v2.json")
    ner_card = (
        {
            "pipeline_version": str(ner_raw.get("pipeline_version") or "ner-indobert-v2"),
            "core_f1_macro": float(ner_raw.get("core_f1_macro") or 0.0),
            "overall_f1_macro": float(ner_raw.get("overall_f1_macro") or 0.0),
            "hallucination_rate": float(ner_raw.get("hallucination_rate") or 0.0),
            "false_fill_rate": float(ner_raw.get("false_fill_rate") or 0.0),
            "latency_p50_ms": float(ner_raw.get("latency_p50_ms") or 0.0),
            "latency_p95_ms": float(ner_raw.get("latency_p95_ms") or 0.0),
            "example_count": int(ner_raw.get("example_count") or 0),
            "generated_at": ner_raw.get("generated_at"),
        }
        if ner_raw
        else None
    )

    asst_raw = _read_json_safe(base / "assistant-tier-c-v2-model-card.json")
    held_out = (
        asst_raw.get("held_out_test_metrics")
        if isinstance(asst_raw, dict)
        and isinstance(asst_raw.get("held_out_test_metrics"), dict)
        else None
    )
    assistant_card = (
        {
            "model_name": str(asst_raw.get("model_name") or "indobertweet-tier-c"),
            "intent_accuracy": float(held_out.get("intent_accuracy") or 0.0),
            "intent_macro_f1": float(held_out.get("intent_macro_f1") or 0.0),
            "slot_f1": float(held_out.get("slot_f1") or 0.0),
            "oos_false_trigger_rate": float(
                held_out.get("oos_false_trigger_rate") or 0.0
            ),
            "ece": float(held_out.get("ece") or 0.0),
            "latency_p50_ms": float(held_out.get("latency_p50_ms") or 0.0),
            "total": int(held_out.get("total") or 0),
            "generated_at": asst_raw.get("generated_at"),
        }
        if asst_raw and held_out
        else None
    )

    rag_raw = _read_json_safe(base / "rag-bm25-baseline.json")
    rag_card = (
        {
            "recall_at_1": float(rag_raw.get("recall_at_1") or 0.0),
            "recall_at_3": float(rag_raw.get("recall_at_3") or 0.0),
            "mrr_at_3": float(rag_raw.get("mrr_at_3") or 0.0),
            "latency_p95_ms": float(rag_raw.get("latency_p95_ms") or 0.0),
            "kb_chunk_count": int(rag_raw.get("kb_chunk_count") or 0),
            "total_queries": int(rag_raw.get("total_queries") or 0),
            "generated_at": rag_raw.get("generated_at"),
        }
        if rag_raw
        else None
    )

    return {
        "ner_indobert_v2": ner_card,
        "assistant_tier_c": assistant_card,
        "rag_bm25": rag_card,
    }


def _platform_from_url(url: str | None) -> str:
    if not url:
        return "Portal Resmi"
    host = (urlparse(url).netloc or "").lower().removeprefix("www.")
    if "linkedin" in host:
        return "LinkedIn"
    if "glints" in host:
        return "Glints"
    if "dealls" in host:
        return "Dealls"
    if "kalibrr" in host:
        return "Kalibrr"
    if "kemnaker" in host:
        return "Karirhub Kemnaker"
    if "instagram" in host:
        return "Instagram"
    return host[:60] if host else "Portal Resmi"


async def _validate_probe_url(url: str, *, skip_dns_for_mock: bool = False) -> None:
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise FetchError("invalid_url", "URL harus diawali http:// atau https://")
    if parsed.username or parsed.password:
        raise FetchError("invalid_url", "Kredensial di URL tidak diizinkan")
    try:
        explicit_port = parsed.port
    except ValueError as exc:
        raise FetchError("invalid_url", "Port URL tidak valid") from exc
    if explicit_port not in (None, 80, 443):
        raise FetchError("invalid_url", f"Port {explicit_port} tidak diizinkan")

    host = parsed.hostname.strip().lower()
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        raise FetchError("blocked_address", host)

    try:
        literal = ipaddress.ip_address(host)
    except ValueError:
        literal = None

    if literal is not None:
        if (
            isinstance(literal, ipaddress.IPv6Address)
            and literal.ipv4_mapped is not None
            and not literal.ipv4_mapped.is_global
        ):
            raise FetchError("blocked_address", str(literal))
        if not literal.is_global:
            raise FetchError("blocked_address", str(literal))
        return

    if not skip_dns_for_mock:
        await asyncio.to_thread(_validate_url, url)


def _classify_http_status(code: int) -> tuple[str, str]:
    if 200 <= code < 400:
        return "ok", f"Tautan aktif (HTTP {code})"
    if code in (404, 410):
        return "broken", f"Tautan mati atau lowongan ditutup (HTTP {code})"
    if code in (401, 403, 429, 999):
        return "restricted", f"Dilindungi anti-bot, cek manual di browser (HTTP {code})"
    return "unreachable", f"Server sumber bermasalah (HTTP {code})"


async def _probe_url_safe(
    client: httpx.AsyncClient,
    url: str,
    *,
    skip_dns_for_mock: bool = False,
) -> dict[str, Any]:
    """Probe one URL safely: SSRF check per hop, HEAD -> lightweight GET fallback."""
    started = time.perf_counter()
    current = url
    try:
        for _hop in range(MAX_REDIRECTS + 1):
            await _validate_probe_url(current, skip_dns_for_mock=skip_dns_for_mock)
            resp = await client.head(current)
            if resp.is_redirect:
                loc = resp.headers.get("location")
                if not loc:
                    raise FetchError("invalid_url", "Redirect tanpa tujuan")
                current = urljoin(current, loc)
                continue

            status_code = resp.status_code
            # Many job boards reject HEAD (405/501/403); retry lightweight GET stream
            if status_code in (403, 405, 501):
                async with client.stream(
                    "GET", current, headers={"Range": "bytes=0-1023"}
                ) as get_resp:
                    if get_resp.is_redirect:
                        loc = get_resp.headers.get("location")
                        if not loc:
                            raise FetchError("invalid_url", "Redirect tanpa tujuan")
                        current = urljoin(current, loc)
                        continue
                    status_code = get_resp.status_code

            latency_ms = max(1, round((time.perf_counter() - started) * 1000))
            status, detail = _classify_http_status(status_code)
            return {
                "status": status,
                "http_status": status_code,
                "latency_ms": latency_ms,
                "detail": detail,
            }

        latency_ms = max(1, round((time.perf_counter() - started) * 1000))
        return {
            "status": "unreachable",
            "http_status": None,
            "latency_ms": latency_ms,
            "detail": "Terlalu banyak pengalihan (redirect)",
        }
    except FetchError as exc:
        latency_ms = max(1, round((time.perf_counter() - started) * 1000))
        if exc.reason in {"blocked_address", "invalid_url"}:
            return {
                "status": "blocked",
                "http_status": None,
                "latency_ms": latency_ms,
                "detail": "Tautan diblokir karena non-publik atau tidak valid",
            }
        return {
            "status": "unreachable",
            "http_status": None,
            "latency_ms": latency_ms,
            "detail": "Host tautan tidak dapat diselesaikan (DNS)",
        }
    except httpx.TimeoutException:
        latency_ms = max(1, round((time.perf_counter() - started) * 1000))
        return {
            "status": "unreachable",
            "http_status": None,
            "latency_ms": latency_ms,
            "detail": "Waktu tunggu habis (> 4,5 detik)",
        }
    except httpx.HTTPError:
        latency_ms = max(1, round((time.perf_counter() - started) * 1000))
        return {
            "status": "unreachable",
            "http_status": None,
            "latency_ms": latency_ms,
            "detail": "Gagal menghubungi server tautan",
        }


class AdminService:
    """Aggregated Zero-PII telemetry & catalog curation service for internal team admins."""

    def __init__(
        self,
        *,
        settings: Settings,
        admin: SupabaseAdmin | None,
        ner_model: object | None = None,
        assistant_router: object | None = None,
        llm_client: object | None = None,
        extraction_service: ExtractionService | None = None,
        reports_dir: pathlib.Path | None = None,
        link_check_transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._settings = settings
        self._admin = admin
        self._ner_model = ner_model
        self._assistant_router = assistant_router
        self._llm_client = llm_client
        self._extraction_service = extraction_service
        self._reports_dir = reports_dir
        self._link_check_transport = link_check_transport

    def _require_admin_db(self) -> SupabaseAdmin:
        if self._admin is None:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Koneksi basis data belum siap.",
            )
        return self._admin

    def _runtime_health(
        self, *, supabase_ok: bool, supabase_latency_ms: int
    ) -> dict[str, Any]:
        s = self._settings
        return {
            "supabase_ok": supabase_ok,
            "supabase_latency_ms": supabase_latency_ms,
            "ner_onnx_active": self._ner_model is not None,
            "ner_model_name": _safe_model_folder_name(s.ner_model_path),
            "assistant_onnx_active": self._assistant_router is not None,
            "assistant_model_name": _safe_model_folder_name(s.assistant_model_path),
            "llm_configured": self._llm_client is not None,
            "llm_provider": s.llm_provider.strip() or None,
            "llm_extract_model": s.llm_model_extract.strip() or None,
            "llm_dialog_model": (
                s.llm_model_dialog.strip() or s.llm_model_extract.strip() or None
            ),
            "llm_key_count": len(s.llm_api_keys_list),
            "email_provider": s.email_provider.strip() or "resend",
            "google_cse_configured": bool(
                s.google_cse_api_key.strip() and s.google_cse_cx.strip()
            ),
        }

    # ----------------------------------------------------------------- Overview

    async def overview(self) -> dict[str, Any]:
        """Return live aggregated KPIs, runtime health, funnel, eligibility & portfolio stats."""
        db = self._require_admin_db()
        started = time.perf_counter()
        try:
            raw = await db.rpc("admin_overview_metrics", {})
            latency_ms = max(1, round((time.perf_counter() - started) * 1000))
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memuat ringkasan operasional dari basis data.",
            ) from exc

        metrics = raw if isinstance(raw, dict) else {}

        ext_total = int(metrics.get("extractions_total") or 0)
        ext_7d = int(metrics.get("extractions_7d") or 0)
        ext_confirmed = int(metrics.get("extractions_confirmed") or 0)
        postings_total = int(metrics.get("postings_total") or 0)
        confirm_rate_pct = (
            round((ext_confirmed / ext_total) * 100, 1) if ext_total > 0 else 0.0
        )

        opp_active = int(metrics.get("opportunities_active") or 0)
        opp_expired = int(metrics.get("opportunities_expired") or 0)
        opp_archived = int(metrics.get("opportunities_archived") or 0)

        spent_today = round(float(metrics.get("llm_spent_today_usd") or 0.0), 6)
        budget_daily = max(0.0, float(self._settings.llm_daily_budget_usd))
        budget_pct = (
            round(min(999.9, (spent_today / budget_daily) * 100), 1)
            if budget_daily > 0
            else 0.0
        )

        fb_total = int(metrics.get("feedback_total") or 0)
        fb_helpful = int(metrics.get("feedback_helpful") or 0)
        fb_helpful_pct = (
            round((fb_helpful / fb_total) * 100, 1) if fb_total > 0 else 0.0
        )

        elig_raw = metrics.get("eligibility_distribution")
        elig = elig_raw if isinstance(elig_raw, dict) else {}
        eligibility_distribution = {
            "memenuhi": int(elig.get("memenuhi") or 0),
            "perlu_dicek": int(elig.get("perlu_dicek") or 0),
            "belum_memenuhi": int(elig.get("belum_memenuhi") or 0),
            "total": int(elig.get("total") or 0),
        }

        pf_raw = metrics.get("portfolio_adoption")
        pf = pf_raw if isinstance(pf_raw, dict) else {}
        by_tpl_raw = pf.get("by_template")
        by_tpl = by_tpl_raw if isinstance(by_tpl_raw, dict) else {}
        portfolio_published = int(pf.get("published") or 0)
        portfolio_adoption = {
            "total": int(pf.get("total") or 0),
            "published": portfolio_published,
            "draft": int(pf.get("draft") or 0),
            "by_template": {
                "editorial-atelier": int(by_tpl.get("editorial-atelier") or 0),
                "studio-grid": int(by_tpl.get("studio-grid") or 0),
                "midnight-craft": int(by_tpl.get("midnight-craft") or 0),
            },
        }

        funnel = [
            {"stage": "extractions", "label": "Bedah lowongan", "count": ext_total},
            {"stage": "postings", "label": "Lowongan disimpan", "count": postings_total},
            {
                "stage": "applied",
                "label": "Lamaran dikirim / wawancara",
                "count": int(metrics.get("funnel_applied") or 0),
            },
            {
                "stage": "practice",
                "label": "Sesi Ruang Latihan",
                "count": int(metrics.get("funnel_practice") or 0),
            },
            {
                "stage": "portfolios",
                "label": "Portofolio terbit",
                "count": portfolio_published,
            },
        ]

        return {
            "generated_at": datetime.now(UTC).isoformat(),
            "kpis": {
                "total_users": int(metrics.get("total_users") or 0),
                "new_users_this_month": int(metrics.get("new_users_this_month") or 0),
                "mau_30d": int(metrics.get("mau_30d") or 0),
                "onboarding_rate_pct": round(
                    float(metrics.get("onboarding_rate_pct") or 0.0), 1
                ),
                "extractions_total": ext_total,
                "extractions_7d": ext_7d,
                "postings_total": postings_total,
                "confirm_rate_pct": confirm_rate_pct,
                "opportunities_active": opp_active,
                "opportunities_expired": opp_expired,
                "opportunities_archived": opp_archived,
                "llm_spent_today_usd": spent_today,
                "llm_budget_daily_usd": budget_daily,
                "llm_budget_pct": budget_pct,
                "feedback_total": fb_total,
                "feedback_helpful_pct": fb_helpful_pct,
            },
            "live_presence": _format_live_presence(metrics.get("live_presence")),
            "runtime_health": self._runtime_health(
                supabase_ok=True, supabase_latency_ms=latency_ms
            ),
            "funnel": funnel,
            "eligibility_distribution": eligibility_distribution,
            "portfolio_adoption": portfolio_adoption,
        }

    # ---------------------------------------------- Live Presence & Growth

    async def live_presence(self) -> dict[str, Any]:
        """Return lightweight real-time active visitors & logged-in students (0 PII)."""
        db = self._require_admin_db()
        try:
            raw = await db.rpc("admin_live_presence_summary", {})
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memuat status pengunjung online dari basis data.",
            ) from exc
        return _format_live_presence(raw)

    async def growth_metrics(self, *, months: int = 6) -> dict[str, Any]:
        """Return Zero-PII user growth, monthly report series, pipeline & demographics."""
        db = self._require_admin_db()
        clamped_months = max(3, min(int(months), 12))
        try:
            raw = await db.rpc("admin_growth_metrics", {"p_months": clamped_months})
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memuat laporan pertumbuhan dari basis data.",
            ) from exc

        data = raw if isinstance(raw, dict) else {}
        kpis_obj = data.get("kpis")
        kpis_raw: dict[str, Any] = kpis_obj if isinstance(kpis_obj, dict) else {}
        mom_raw = kpis_raw.get("mom_growth_pct")
        kpis = {
            "total_users": int(kpis_raw.get("total_users") or 0),
            "new_users_this_month": int(kpis_raw.get("new_users_this_month") or 0),
            "new_users_prev_month": int(kpis_raw.get("new_users_prev_month") or 0),
            "mom_growth_pct": (
                round(float(mom_raw), 1) if mom_raw is not None else None
            ),
            "new_users_7d": int(kpis_raw.get("new_users_7d") or 0),
            "new_users_30d": int(kpis_raw.get("new_users_30d") or 0),
            "dau": int(kpis_raw.get("dau") or 0),
            "wau": int(kpis_raw.get("wau") or 0),
            "mau": int(kpis_raw.get("mau") or 0),
            "returning_users_30d": int(kpis_raw.get("returning_users_30d") or 0),
            "onboarding_completed": int(kpis_raw.get("onboarding_completed") or 0),
            "onboarding_rate_pct": round(
                float(kpis_raw.get("onboarding_rate_pct") or 0.0), 1
            ),
        }

        monthly_series: list[dict[str, Any]] = []
        raw_series = data.get("monthly_series")
        if isinstance(raw_series, list):
            for entry in raw_series:
                if not isinstance(entry, dict):
                    continue
                monthly_series.append(
                    {
                        "month": str(entry.get("month") or ""),
                        "new_users": int(entry.get("new_users") or 0),
                        "cumulative_users": int(entry.get("cumulative_users") or 0),
                        "active_users": int(entry.get("active_users") or 0),
                        "extractions": int(entry.get("extractions") or 0),
                        "eligibility_runs": int(entry.get("eligibility_runs") or 0),
                        "applications_applied": int(
                            entry.get("applications_applied") or 0
                        ),
                        "practice_sessions": int(entry.get("practice_sessions") or 0),
                        "portfolios_published": int(
                            entry.get("portfolios_published") or 0
                        ),
                        "llm_cost_usd": round(
                            float(entry.get("llm_cost_usd") or 0.0), 6
                        ),
                    }
                )

        pipe_obj = data.get("application_pipeline")
        pipe_raw: dict[str, Any] = pipe_obj if isinstance(pipe_obj, dict) else {}
        application_pipeline = {
            "total": int(pipe_raw.get("total") or 0),
            "saved": int(pipe_raw.get("saved") or 0),
            "preparing": int(pipe_raw.get("preparing") or 0),
            "ready": int(pipe_raw.get("ready") or 0),
            "applied": int(pipe_raw.get("applied") or 0),
            "interview": int(pipe_raw.get("interview") or 0),
            "result": int(pipe_raw.get("result") or 0),
            "withdrawn": int(pipe_raw.get("withdrawn") or 0),
        }

        demo_obj = data.get("demographics")
        demo_raw: dict[str, Any] = demo_obj if isinstance(demo_obj, dict) else {}
        top_programs: list[dict[str, Any]] = []
        for item in demo_raw.get("top_programs") or []:
            if not isinstance(item, dict):
                continue
            label = _pretty_term(str(item.get("program") or ""))
            if label:
                top_programs.append(
                    {
                        "program": label,
                        "count": int(item.get("count") or 0),
                        "pct": round(float(item.get("pct") or 0.0), 1),
                    }
                )

        semester_buckets: list[dict[str, Any]] = []
        for item in demo_raw.get("semester_buckets") or []:
            if not isinstance(item, dict):
                continue
            semester_buckets.append(
                {
                    "bucket": str(item.get("bucket") or ""),
                    "count": int(item.get("count") or 0),
                }
            )

        top_skills: list[dict[str, Any]] = []
        for item in demo_raw.get("top_skills") or []:
            if not isinstance(item, dict):
                continue
            label = _pretty_term(str(item.get("skill") or ""))
            if label:
                top_skills.append(
                    {"skill": label, "count": int(item.get("count") or 0)}
                )

        raw_interests = demo_raw.get("interest_counts")
        interest_list = (
            [r for r in raw_interests if isinstance(r, dict)]
            if isinstance(raw_interests, list)
            else []
        )
        raw_opp_map = demo_raw.get("active_opportunities_by_domain")
        opp_by_domain: dict[str, int] = (
            {str(k): int(v or 0) for k, v in raw_opp_map.items()}
            if isinstance(raw_opp_map, dict)
            else {}
        )

        return {
            "generated_at": datetime.now(UTC).isoformat(),
            "months": int(data.get("months") or clamped_months),
            "kpis": kpis,
            "monthly_series": monthly_series,
            "application_pipeline": application_pipeline,
            "demographics": {
                "profiles_with_program": int(
                    demo_raw.get("profiles_with_program") or 0
                ),
                "top_programs": top_programs,
                "semester_buckets": semester_buckets,
                "top_skills": top_skills,
            },
            "supply_demand_gap": _build_supply_demand_gap(
                interest_list, opp_by_domain
            ),
            "live_presence": _format_live_presence(data.get("live_presence")),
        }

    # ------------------------------------------------------- Opportunities CRUD

    async def list_opportunities(
        self,
        *,
        status: str = "all",
        domain: str | None = None,
        work_mode: str | None = None,
        q: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        db = self._require_admin_db()
        try:
            rows = await db.select(
                "opportunity_feed",
                params={"order": "updated_at.desc"},
                limit=500,
            )
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memuat katalog lowongan.",
            ) from exc

        today = date.today()
        now_utc = datetime.now(UTC)
        active_count = 0
        expired_count = 0
        archived_count = 0
        enriched: list[dict[str, Any]] = []

        for row in rows:
            is_active = bool(row.get("is_active", True))
            raw_deadline = row.get("deadline")
            parsed_deadline: date | None = None
            if isinstance(raw_deadline, str) and raw_deadline.strip():
                try:
                    parsed_deadline = date.fromisoformat(raw_deadline[:10])
                except ValueError:
                    parsed_deadline = None

            expires_dt = _parse_iso_dt(row.get("expires_at"))
            expired_by_ttl = expires_dt is not None and expires_dt <= now_utc
            is_expired = is_active and (
                (parsed_deadline is not None and parsed_deadline < today)
                or expired_by_ttl
            )
            if not is_active:
                archived_count += 1
            elif is_expired:
                expired_count += 1
            else:
                active_count += 1

            enriched.append({**row, "is_expired": is_expired})

        filtered = enriched
        if status == "active":
            filtered = [r for r in filtered if r.get("is_active") and not r.get("is_expired")]
        elif status == "expired":
            filtered = [r for r in filtered if r.get("is_expired")]
        elif status == "archived":
            filtered = [r for r in filtered if not r.get("is_active")]

        if domain and domain != "all":
            filtered = [r for r in filtered if str(r.get("domain") or "") == domain]

        if work_mode and work_mode != "all":
            filtered = [r for r in filtered if str(r.get("work_mode") or "") == work_mode]

        if q and q.strip():
            needle = q.strip().lower()
            filtered = [
                r
                for r in filtered
                if needle in str(r.get("title") or "").lower()
                or needle in str(r.get("company") or "").lower()
                or needle in str(r.get("location") or "").lower()
                or any(needle in str(s).lower() for s in (r.get("skills") or []))
            ]

        total = len(filtered)
        safe_limit = max(1, min(limit, 100))
        safe_offset = max(0, offset)
        page_items = filtered[safe_offset : safe_offset + safe_limit]

        return {
            "items": page_items,
            "total": total,
            "counts": {
                "all": len(enriched),
                "active": active_count,
                "expired": expired_count,
                "archived": archived_count,
            },
        }

    async def create_opportunity(
        self, payload: OpportunityCreateRequest, *, actor_id: uuid.UUID | None
    ) -> dict[str, Any]:
        db = self._require_admin_db()
        base_slug = payload.slug or _slugify(f"{payload.company}-{payload.title}")
        slug = base_slug

        existing = await db.select_one("opportunity_feed", params={"slug": f"eq.{slug}"})
        if existing is not None:
            slug = f"{base_slug[:70]}-{uuid.uuid4().hex[:6]}"

        row = {
            "slug": slug,
            "title": payload.title,
            "company": payload.company,
            "domain": payload.domain,
            "location": payload.location,
            "work_mode": payload.work_mode,
            "program_type": payload.program_type,
            "min_semester": payload.min_semester,
            "min_gpa": payload.min_gpa,
            "duration_months": payload.duration_months,
            "majors": payload.majors,
            "skills": payload.skills,
            "required_documents": payload.required_documents or ["cv"],
            "deadline": payload.deadline.isoformat() if payload.deadline else None,
            "source_platform": payload.source_platform,
            "source_url": payload.source_url,
            "source_type": payload.source_type,
            "description": payload.description,
            "is_active": payload.is_active,
        }

        try:
            inserted = await db.insert("opportunity_feed", [row])
        except SupabaseError as exc:
            raise ProblemError(
                422,
                "validation_error",
                "Gagal menyimpan lowongan",
                "Pastikan slug unik dan semua bidang sesuai ketentuan.",
            ) from exc

        created = inserted[0] if inserted else row
        await db.record_audit(
            user_id=actor_id,
            action="admin.opportunity.create",
            meta={
                "opportunity_id": str(created.get("id") or ""),
                "slug": slug,
                "domain": payload.domain,
                "work_mode": payload.work_mode,
            },
        )
        return {"item": created}

    async def update_opportunity(
        self,
        opportunity_id: uuid.UUID,
        payload: OpportunityUpdateRequest,
        *,
        actor_id: uuid.UUID | None,
    ) -> dict[str, Any]:
        db = self._require_admin_db()
        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            raise ProblemError(
                422,
                "validation_error",
                "Tidak ada perubahan",
                "Kirim minimal satu bidang yang ingin diperbarui.",
            )
        if "deadline" in updates and isinstance(updates["deadline"], date):
            updates["deadline"] = updates["deadline"].isoformat()

        try:
            updated = await db.update(
                "opportunity_feed",
                params={"id": f"eq.{opportunity_id}"},
                values=updates,
            )
        except SupabaseError as exc:
            raise ProblemError(
                422,
                "validation_error",
                "Gagal memperbarui lowongan",
                "Periksa kembali nilai bidang yang dimasukkan.",
            ) from exc

        if not updated:
            raise ProblemError(
                404,
                "not_found",
                "Lowongan tidak ditemukan",
                "Data lowongan tidak ditemukan di katalog.",
            )

        item = updated[0]
        is_toggle_only = list(updates.keys()) == ["is_active"]
        await db.record_audit(
            user_id=actor_id,
            action="admin.opportunity.toggle" if is_toggle_only else "admin.opportunity.update",
            meta={
                "opportunity_id": str(opportunity_id),
                "slug": str(item.get("slug") or ""),
                **(
                    {"is_active": bool(updates["is_active"])}
                    if is_toggle_only
                    else {"changed_fields": sorted(updates.keys())}
                ),
            },
        )
        return {"item": item}

    async def delete_opportunity(
        self, opportunity_id: uuid.UUID, *, actor_id: uuid.UUID | None
    ) -> dict[str, Any]:
        db = self._require_admin_db()
        existing = await db.select_one(
            "opportunity_feed",
            params={"id": f"eq.{opportunity_id}", "select": "id,slug"},
        )
        if existing is None:
            raise ProblemError(
                404,
                "not_found",
                "Lowongan tidak ditemukan",
                "Data lowongan tidak ditemukan di katalog.",
            )
        try:
            await db.delete("opportunity_feed", params={"id": f"eq.{opportunity_id}"})
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal menghapus lowongan dari katalog.",
            ) from exc

        await db.record_audit(
            user_id=actor_id,
            action="admin.opportunity.delete",
            meta={
                "opportunity_id": str(opportunity_id),
                "slug": str(existing.get("slug") or ""),
            },
        )
        return {"deleted": True, "id": str(opportunity_id)}

    async def archive_expired_opportunities(
        self, *, actor_id: uuid.UUID | None
    ) -> dict[str, Any]:
        db = self._require_admin_db()
        today_iso = date.today().isoformat()
        now_iso = datetime.now(UTC).isoformat()
        try:
            updated_dl = await db.update(
                "opportunity_feed",
                params={"is_active": "eq.true", "deadline": f"lt.{today_iso}"},
                values={"is_active": False},
            )
            updated_ttl = await db.update(
                "opportunity_feed",
                params={"is_active": "eq.true", "expires_at": f"lte.{now_iso}"},
                values={"is_active": False},
            )
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal mengarsipkan lowongan yang melewati tenggat.",
            ) from exc

        archived_ids = {
            str(r.get("id") or idx)
            for idx, r in enumerate([*updated_dl, *updated_ttl])
        }
        archived_count = len(archived_ids)
        await db.record_audit(
            user_id=actor_id,
            action="admin.opportunity.archive_expired",
            meta={"archived_count": archived_count},
        )
        return {"archived_count": archived_count}

    async def check_opportunity_links(
        self,
        payload: OpportunityLinkCheckRequest,
        *,
        actor_id: uuid.UUID | None,
    ) -> dict[str, Any]:
        """Probe active opportunity `source_url`s concurrently with strict SSRF protection."""
        db = self._require_admin_db()
        try:
            rows = await db.select(
                "opportunity_feed",
                params={"is_active": "eq.true", "order": "updated_at.desc"},
                limit=200,
            )
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memuat daftar lowongan untuk pemeriksaan tautan.",
            ) from exc

        wanted_ids = (
            {str(oid) for oid in payload.opportunity_ids}
            if payload.opportunity_ids
            else None
        )
        candidates: list[dict[str, Any]] = []
        for row in rows:
            url = str(row.get("source_url") or "").strip()
            if not url:
                continue
            if wanted_ids is not None and str(row.get("id") or "") not in wanted_ids:
                continue
            candidates.append(row)
            if len(candidates) >= payload.limit:
                break

        sem = asyncio.Semaphore(5)

        async def _check_one(
            client: httpx.AsyncClient, row: dict[str, Any]
        ) -> dict[str, Any]:
            url = str(row.get("source_url") or "").strip()
            async with sem:
                probe = await _probe_url_safe(
                    client,
                    url,
                    skip_dns_for_mock=self._link_check_transport is not None,
                )
            return {
                "id": str(row.get("id") or ""),
                "title": str(row.get("title") or ""),
                "company": str(row.get("company") or ""),
                "source_url": url,
                **probe,
            }

        async with httpx.AsyncClient(
            transport=self._link_check_transport,
            follow_redirects=False,
            timeout=httpx.Timeout(4.5),
            headers={"User-Agent": USER_AGENT},
        ) as client:
            results = list(
                await asyncio.gather(*(_check_one(client, r) for r in candidates))
            )

        summary = {
            "ok": 0,
            "broken": 0,
            "restricted": 0,
            "unreachable": 0,
            "blocked": 0,
        }
        for item in results:
            st = str(item.get("status") or "unreachable")
            if st in summary:
                summary[st] += 1

        await db.record_audit(
            user_id=actor_id,
            action="admin.opportunity.check_links",
            meta={
                "checked": len(results),
                "ok": summary["ok"],
                "broken": summary["broken"],
                "restricted": summary["restricted"],
                "unreachable": summary["unreachable"],
                "blocked": summary["blocked"],
            },
        )

        return {
            "checked": len(results),
            "checked_at": datetime.now(UTC).isoformat(),
            "summary": summary,
            "results": results,
        }

    async def bulk_import_opportunities(
        self,
        payload: OpportunityBulkImportRequest,
        *,
        actor_id: uuid.UUID | None,
    ) -> dict[str, Any]:
        """Validate, detect duplicates, and optionally insert up to 100 catalog rows."""
        db = self._require_admin_db()
        try:
            existing_rows = await db.select(
                "opportunity_feed",
                params={"select": "id,slug,title,company"},
                limit=1000,
            )
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memeriksa duplikat katalog lowongan.",
            ) from exc

        existing_keys: set[tuple[str, str]] = set()
        existing_slugs: set[str] = set()
        for existing in existing_rows:
            comp = str(existing.get("company") or "").strip().lower()
            tit = str(existing.get("title") or "").strip().lower()
            if comp and tit:
                existing_keys.add((comp, tit))
            sl = str(existing.get("slug") or "").strip().lower()
            if sl:
                existing_slugs.add(sl)

        batch_keys: set[tuple[str, str]] = set()
        row_reports: list[dict[str, Any]] = []
        to_insert: list[dict[str, Any]] = []

        valid_count = 0
        duplicate_count = 0
        invalid_count = 0

        for idx, raw_item in enumerate(payload.items, start=1):
            raw_title = str(raw_item.get("title") or "").strip()
            raw_company = str(raw_item.get("company") or "").strip()
            try:
                parsed = OpportunityCreateRequest.model_validate(raw_item)
            except ValidationError as exc:
                invalid_count += 1
                first_err = exc.errors()[0] if exc.errors() else None
                loc = (
                    ".".join(str(p) for p in first_err.get("loc", ()))
                    if first_err
                    else "data"
                )
                msg = str(first_err.get("msg") or "Nilai tidak valid") if first_err else ""
                row_reports.append(
                    {
                        "row_number": idx,
                        "title": raw_title or "(Tanpa judul)",
                        "company": raw_company or "(Tanpa perusahaan)",
                        "status": "invalid",
                        "reason": f"Bidang {loc}: {msg}"[:180],
                    }
                )
                continue

            dup_key = (parsed.company.lower(), parsed.title.lower())
            if payload.skip_duplicates and dup_key in existing_keys:
                duplicate_count += 1
                row_reports.append(
                    {
                        "row_number": idx,
                        "title": parsed.title,
                        "company": parsed.company,
                        "status": "duplicate",
                        "reason": "Sudah ada di katalog (perusahaan & judul sama)",
                    }
                )
                continue

            if payload.skip_duplicates and dup_key in batch_keys:
                duplicate_count += 1
                row_reports.append(
                    {
                        "row_number": idx,
                        "title": parsed.title,
                        "company": parsed.company,
                        "status": "duplicate",
                        "reason": "Duplikat dengan baris sebelumnya dalam file",
                    }
                )
                continue

            batch_keys.add(dup_key)
            base_slug = parsed.slug or _slugify(f"{parsed.company}-{parsed.title}")
            slug = base_slug
            if slug in existing_slugs:
                slug = f"{base_slug[:70]}-{uuid.uuid4().hex[:6]}"
            existing_slugs.add(slug)

            valid_count += 1
            to_insert.append(
                {
                    "slug": slug,
                    "title": parsed.title,
                    "company": parsed.company,
                    "domain": parsed.domain,
                    "location": parsed.location,
                    "work_mode": parsed.work_mode,
                    "program_type": parsed.program_type,
                    "min_semester": parsed.min_semester,
                    "min_gpa": parsed.min_gpa,
                    "duration_months": parsed.duration_months,
                    "majors": parsed.majors,
                    "skills": parsed.skills,
                    "required_documents": parsed.required_documents or ["cv"],
                    "deadline": parsed.deadline.isoformat() if parsed.deadline else None,
                    "source_platform": parsed.source_platform,
                    "source_url": parsed.source_url,
                    "source_type": parsed.source_type,
                    "description": parsed.description,
                    "is_active": parsed.is_active,
                }
            )
            row_reports.append(
                {
                    "row_number": idx,
                    "title": parsed.title,
                    "company": parsed.company,
                    "status": "valid",
                    "reason": "Siap dipublikasikan",
                }
            )

        inserted_count = 0
        if not payload.dry_run and to_insert:
            try:
                inserted = await db.insert("opportunity_feed", to_insert)
                inserted_count = len(inserted)
            except SupabaseError as exc:
                raise ProblemError(
                    422,
                    "validation_error",
                    "Gagal menyimpan impor massal",
                    "Sebagian data ditolak oleh basis data. Periksa ulang format kolomnya.",
                ) from exc

            await db.record_audit(
                user_id=actor_id,
                action="admin.opportunity.bulk_import",
                meta={
                    "total_rows": len(payload.items),
                    "inserted_count": inserted_count,
                    "skipped_duplicates": duplicate_count,
                    "invalid_count": invalid_count,
                },
            )

        return {
            "dry_run": payload.dry_run,
            "total_rows": len(payload.items),
            "valid_count": valid_count,
            "inserted_count": inserted_count,
            "skipped_duplicates": duplicate_count,
            "invalid_count": invalid_count,
            "rows": row_reports,
        }

    async def draft_opportunity_from_text(
        self, payload: OpportunityDraftRequest
    ) -> dict[str, Any]:
        """Run stateless extraction pipeline to prefill opportunity form without persisting rows."""
        if self._extraction_service is None:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Engine ekstraksi belum siap.",
            )

        use_url = bool(payload.source_url and not payload.text.strip())
        req = ExtractionRequest(
            source_type="url" if use_url else "text",
            text=payload.text.strip(),
            url=payload.source_url if use_url else None,
            doc_kind="lowongan",
            save=False,
        )
        outcome = await self._extraction_service.create(req, user_id=None)
        res = outcome.result

        title = str(_field_value(res, "position") or "").strip()
        company = str(_field_value(res, "company") or "").strip()
        raw_source_for_loc = outcome.extracted_text or payload.text.strip() or ""
        location = _sanitize_location(_field_value(res, "location"), raw_source_for_loc)

        raw_mode = str(_field_value(res, "work_mode") or "tidak_disebutkan").strip().lower()
        work_mode = raw_mode if raw_mode in _ALLOWED_WORK_MODES else "tidak_disebutkan"

        raw_type = str(_field_value(res, "program_type") or "mandiri").strip().lower()
        program_type = raw_type if raw_type in _ALLOWED_PROGRAM_TYPES else "mandiri"

        raw_sem = _field_value(res, "min_semester")
        min_semester = (
            int(raw_sem)
            if isinstance(raw_sem, (int, float)) and 1 <= int(raw_sem) <= 14
            else None
        )

        raw_gpa = _field_value(res, "min_gpa")
        min_gpa = (
            round(float(raw_gpa), 2)
            if isinstance(raw_gpa, (int, float)) and 0.0 <= float(raw_gpa) <= 4.0
            else None
        )

        raw_dur = _field_value(res, "duration_months")
        duration_months = (
            round(float(raw_dur), 1)
            if isinstance(raw_dur, (int, float)) and 0 < float(raw_dur) <= 24
            else None
        )

        majors_raw = _field_value(res, "accepted_majors")
        majors = (
            [str(m).strip() for m in majors_raw if str(m).strip()][:12]
            if isinstance(majors_raw, list)
            else []
        )

        skills_combined: list[str] = []
        seen_skills: set[str] = set()
        for field_key in ("required_skills", "preferred_skills"):
            vals = _field_value(res, field_key)
            if isinstance(vals, list):
                for item in vals:
                    cleaned = str(item).strip()
                    if cleaned and cleaned.lower() not in seen_skills:
                        seen_skills.add(cleaned.lower())
                        skills_combined.append(cleaned)
                    if len(skills_combined) >= 12:
                        break

        docs_raw = _field_value(res, "required_documents")
        required_documents = (
            [str(d).strip() for d in docs_raw if str(d).strip()][:10]
            if isinstance(docs_raw, list) and docs_raw
            else ["cv"]
        )

        raw_deadline = _field_value(res, "deadline")
        deadline_iso: str | None = None
        if isinstance(raw_deadline, str) and len(raw_deadline) >= 10:
            try:
                deadline_iso = date.fromisoformat(raw_deadline[:10]).isoformat()
            except ValueError:
                deadline_iso = None

        source_snippet = (
            outcome.extracted_text or payload.text.strip() or ""
        ).strip()[:1200]
        domain = _infer_domain(title, majors, skills_combined)

        warnings: list[str] = []
        if not title:
            warnings.append("Judul posisi belum terbaca otomatis. Silakan isi manual.")
        if not company:
            warnings.append("Nama perusahaan belum terbaca otomatis. Silakan isi manual.")
        if outcome.degraded:
            warnings.append(
                "Kuota LLM harian sedang penuh; draf dibaca memakai aturan lokal & NER."
            )

        return {
            "draft": {
                "title": title,
                "company": company,
                "domain": domain,
                "location": location,
                "work_mode": work_mode,
                "program_type": program_type,
                "min_semester": min_semester,
                "min_gpa": min_gpa,
                "duration_months": duration_months,
                "majors": majors,
                "skills": skills_combined,
                "required_documents": required_documents,
                "deadline": deadline_iso,
                "source_platform": _platform_from_url(payload.source_url),
                "source_url": payload.source_url,
                "source_type": "curated",
                "description": source_snippet,
                "is_active": True,
            },
            "pipeline_version": outcome.pipeline_version,
            "warnings": warnings,
        }

    # ------------------------------------------------------------ AI Telemetry

    async def ai_telemetry(self, *, days: int = 14) -> dict[str, Any]:
        db = self._require_admin_db()
        clamped_days = max(1, min(days, 90))
        try:
            raw = await db.rpc("admin_ai_telemetry", {"p_days": clamped_days})
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memuat telemetri AI.",
            ) from exc

        data = dict(raw) if isinstance(raw, dict) else {}
        data["days"] = int(data.get("days") or clamped_days)
        data["generated_at"] = datetime.now(UTC).isoformat()
        data["llm_budget_daily_usd"] = max(0.0, float(self._settings.llm_daily_budget_usd))
        data["llm_key_count"] = len(self._settings.llm_api_keys_list)
        data["golden_benchmarks"] = _load_golden_benchmarks(self._reports_dir)
        data["kb_coverage"] = await self._build_kb_coverage(db)
        return data

    async def _build_kb_coverage(self, db: SupabaseAdmin) -> dict[str, Any]:
        """Return live KB document/chunk counts paired with anonymized doc-tag feedback."""
        chunks = load_kb_chunks()
        docs: dict[str, dict[str, Any]] = {}
        for ch in chunks:
            entry = docs.setdefault(
                ch.doc_id,
                {
                    "doc_id": ch.doc_id,
                    "doc_title": ch.doc_title,
                    "chunk_count": 0,
                    "sample_sections": [],
                    "helpful": 0,
                    "unhelpful": 0,
                },
            )
            entry["chunk_count"] = int(entry["chunk_count"]) + 1
            samples: list[str] = entry["sample_sections"]
            if len(samples) < 3:
                samples.append(ch.section_title)

        unmapped = {"helpful": 0, "unhelpful": 0}
        try:
            fb_rows = await db.select(
                "feedback",
                params={
                    "select": "helpful,note",
                    "target_type": "eq.assistant",
                },
                limit=500,
            )
        except SupabaseError:
            fb_rows = []

        for row in fb_rows:
            note = str(row.get("note") or "")
            m = re.search(r"\bdoc:([a-z0-9_]+)\b", note, flags=re.IGNORECASE)
            doc_key = m.group(1) if m else "none"
            is_ok = bool(row.get("helpful"))
            if doc_key in docs:
                docs[doc_key]["helpful" if is_ok else "unhelpful"] += 1
            else:
                unmapped["helpful" if is_ok else "unhelpful"] += 1

        doc_list = list(docs.values())
        return {
            "total_docs": len(doc_list),
            "total_chunks": len(chunks),
            "documents": doc_list,
            "unmapped_feedback": unmapped,
        }

    # -------------------------------------------------------- Anonymized Feedback

    async def list_feedback(
        self,
        *,
        target_type: str = "all",
        helpful: str = "all",
        q: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        db = self._require_admin_db()
        try:
            # Never select user_id or target_id — strictly Zero-PII
            rows = await db.select(
                "feedback",
                params={
                    "select": "id,target_type,helpful,note,created_at",
                    "order": "created_at.desc",
                },
                limit=500,
            )
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memuat umpan balik anonim.",
            ) from exc

        by_target: dict[str, dict[str, Any]] = {
            t: {"total": 0, "helpful": 0, "unhelpful": 0, "helpful_pct": 0.0}
            for t in _FEEDBACK_TARGETS
        }
        total_all = 0
        helpful_all = 0

        for row in rows:
            t = str(row.get("target_type") or "")
            is_ok = bool(row.get("helpful"))
            total_all += 1
            if is_ok:
                helpful_all += 1
            if t in by_target:
                by_target[t]["total"] += 1
                if is_ok:
                    by_target[t]["helpful"] += 1
                else:
                    by_target[t]["unhelpful"] += 1

        for stats in by_target.values():
            t_count = stats["total"]
            stats["helpful_pct"] = (
                round((stats["helpful"] / t_count) * 100, 1) if t_count > 0 else 0.0
            )

        filtered = rows
        if target_type in _FEEDBACK_TARGETS:
            filtered = [r for r in filtered if str(r.get("target_type") or "") == target_type]
        if helpful == "true":
            filtered = [r for r in filtered if bool(r.get("helpful"))]
        elif helpful == "false":
            filtered = [r for r in filtered if not bool(r.get("helpful"))]
        cleaned_q = (q or "").strip().lower()
        if cleaned_q:
            filtered = [
                r
                for r in filtered
                if cleaned_q in str(r.get("note") or "").lower()
                or cleaned_q in str(r.get("target_type") or "").lower()
            ]

        safe_limit = max(1, min(limit, 100))
        safe_offset = max(0, offset)
        page_rows = filtered[safe_offset : safe_offset + safe_limit]

        items = [
            {
                "id": str(row.get("id") or ""),
                "target_type": str(row.get("target_type") or ""),
                "helpful": bool(row.get("helpful")),
                "note": redact_pii(str(row["note"])) if row.get("note") else None,
                "created_at": row.get("created_at"),
            }
            for row in page_rows
        ]

        return {
            "summary": {
                "total": total_all,
                "helpful": helpful_all,
                "unhelpful": total_all - helpful_all,
                "helpful_pct": (
                    round((helpful_all / total_all) * 100, 1) if total_all > 0 else 0.0
                ),
                "by_target": by_target,
            },
            "items": items,
            "total": len(filtered),
        }

    # ------------------------------------------------- Operations & Audit Logs

    async def operations(self) -> dict[str, Any]:
        db = self._require_admin_db()
        try:
            ops_raw = await db.rpc("admin_operations_summary", {})
            audit_rows = await db.select(
                "audit_logs",
                params={
                    "select": "id,action,meta,created_at",
                    "order": "created_at.desc",
                },
                limit=50,
            )
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memuat data operasional dan log audit.",
            ) from exc

        ops = dict(ops_raw) if isinstance(ops_raw, dict) else {}
        rem_raw = ops.get("reminders")
        rem = dict(rem_raw) if isinstance(rem_raw, dict) else {}
        raw_errors = rem.get("recent_errors")
        clean_errors: list[dict[str, Any]] = []
        if isinstance(raw_errors, list):
            for err in raw_errors:
                if not isinstance(err, dict):
                    continue
                msg = redact_pii(str(err.get("error") or ""))[:160]
                clean_errors.append(
                    {
                        "kind": str(err.get("kind") or ""),
                        "send_on": str(err.get("send_on") or ""),
                        "error": msg,
                    }
                )
        rem["recent_errors"] = clean_errors

        audit_logs: list[dict[str, Any]] = [
            {
                "id": row.get("id"),
                "action": str(row.get("action") or ""),
                "meta": row.get("meta") if isinstance(row.get("meta"), dict) else {},
                "created_at": row.get("created_at"),
            }
            for row in audit_rows
        ]

        return {
            "generated_at": datetime.now(UTC).isoformat(),
            "reminders": {
                "scheduled": int(rem.get("scheduled") or 0),
                "sent": int(rem.get("sent") or 0),
                "failed": int(rem.get("failed") or 0),
                "by_kind": (
                    rem.get("by_kind")
                    if isinstance(rem.get("by_kind"), dict)
                    else {"d7": 0, "d3": 0, "d1": 0}
                ),
                "recent_errors": clean_errors,
            },
            "search_cache": (
                ops.get("search_cache")
                if isinstance(ops.get("search_cache"), dict)
                else {"total_entries": 0, "active_entries": 0, "expired_entries": 0}
            ),
            "audit_logs": audit_logs,
        }

    async def purge_expired_cache(
        self, *, actor_id: uuid.UUID | None
    ) -> dict[str, Any]:
        db = self._require_admin_db()
        now_iso = datetime.now(UTC).isoformat()
        try:
            # B-01: `opportunity_search_cache` primary key is `id` (not `cache_key`).
            expired = await db.select(
                "opportunity_search_cache",
                params={"select": "id", "expires_at": f"lte.{now_iso}"},
                limit=500,
            )
            deleted_count = len(expired)
            if deleted_count > 0:
                await db.delete(
                    "opportunity_search_cache",
                    params={"expires_at": f"lte.{now_iso}"},
                )
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal membersihkan cache pencarian kedaluwarsa.",
            ) from exc

        await db.record_audit(
            user_id=actor_id,
            action="admin.cache.purge",
            meta={"deleted_count": deleted_count},
        )
        return {"deleted_count": deleted_count}

    async def retry_failed_reminders(
        self, *, actor_id: uuid.UUID | None
    ) -> dict[str, Any]:
        """Reset error flag on failed reminders whose posting deadline hasn't passed (B-08)."""
        db = self._require_admin_db()
        today_iso = date.today().isoformat()
        try:
            failed_rows = await db.select(
                "reminders",
                params={
                    "select": "id,send_on,applications(deadline,postings(deadline))",
                    "sent_at": "is.null",
                    "error": "not.is.null",
                },
                limit=500,
            )
            eligible_ids: list[str] = []
            for row in failed_rows:
                rid = str(row.get("id") or "")
                if not rid:
                    continue
                app_obj = row.get("applications")
                app_row = app_obj if isinstance(app_obj, dict) else {}
                post_obj = app_row.get("postings")
                post_row = post_obj if isinstance(post_obj, dict) else {}
                effective_deadline = str(
                    app_row.get("deadline")
                    or post_row.get("deadline")
                    or row.get("send_on")
                    or ""
                )[:10]
                if not effective_deadline or effective_deadline >= today_iso:
                    eligible_ids.append(rid)

            reset_count = 0
            for rid in eligible_ids:
                updated = await db.update(
                    "reminders",
                    params={"id": f"eq.{rid}", "sent_at": "is.null", "error": "not.is.null"},
                    values={"error": None},
                )
                reset_count += len(updated)
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal mereset antrean pengingat email yang gagal.",
            ) from exc

        await db.record_audit(
            user_id=actor_id,
            action="admin.reminders.retry_failed",
            meta={"reset_count": reset_count},
        )
        return {"reset_count": reset_count}

    # ---------------------------------------------- Global Site Announcements

    @staticmethod
    def _announcement_status(row: dict[str, Any], now: datetime) -> str:
        if not bool(row.get("is_active", True)):
            return "inactive"
        starts_raw = row.get("starts_at")
        ends_raw = row.get("ends_at")
        starts = _parse_iso_dt(starts_raw)
        ends = _parse_iso_dt(ends_raw)
        if starts and starts > now:
            return "scheduled"
        if ends and ends <= now:
            return "ended"
        return "live"

    async def list_active_announcements(self) -> dict[str, Any]:
        """Public non-PII endpoint returning up to 2 currently active scheduled announcements."""
        if self._admin is None:
            return {"items": []}
        try:
            rows = await self._admin.select(
                "site_announcements",
                params={"is_active": "eq.true", "order": "starts_at.desc"},
                limit=20,
            )
        except SupabaseError:
            return {"items": []}

        now = datetime.now(UTC)
        live_items = [
            {
                "id": str(row.get("id") or ""),
                "title": str(row.get("title") or ""),
                "body": str(row.get("body") or ""),
                "tone": str(row.get("tone") or "info"),
                "cta_label": row.get("cta_label"),
                "cta_href": row.get("cta_href"),
                "starts_at": row.get("starts_at"),
                "ends_at": row.get("ends_at"),
            }
            for row in rows
            if self._announcement_status(row, now) == "live"
        ][:2]
        return {"items": live_items}

    async def list_announcements(self) -> dict[str, Any]:
        db = self._require_admin_db()
        try:
            rows = await db.select(
                "site_announcements",
                params={"order": "created_at.desc"},
                limit=50,
            )
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memuat daftar pengumuman global.",
            ) from exc

        now = datetime.now(UTC)
        items = [
            {**row, "live_status": self._announcement_status(row, now)}
            for row in rows
        ]
        return {"items": items, "total": len(items)}

    async def create_announcement(
        self, payload: AnnouncementCreateRequest, *, actor_id: uuid.UUID | None
    ) -> dict[str, Any]:
        db = self._require_admin_db()
        now = datetime.now(UTC)
        starts_at = payload.starts_at or now
        if payload.ends_at and payload.ends_at <= starts_at:
            raise ProblemError(
                422,
                "validation_error",
                "Jadwal tidak valid",
                "Waktu berakhir harus lebih lambat dari waktu mulai.",
            )
        row = {
            "title": payload.title,
            "body": payload.body,
            "tone": payload.tone,
            "cta_label": payload.cta_label,
            "cta_href": payload.cta_href,
            "starts_at": starts_at.isoformat(),
            "ends_at": payload.ends_at.isoformat() if payload.ends_at else None,
            "is_active": payload.is_active,
        }
        try:
            inserted = await db.insert("site_announcements", [row])
        except SupabaseError as exc:
            raise ProblemError(
                422,
                "validation_error",
                "Gagal membuat pengumuman",
                "Periksa kembali judul, isi, dan jadwal pengumuman.",
            ) from exc

        created = inserted[0] if inserted else row
        await db.record_audit(
            user_id=actor_id,
            action="admin.announcement.create",
            meta={"announcement_id": str(created.get("id") or ""), "tone": payload.tone},
        )
        return {"item": {**created, "live_status": self._announcement_status(created, now)}}

    async def update_announcement(
        self,
        announcement_id: uuid.UUID,
        payload: AnnouncementUpdateRequest,
        *,
        actor_id: uuid.UUID | None,
    ) -> dict[str, Any]:
        db = self._require_admin_db()
        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            raise ProblemError(
                422,
                "validation_error",
                "Tidak ada perubahan",
                "Kirim minimal satu bidang pengumuman yang ingin diperbarui.",
            )
        for dt_key in ("starts_at", "ends_at"):
            if dt_key in updates and isinstance(updates[dt_key], datetime):
                updates[dt_key] = updates[dt_key].isoformat()

        try:
            updated = await db.update(
                "site_announcements",
                params={"id": f"eq.{announcement_id}"},
                values=updates,
            )
        except SupabaseError as exc:
            raise ProblemError(
                422,
                "validation_error",
                "Gagal memperbarui pengumuman",
                "Periksa kembali jadwal dan isi pengumuman.",
            ) from exc

        if not updated:
            raise ProblemError(
                404,
                "not_found",
                "Pengumuman tidak ditemukan",
                "Pengumuman yang ingin diperbarui sudah tidak ada.",
            )

        item = updated[0]
        await db.record_audit(
            user_id=actor_id,
            action="admin.announcement.update",
            meta={"announcement_id": str(announcement_id), "fields": sorted(updates.keys())},
        )
        now = datetime.now(UTC)
        return {"item": {**item, "live_status": self._announcement_status(item, now)}}

    async def delete_announcement(
        self, announcement_id: uuid.UUID, *, actor_id: uuid.UUID | None
    ) -> dict[str, Any]:
        db = self._require_admin_db()
        existing = await db.select_one(
            "site_announcements", params={"id": f"eq.{announcement_id}"}
        )
        if existing is None:
            raise ProblemError(
                404,
                "not_found",
                "Pengumuman tidak ditemukan",
                "Pengumuman yang ingin dihapus sudah tidak ada.",
            )
        try:
            await db.delete("site_announcements", params={"id": f"eq.{announcement_id}"})
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal menghapus pengumuman.",
            ) from exc

        await db.record_audit(
            user_id=actor_id,
            action="admin.announcement.delete",
            meta={"announcement_id": str(announcement_id)},
        )
        return {"deleted": True, "id": str(announcement_id)}

    # ---------------------------------------------- Internal Team Admin Roster

    async def list_team_admins(
        self, *, actor_id: uuid.UUID | None
    ) -> dict[str, Any]:
        """Return ONLY internal team accounts with `app_metadata.role == 'admin'` (0 students)."""
        db = self._require_admin_db()
        admins: list[dict[str, Any]] = []
        actor_str = str(actor_id) if actor_id else ""
        try:
            rpc_rows = await db.rpc("admin_list_team_accounts", {})
            if isinstance(rpc_rows, list):
                for user in rpc_rows:
                    if not isinstance(user, dict):
                        continue
                    uid = str(user.get("id") or "")
                    admins.append(
                        {
                            "id": uid,
                            "email": str(user.get("email") or ""),
                            "created_at": user.get("created_at"),
                            "last_sign_in_at": user.get("last_sign_in_at"),
                            "is_self": bool(actor_str and uid == actor_str),
                        }
                    )
            else:
                page = 1
                while page <= 15:
                    users = await db.list_auth_users(page=page, per_page=200)
                    if not users:
                        break
                    for user in users:
                        meta = user.get("app_metadata")
                        if (
                            isinstance(meta, dict)
                            and str(meta.get("role") or "").strip().lower() == "admin"
                        ):
                            uid = str(user.get("id") or "")
                            admins.append(
                                {
                                    "id": uid,
                                    "email": str(user.get("email") or ""),
                                    "created_at": user.get("created_at"),
                                    "last_sign_in_at": user.get("last_sign_in_at"),
                                    "is_self": bool(actor_str and uid == actor_str),
                                }
                            )
                    if len(users) < 200:
                        break
                    page += 1
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memuat daftar anggota tim admin.",
            ) from exc

        admins.sort(key=lambda item: (not item["is_self"], item["email"].lower()))
        return {"items": admins, "total": len(admins)}

    async def revoke_team_admin(
        self,
        payload: AdminTeamRevokeRequest,
        *,
        actor_id: uuid.UUID | None,
    ) -> dict[str, Any]:
        """Revoke admin role from another internal team member (self-revoke forbidden)."""
        db = self._require_admin_db()
        if actor_id is not None and payload.user_id == actor_id:
            raise ProblemError(
                400,
                "cannot_revoke_self",
                "Tidak bisa mencabut akses sendiri",
                "Kamu tidak dapat mencabut hak admin dari akunmu sendiri.",
            )

        target_user: dict[str, Any] | None = None
        target_str = str(payload.user_id)
        try:
            if hasattr(db, "auth_user"):
                target_user = await db.auth_user(payload.user_id)
            else:
                page = 1
                while page <= 15 and target_user is None:
                    users = await db.list_auth_users(page=page, per_page=200)
                    if not users:
                        break
                    for user in users:
                        if str(user.get("id") or "") == target_str:
                            target_user = user
                            break
                    if len(users) < 200:
                        break
                    page += 1
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal memeriksa akun anggota tim.",
            ) from exc

        if target_user is None:
            raise ProblemError(
                404,
                "not_found",
                "Akun tim tidak ditemukan",
                "Anggota tim yang dipilih sudah tidak tersedia.",
            )

        existing_meta = (
            dict(target_user["app_metadata"])
            if isinstance(target_user.get("app_metadata"), dict)
            else {}
        )
        if str(existing_meta.get("role") or "").strip().lower() != "admin":
            raise ProblemError(
                404,
                "not_found",
                "Bukan akun admin",
                "Akun tersebut tidak memiliki hak admin aktif.",
            )

        existing_meta["role"] = None
        try:
            await db.update_auth_user_app_metadata(payload.user_id, existing_meta)
        except SupabaseError as exc:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Gagal mencabut hak admin anggota tim.",
            ) from exc

        await db.record_audit(
            user_id=actor_id,
            action="admin.role.revoke",
            meta={"target_role": "admin"},
        )
        return {"revoked": True, "id": target_str}


def _parse_iso_dt(raw: Any) -> datetime | None:
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        dt = datetime.fromisoformat(raw.strip().replace("Z", "+00:00"))
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)
    except ValueError:
        return None

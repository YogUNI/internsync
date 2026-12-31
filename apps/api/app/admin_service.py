"""Internal INTERNSYNC team admin service — strictly Zero-PII (ADR 0019 / docs/21)."""

from __future__ import annotations

import pathlib
import time
from datetime import UTC, datetime
from typing import Any

from app.config import Settings
from app.db import SupabaseAdmin, SupabaseError
from app.errors import ProblemError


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
    ) -> None:
        self._settings = settings
        self._admin = admin
        self._ner_model = ner_model
        self._assistant_router = assistant_router
        self._llm_client = llm_client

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
            "runtime_health": self._runtime_health(
                supabase_ok=True, supabase_latency_ms=latency_ms
            ),
            "funnel": funnel,
            "eligibility_distribution": eligibility_distribution,
            "portfolio_adoption": portfolio_adoption,
        }

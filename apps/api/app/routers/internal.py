"""Internal cron endpoints (docs/05 §6): POST /internal/cron/reminders."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, Request

from app.errors import ProblemError
from app.ratelimit import limiter
from app.routers.internal_auth import require_cron_secret

router = APIRouter(prefix="/internal", tags=["ops"])


@router.post(
    "/cron/reminders",
    responses={
        200: {"description": "Ringkasan pengiriman"},
        401: {"description": "unauthorized (x-cron-secret)"},
        429: {"description": "rate_limited"},
        503: {"description": "email belum dikonfigurasi"},
    },
)
@limiter.limit("10/minute")
async def run_reminders(
    request: Request,
    _: None = Depends(require_cron_secret),
) -> dict[str, Any]:
    service: Any = getattr(request.app.state, "reminder_service", None)
    if service is None:
        raise ProblemError(
            503,
            "internal_error",
            "Email belum dikonfigurasi",
            "Layanan email belum siap.",
        )
    result = await service.run(today=datetime.now(UTC).date())
    return {"sent": result.sent, "failed": result.failed, "skipped": result.skipped}


@router.post(
    "/cron/retention",
    responses={
        200: {"description": "Ringkasan penghapusan data kedaluwarsa"},
        401: {"description": "unauthorized (x-cron-secret)"},
        429: {"description": "rate_limited"},
        503: {"description": "database belum dikonfigurasi"},
    },
)
@limiter.limit("10/minute")
async def run_retention(
    request: Request,
    _: None = Depends(require_cron_secret),
) -> dict[str, Any]:
    """Purge posters > 1 hour and llm_usage/audit_logs > 90 days (docs/08 §4, docs/15 P1-10)."""
    admin: Any = getattr(request.app.state, "admin", None)
    if admin is None:
        raise ProblemError(
            503,
            "internal_error",
            "Database belum dikonfigurasi",
            "Layanan database belum siap.",
        )
    summary = await admin.rpc("purge_expired_data", {})
    if not isinstance(summary, dict):
        return {"result": summary}
    raw_paths = summary.get("expired_poster_paths")
    paths = [str(p) for p in raw_paths] if isinstance(raw_paths, list) else []
    posters_deleted = (
        await admin.delete_storage_objects("posters", paths)
        if paths and hasattr(admin, "delete_storage_objects")
        else 0
    )
    return {
        "posters_deleted": posters_deleted,
        "llm_usage_deleted": int(summary.get("llm_usage_deleted") or 0),
        "audit_logs_deleted": int(summary.get("audit_logs_deleted") or 0),
    }
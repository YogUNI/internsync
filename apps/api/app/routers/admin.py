"""Internal INTERNSYNC team admin router (`/v1/admin/*`, ADR 0019 / docs/21)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request

from app.admin_service import AdminService
from app.deps import AdminUser
from app.errors import ProblemError
from app.ratelimit import limiter

router = APIRouter(prefix="/admin", tags=["admin"])


def _service(request: Request) -> AdminService:
    svc = getattr(request.app.state, "admin_service", None)
    if svc is None:
        raise ProblemError(
            503,
            "internal_error",
            "Service unavailable",
            "Layanan admin belum siap.",
        )
    return svc  # type: ignore[no-any-return]


@router.get("/overview")
@limiter.limit("120/minute")
async def admin_overview(request: Request, _admin: AdminUser) -> dict[str, Any]:
    """Aggregated Zero-PII KPIs, runtime health, activity funnel & adoption metrics."""
    return await _service(request).overview()

"""Public active site announcements endpoint (`/v1/announcements/active`, docs/23 Step 4)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request

from app.admin_service import AdminService
from app.ratelimit import limiter

router = APIRouter(prefix="/announcements", tags=["announcements"])


@router.get("/active")
@limiter.limit("120/minute")
async def active_announcements(request: Request) -> dict[str, Any]:
    """Return up to 2 currently active, non-PII scheduled announcements for `/beranda`."""
    svc: AdminService | None = getattr(request.app.state, "admin_service", None)
    if svc is None:
        return {"items": []}
    return await svc.list_active_announcements()

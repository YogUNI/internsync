"""Account endpoints: GET /v1/me/export (docs/05 §4, docs/10 6.3)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request, Response

from app.deps import CurrentUser
from app.errors import ProblemError
from app.export_service import ExportService
from app.ratelimit import EXPORT_LIMIT, limiter

router = APIRouter(tags=["me"])


@router.get(
    "/me/export",
    responses={
        200: {"description": "Arsip JSON seluruh data akun"},
        401: {"description": "unauthorized (tamu harus masuk)"},
        429: {"description": "rate_limited"},
        503: {"description": "internal_error"},
    },
)
@limiter.limit(EXPORT_LIMIT)
async def export_me(request: Request, response: Response, principal: CurrentUser) -> dict[str, Any]:
    """Every row that belongs to the caller, as one JSON archive."""
    if principal.is_guest or principal.user_id is None:
        raise ProblemError(401, "unauthorized", "Unauthorized", "Ekspor butuh akun.")

    service: ExportService | None = getattr(request.app.state, "export_service", None)
    if service is None:
        raise ProblemError(503, "internal_error", "Service unavailable", "Layanan belum siap.")

    payload = await service.build(user_id=principal.user_id, email=principal.email)
    response.headers["Content-Disposition"] = (
        f'attachment; filename="{ExportService.filename()}"'
    )
    return payload
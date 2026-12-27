"""Account endpoints: GET /v1/me/export (docs/05 §4, docs/10 6.3)."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Header, Request, Response

from app.deps import CurrentUser
from app.errors import ProblemError
from app.export_service import ExportService
from app.ratelimit import DELETE_ACCOUNT_LIMIT, EXPORT_LIMIT, limiter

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
    admin: Any = getattr(request.app.state, "admin", None)
    if admin is not None and callable(getattr(admin, "record_audit", None)):
        await admin.record_audit(user_id=principal.user_id, action="export_account")
    response.headers["Content-Disposition"] = (
        f'attachment; filename="{ExportService.filename()}"'
    )
    return payload


@router.delete(
    "/me",
    responses={
        200: {"description": "Akun dan seluruh datanya dihapus"},
        400: {"description": "bad_request (X-Confirm-Delete bukan true)"},
        401: {"description": "unauthorized (tamu harus masuk)"},
        429: {"description": "rate_limited"},
        503: {"description": "internal_error"},
    },
)
@limiter.limit(DELETE_ACCOUNT_LIMIT)
async def delete_me(
    request: Request,
    response: Response,
    principal: CurrentUser,
    confirm_delete: Annotated[str | None, Header(alias="X-Confirm-Delete")] = None,
) -> dict[str, bool]:
    """Delete the caller's account (docs/05 §4). The UI asks the user to type HAPUS first."""
    del response
    if principal.is_guest or principal.user_id is None:
        raise ProblemError(401, "unauthorized", "Unauthorized", "Hapus akun butuh akun.")

    if (confirm_delete or "").strip().lower() != "true":
        raise ProblemError(
            400,
            "bad_request",
            "Konfirmasi diperlukan",
            "Kirim header X-Confirm-Delete: true setelah pengguna mengetik HAPUS.",
        )

    admin: Any = getattr(request.app.state, "admin", None)
    if admin is None or not callable(getattr(admin, "delete_auth_user", None)):
        raise ProblemError(503, "internal_error", "Service unavailable", "Layanan belum siap.")

    if callable(getattr(admin, "record_audit", None)):
        await admin.record_audit(user_id=principal.user_id, action="delete_account")
    if callable(getattr(admin, "delete_user_posters", None)):
        await admin.delete_user_posters(principal.user_id)
    await admin.delete_auth_user(principal.user_id)
    return {"deleted": True}

"""Email unsubscribe link and reminder cron endpoint (docs/10 5.6)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse

from app.email_service import verify_unsubscribe_token
from app.ratelimit import UNSUBSCRIBE_LIMIT, limiter

router = APIRouter(tags=["reminders"])


@router.get(
    "/email/unsubscribe",
    response_class=HTMLResponse,
    responses={
        400: {"description": "tautan tidak sah"},
        429: {"description": "rate_limited"},
    },
)
@limiter.limit(UNSUBSCRIBE_LIMIT)
async def unsubscribe(request: Request, token: str = "") -> HTMLResponse:
    settings = request.app.state.settings
    secret = settings.email_unsubscribe_secret or settings.cron_shared_secret
    user_id = verify_unsubscribe_token(token, secret)
    if user_id is None:
        return HTMLResponse(
            status_code=400,
            content=(
                "<!doctype html><html lang='id'><meta charset='utf-8'>"
                "<title>Tautan tidak sah</title>"
                "<p>Tautan berhenti berlangganan ini tidak sah atau sudah kedaluwarsa.</p>"
                "</html>"
            ),
        )

    admin: Any = getattr(request.app.state, "admin", None)
    if admin is None:
        return HTMLResponse(
            status_code=503,
            content=(
                "<!doctype html><html lang='id'><meta charset='utf-8'>"
                "<title>Layanan tidak tersedia</title>"
                "<h1>Layanan sementara tidak tersedia</h1>"
                "<p>Kami belum bisa memproses permintaanmu sekarang. "
                "Coba lagi beberapa saat lagi.</p>"
                "</html>"
            ),
        )

    await admin.insert(
        "consents",
        [
            {
                "user_id": str(user_id),
                "purpose": "reminders",
                "policy_version": "v1",
                "granted": False,
            }
        ],
    )

    return HTMLResponse(
        content=(
            "<!doctype html><html lang='id'><meta charset='utf-8'>"
            "<title>Pengingat dimatikan</title>"
            "<h1>Pengingat dimatikan</h1>"
            "<p>Kamu tidak akan lagi menerima email pengingat tenggat. "
            "Kamu bisa menyalakannya lagi di halaman Akun.</p>"
            "</html>"
        )
    )
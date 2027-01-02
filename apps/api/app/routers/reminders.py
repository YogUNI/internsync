"""Email unsubscribe link endpoints (docs/10 5.6, docs/15 P2-03)."""

from __future__ import annotations

import html
from typing import Any
from urllib.parse import parse_qs

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse

from app.email_service import verify_unsubscribe_token
from app.ratelimit import UNSUBSCRIBE_LIMIT, limiter

router = APIRouter(tags=["reminders"])

_INVALID_HTML = (
    "<!doctype html><html lang='id'><meta charset='utf-8'>"
    "<title>Tautan tidak sah</title>"
    "<p>Tautan berhenti berlangganan ini tidak sah atau sudah kedaluwarsa.</p>"
    "</html>"
)

_UNAVAILABLE_HTML = (
    "<!doctype html><html lang='id'><meta charset='utf-8'>"
    "<title>Layanan tidak tersedia</title>"
    "<h1>Layanan sementara tidak tersedia</h1>"
    "<p>Kami belum bisa memproses permintaanmu sekarang. "
    "Coba lagi beberapa saat lagi.</p>"
    "</html>"
)


def _secret(request: Request) -> str:
    settings = request.app.state.settings
    explicit = str(settings.email_unsubscribe_secret or "").strip()
    if explicit:
        return explicit
    # Allow fallback to cron secret ONLY for local fake-email E2E.
    if str(settings.email_provider or "").strip() == "fake":
        return str(settings.cron_shared_secret or "").strip()
    return ""


@router.get(
    "/email/unsubscribe",
    response_class=HTMLResponse,
    responses={
        400: {"description": "tautan tidak sah atau kedaluwarsa"},
        429: {"description": "rate_limited"},
        503: {"description": "layanan tidak tersedia"},
    },
)
@limiter.limit(UNSUBSCRIBE_LIMIT)
async def unsubscribe_confirm_page(request: Request, token: str = "") -> HTMLResponse:
    """Render confirmation form on GET so email link-scanners cannot revoke consent."""
    user_id = verify_unsubscribe_token(token, _secret(request))
    if user_id is None:
        return HTMLResponse(status_code=400, content=_INVALID_HTML)

    admin: Any = getattr(request.app.state, "admin", None)
    if admin is None:
        return HTMLResponse(status_code=503, content=_UNAVAILABLE_HTML)

    escaped_token = html.escape(token, quote=True)
    return HTMLResponse(
        content=(
            "<!doctype html><html lang='id'><meta charset='utf-8'>"
            "<title>Matikan pengingat email</title>"
            "<h1>Matikan pengingat tenggat?</h1>"
            "<p>Klik tombol di bawah untuk berhenti menerima email pengingat tenggat lamaran.</p>"
            "<form method='post' action='/v1/email/unsubscribe'>"
            f"<input type='hidden' name='token' value='{escaped_token}'>"
            "<button type='submit'>Matikan pengingat</button>"
            "</form></html>"
        )
    )


@router.post(
    "/email/unsubscribe",
    response_class=HTMLResponse,
    responses={
        400: {"description": "tautan tidak sah atau kedaluwarsa"},
        429: {"description": "rate_limited"},
        503: {"description": "layanan tidak tersedia"},
    },
)
@limiter.limit(UNSUBSCRIBE_LIMIT)
async def unsubscribe_execute(
    request: Request,
    token: str = "",
) -> HTMLResponse:
    """Revoke `reminders` consent via POST form or RFC 8058 One-Click Unsubscribe."""
    effective_token = token.strip()
    if not effective_token:
        raw_body = (await request.body()).decode("utf-8", errors="ignore")
        parsed = parse_qs(raw_body, keep_blank_values=False)
        effective_token = (parsed.get("token") or [""])[0].strip()
    user_id = verify_unsubscribe_token(effective_token, _secret(request))
    if user_id is None:
        return HTMLResponse(status_code=400, content=_INVALID_HTML)

    admin: Any = getattr(request.app.state, "admin", None)
    if admin is None:
        return HTMLResponse(status_code=503, content=_UNAVAILABLE_HTML)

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

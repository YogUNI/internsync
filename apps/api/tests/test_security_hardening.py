"""Security hardening regression tests for docs/25 Step 2 (M-01..M-06, L-01..L-04)."""

from __future__ import annotations

import base64
import uuid
from typing import Any

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from internsync_ai.preprocess.fetch_url import FetchError, _validate_url

from app.admin_service import _validate_probe_url
from app.config import Settings
from app.confirm_service import ConfirmService
from app.errors import ProblemError, register_exception_handlers
from app.extraction_service import validate_image_payload
from app.guest_ticket import GuestTickets
from app.main import create_app
from app.middleware import BodySizeLimitMiddleware
from app.routers.reminders import _secret
from app.schemas.extraction import ExtractionRequest, GuestConfirmRequest


def test_asgi_body_size_limit_blocks_chunked_stream_without_content_length() -> None:
    """M-01: Pure ASGI BodySizeLimitMiddleware enforces limit on chunked requests."""
    app = FastAPI()
    register_exception_handlers(app)
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=128)

    @app.post("/echo")
    async def echo(request: Request) -> dict[str, int]:
        body = await request.body()
        return {"size": len(body)}

    client = TestClient(app)

    def _chunked_big() -> Any:
        yield b"a" * 80
        yield b"b" * 80

    res = client.post("/echo", content=_chunked_big())
    assert res.status_code == 413
    assert res.json()["code"] == "payload_too_large"

    ok = client.post("/echo", content=b"small")
    assert ok.status_code == 200
    assert ok.json()["size"] == 5


def test_poster_magic_bytes_validation_blocks_spoofed_files() -> None:
    """M-02: Non-image bytes disguised as image/png|jpeg|webp must be rejected (422)."""
    fake_svg = base64.b64encode(b"<svg xmlns='http://www.w3.org/2000/svg'></svg>").decode()
    for mime in ("image/png", "image/jpeg", "image/webp"):
        req = ExtractionRequest(
            source_type="image",
            image_base64=fake_svg,
            image_mime=mime,
        )
        with pytest.raises(ProblemError) as exc_info:
            validate_image_payload(req)
        assert exc_info.value.status == 422

    # Real raster magic headers pass cleanly
    png_b64 = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 16).decode()
    jpg_b64 = base64.b64encode(b"\xff\xd8\xff\xe0" + b"\x00" * 16).decode()
    webp_b64 = base64.b64encode(b"RIFF\x10\x00\x00\x00WEBP" + b"\x00" * 8).decode()

    assert validate_image_payload(
        ExtractionRequest(source_type="image", image_base64=png_b64, image_mime="image/png")
    )[1] == "image/png"
    assert validate_image_payload(
        ExtractionRequest(source_type="image", image_base64=jpg_b64, image_mime="image/jpeg")
    )[1] == "image/jpeg"
    assert validate_image_payload(
        ExtractionRequest(source_type="image", image_base64=webp_b64, image_mime="image/webp")
    )[1] == "image/webp"


@pytest.mark.asyncio
async def test_ssrf_blocks_non_http_ports_and_ipv4_mapped_loopback() -> None:
    """M-03: Both fetch_url and admin probe reject non-80/443 ports & ::ffff:127.0.0.1."""
    for bad_url in (
        "https://example.com:5432/db",
        "http://example.com:22/ssh",
        "http://[::ffff:127.0.0.1]/admin",
        "http://[::ffff:169.254.169.254]/latest/meta-data/",
    ):
        with pytest.raises(FetchError):
            _validate_url(bad_url)
        with pytest.raises(FetchError):
            await _validate_probe_url(bad_url, skip_dns_for_mock=True)


@pytest.mark.asyncio
async def test_guest_ticket_jti_blocks_replay_on_confirm_guest() -> None:
    """M-04: Replaying a spent guest ticket jti must fail with 409 ticket_already_used."""
    tickets = GuestTickets(secret="test-guest-secret-32-bytes-minimum")
    token = tickets.encode(
        result={
            "position": {"value": "Backend Intern", "status": "ditemukan"},
            "company": {"value": "PT Uji", "status": "ditemukan"},
        },
        pipeline_version="0.3.0",
        text_hash="a" * 64,
        source_type="text",
    )

    class _StubAdmin:
        async def select_one(self, table: str, *, params: dict[str, str]) -> dict[str, Any] | None:
            return None

        async def rpc(self, fn: str, params: dict[str, Any]) -> Any:
            return str(uuid.UUID("11111111-1111-1111-1111-111111111111"))

    svc = ConfirmService(admin=_StubAdmin(), tickets=tickets)  # type: ignore[arg-type]
    req = GuestConfirmRequest(ticket=token)
    uid = uuid.UUID("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb")

    first = await svc.confirm_guest(uid, req)
    assert first.posting_id == uuid.UUID("11111111-1111-1111-1111-111111111111")

    with pytest.raises(ProblemError) as exc_info:
        await svc.confirm_guest(uid, req)
    assert exc_info.value.status == 409
    assert exc_info.value.code == "ticket_already_used"


def test_openapi_docs_disabled_by_default_in_production(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """M-06: /openapi.json, /docs, and /redoc return 404 when ENABLE_OPENAPI_DOCS is false."""
    from app.config import get_settings

    monkeypatch.setenv("ENABLE_OPENAPI_DOCS", "false")
    get_settings.cache_clear()
    try:
        app = create_app()
        client = TestClient(app)
        assert client.get("/openapi.json").status_code == 404
        assert client.get("/docs").status_code == 404
        assert client.get("/redoc").status_code == 404
    finally:
        get_settings.cache_clear()


def test_unsubscribe_secret_does_not_reuse_cron_secret_in_production() -> None:
    """L-01: In resend/production mode, missing EMAIL_UNSUBSCRIBE_SECRET never reuses cron key."""
    class _FakeState:
        settings = Settings(
            email_provider="resend",
            email_unsubscribe_secret="",
            cron_shared_secret="super-secret-cron-only",
        )

    class _FakeApp:
        state = _FakeState()

    class _FakeReq:
        app = _FakeApp()

    assert _secret(_FakeReq()) == ""  # type: ignore[arg-type]

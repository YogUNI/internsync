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


@pytest.mark.asyncio
async def test_manual_confirm_and_expired_community_skip_and_ai_gate_unknown_price() -> None:
    """B-02, B-04, B-08, B-12 regressions."""
    from datetime import date, timedelta

    from internsync_ai.llm import InMemoryUsageStore, LLMResult, UsageService

    from app.ai_gate import record_usage
    from app.confirm_service import build_community_feed_row
    from app.email_service import FakeSender
    from app.reminder_service import ReminderService
    from app.schemas.extraction import Correction, ManualConfirmRequest

    # B-04: UnknownModelPrice never crashes extraction usage accounting
    usage = UsageService(InMemoryUsageStore(), daily_budget_usd=2.0)
    cost = await record_usage(
        usage,
        [LLMResult(text="{}", model="custom-unknown-model-999", input_tokens=10, output_tokens=5)],
        kind="extract",
    )
    assert cost == 0.0

    # B-12: Already-expired posting must NOT be published to community feed
    yesterday = (date.today() - timedelta(days=2)).isoformat()
    expired_row = build_community_feed_row(
        result={
            "position": {"value": "Backend Intern", "status": "ditemukan"},
            "company": {"value": "PT Lama", "status": "ditemukan"},
            "deadline": {"value": yesterday, "status": "ditemukan"},
        },
        job_type="mandiri",
        text_hash="b" * 64,
        source_ref=None,
    )
    assert expired_row is None

    # B-02: Manual confirm saves posting without any guest JWT ticket
    class _ManualAdmin:
        async def select_one(self, table: str, *, params: dict[str, str]) -> dict[str, Any] | None:
            return None

        async def rpc(self, fn: str, params: dict[str, Any]) -> Any:
            return str(uuid.UUID("22222222-2222-2222-2222-222222222222"))

    svc = ConfirmService(admin=_ManualAdmin(), tickets=None)  # type: ignore[arg-type]
    uid = uuid.UUID("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb")

    with pytest.raises(ProblemError) as empty_exc:
        await svc.confirm_manual(uid, ManualConfirmRequest(corrections=[]))
    assert empty_exc.value.status == 422

    ok = await svc.confirm_manual(
        uid,
        ManualConfirmRequest(
            corrections=[
                Correction(field="position", new_value="Frontend Intern"),
                Correction(field="company", new_value="PT Manual Karya"),
            ]
        ),
    )
    assert ok.posting_id == uuid.UUID("22222222-2222-2222-2222-222222222222")

    # B-08: ReminderService.run() filters error=is.null to prevent infinite-retry starvation
    captured_params: list[dict[str, str]] = []

    class _RemAdmin:
        async def select(
            self, table: str, *, params: dict[str, str], limit: int | None = None
        ) -> list[dict[str, Any]]:
            captured_params.append(params)
            return []

    rem_svc = ReminderService(
        admin=_RemAdmin(),  # type: ignore[arg-type]
        sender=FakeSender(),
        unsubscribe_secret="unsub-secret",
        web_url="http://localhost:3000",
        api_public_url="http://localhost:8000",
    )
    await rem_svc.run(today=date.today())
    assert captured_params and captured_params[0].get("error") == "is.null"


async def test_step4_guest_source_ref_cache_status_opportunities_and_plan_fixes() -> None:
    """B-06, B-09, B-15, B-16, B-18 regression tests."""
    from app.config import Settings
    from app.extraction_service import REUSABLE_STATUSES
    from app.opportunities_service import OpportunitiesService
    from app.plan_service import PlanService

    # B-06: Guest ticket preserves source_ref for URL extractions
    tickets = GuestTickets(secret="test-secret-for-b06-32-chars-minimum")
    token = tickets.encode(
        {"position": {"value": "Backend Intern", "status": "ditemukan"}},
        "0.1.0",
        text_hash="c" * 64,
        source_type="url",
        source_ref="https://career.example.com/intern",
    )
    decoded = tickets.decode(token)
    assert decoded["source_ref"] == "https://career.example.com/intern"

    # B-15: Cache reuse only applies to needs_review, never locked confirmed rows
    assert REUSABLE_STATUSES == ("needs_review",)

    # B-18: OpportunitiesService pushes domain/work_mode/source_type filters to DB
    captured_feed_params: list[dict[str, str]] = []

    class _OppAdmin:
        async def select(
            self, table: str, *, params: dict[str, str], limit: int | None = None
        ) -> list[dict[str, Any]]:
            if table == "opportunity_feed":
                captured_feed_params.append(dict(params))
            return []

        async def select_one(
            self, table: str, *, params: dict[str, str]
        ) -> dict[str, Any] | None:
            return None

    opp_svc = OpportunitiesService(
        settings=Settings(),
        admin=_OppAdmin(),  # type: ignore[arg-type]
        cse_client=None,
    )
    await opp_svc.list_opportunities(
        user_id=None,
        domain="teknologi",
        work_mode="remote",
        source_type="curated",
    )
    assert captured_feed_params
    assert captured_feed_params[0]["domain"] == "eq.teknologi"
    assert captured_feed_params[0]["work_mode"] == "eq.remote"
    assert captured_feed_params[0]["source_type"] == "eq.curated"

    captured_feed_params.clear()
    await opp_svc.list_opportunities(user_id=None, source_type="google_cse")
    assert captured_feed_params == []

    # B-09 & B-16: regenerate respects cleared deadline=None and keeps existing guide tasks
    uid = uuid.UUID("11111111-2222-3333-4444-555555555555")
    pid = uuid.UUID("22222222-3333-4444-5555-666666666666")
    aid = uuid.UUID("33333333-4444-5555-6666-777777777777")
    gid = uuid.UUID("44444444-5555-6666-7777-888888888888")

    class _PlanAdmin:
        def __init__(self) -> None:
            self.delete_params: list[dict[str, str]] = []
            self.tasks: list[dict[str, Any]] = [
                {
                    "id": str(uuid.uuid4()),
                    "application_id": str(aid),
                    "user_id": str(uid),
                    "title": "Langkah panduan 1",
                    "description": None,
                    "due_date": None,
                    "status": "todo",
                    "source": "guide",
                    "template_key": "guide:0-langkah-panduan-1",
                    "sort_order": 0,
                }
            ]

        async def select_one(
            self, table: str, *, params: dict[str, str]
        ) -> dict[str, Any] | None:
            if table == "postings":
                return {
                    "id": str(pid),
                    "user_id": str(uid),
                    "job_type": "mandiri",
                    "deadline": "2027-06-01",
                    "requirements": {},
                }
            if table == "applications":
                return {
                    "id": str(aid),
                    "user_id": str(uid),
                    "posting_id": str(pid),
                    "status": "preparing",
                    "deadline": None,
                }
            if table == "extractions":
                return {
                    "id": str(gid),
                    "user_id": str(uid),
                    "doc_kind": "panduan",
                    "result": {
                        "title": "Panduan 2",
                        "steps": [
                            {
                                "title": "Langkah panduan 2",
                                "description": None,
                                "kind": "dokumen",
                                "lead_time_days": 5,
                                "documents": [],
                                "evidence": [{"quote": "Langkah panduan 2"}],
                            }
                        ],
                    },
                }
            return None

        async def select(
            self, table: str, *, params: dict[str, str], limit: int | None = None
        ) -> list[dict[str, Any]]:
            if table == "tasks":
                return list(self.tasks)
            return []

        async def delete(self, table: str, *, params: dict[str, str]) -> None:
            if table == "tasks":
                self.delete_params.append(dict(params))

        async def upsert(
            self, table: str, rows: list[dict[str, Any]], *, on_conflict: str
        ) -> list[dict[str, Any]]:
            for row in rows:
                if not any(t["template_key"] == row["template_key"] for t in self.tasks):
                    self.tasks.append({**row, "id": str(uuid.uuid4()), "status": "todo"})
            return rows

        async def update(
            self, table: str, *, params: dict[str, str], values: dict[str, Any]
        ) -> list[dict[str, Any]]:
            return []

    plan_admin = _PlanAdmin()
    plan_svc = PlanService(admin=plan_admin)  # type: ignore[arg-type]
    plan_out = await plan_svc.build(
        pid, uid, guide_extraction_id=gid, regenerate=True
    )
    assert plan_out["deadline"] is None
    assert plan_admin.delete_params
    assert plan_admin.delete_params[0]["source"] == "not.in.(user,guide)"
    guide_titles = {t["title"] for t in plan_out["tasks"] if t["source"] == "guide"}
    assert {"Langkah panduan 1", "Langkah panduan 2"} <= guide_titles

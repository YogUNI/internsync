"""Structured PII-free logging, request_id sanitization, and rate limit coverage (docs/10 6.6)."""

from __future__ import annotations

import uuid
from collections.abc import Iterator
from typing import Any

import pytest
import structlog
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from slowapi.errors import RateLimitExceeded

from app.deps import Principal, current_user
from app.errors import register_exception_handlers
from app.logging import scrub_pii
from app.main import create_app
from app.middleware import RequestIdMiddleware
from app.ratelimit import (
    CONFIRM_LIMIT,
    DELETE_ACCOUNT_LIMIT,
    ELIGIBILITY_LIMIT,
    EXPORT_LIMIT,
    PLAN_LIMIT,
    PRACTICE_FINISH_LIMIT,
    PRACTICE_SESSION_LIMIT,
    PRACTICE_TURN_LIMIT,
    UNSUBSCRIBE_LIMIT,
    USER_EXTRACTION_LIMIT,
    limiter,
    rate_limit_handler,
)
from app.routers import api_router


@pytest.fixture(autouse=True)
def _reset_limiter() -> Iterator[None]:
    limiter.reset()
    yield
    limiter.reset()


def test_scrub_pii_redacts_sensitive_keys_and_patterns() -> None:
    fake_jwt = ".".join(["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxMjMifQ", "testsig1234"])
    event: dict[str, Any] = {
        "event": "http_request",
        "request_id": "req-123",
        "method": "POST",
        "path": "/v1/extractions",
        "status_code": 200,
        "duration_ms": 12.5,
        "email": "budi@kampus.ac.id",
        "authorization": f"Bearer {fake_jwt}",
        "source_text": "Lowongan rahasia pelamar",
        "nested": {
            "user_email": "siti@ui.ac.id",
            "note": "Hubungi budi@kampus.ac.id atau 081234567890",
            "query": "/v1/email/unsubscribe?token=super-secret-token",
        },
        "jwt_leak": fake_jwt,
    }

    cleaned = scrub_pii(None, "info", event)

    assert cleaned["request_id"] == "req-123"
    assert cleaned["method"] == "POST"
    assert cleaned["path"] == "/v1/extractions"
    assert cleaned["status_code"] == 200
    assert cleaned["duration_ms"] == 12.5
    assert cleaned["email"] == "[REDACTED]"
    assert cleaned["authorization"] == "[REDACTED]"
    assert cleaned["source_text"] == "[REDACTED]"
    assert cleaned["nested"]["user_email"] == "[REDACTED]"
    assert "budi@kampus.ac.id" not in cleaned["nested"]["note"]
    assert "081234567890" not in cleaned["nested"]["note"]
    assert "super-secret-token" not in cleaned["nested"]["query"]
    assert "eyJhbGci" not in cleaned["jwt_leak"]


def test_request_logging_includes_request_id_and_omits_query_tokens() -> None:
    import logging

    app = create_app()
    assert logging.getLogger("uvicorn.access").disabled is True
    client = TestClient(app)

    with structlog.testing.capture_logs() as captured:
        response = client.get(
            "/v1/email/unsubscribe?token=rahasia-super-Rahasia123",
            headers={"x-request-id": "uji-6.6_ok"},
        )

    assert response.status_code == 400
    assert response.headers["x-request-id"] == "uji-6.6_ok"

    http_events = [e for e in captured if e.get("event") == "http_request"]
    assert len(http_events) == 1
    log = http_events[0]
    assert log["request_id"] == "uji-6.6_ok"
    assert log["method"] == "GET"
    assert log["path"] == "/v1/email/unsubscribe"
    assert log["status_code"] == 400
    assert isinstance(log["duration_ms"], float)
    assert "rahasia-super-Rahasia123" not in str(captured)


@pytest.mark.parametrize(
    "bad_id",
    [
        "bad\r\ninjected: true",
        "spaces not allowed",
        "a" * 65,
        "   ",
    ],
)
def test_unsafe_request_id_is_replaced_with_fresh_uuid(bad_id: str) -> None:
    app = create_app()
    client = TestClient(app)

    # httpx rejects CR/LF in header values, so test via ASGI scope or safe-rejected strings.
    if "\r" in bad_id or "\n" in bad_id:
        from app.middleware import sanitize_request_id

        generated = sanitize_request_id(bad_id)
        assert generated != bad_id
        assert len(generated) == 32
        return

    response = client.get("/healthz", headers={"x-request-id": bad_id})
    header_id = response.headers["x-request-id"]
    assert header_id != bad_id
    assert len(header_id) == 32


def test_unhandled_exception_logs_error_type_without_pii() -> None:
    app = FastAPI()
    app.add_middleware(RequestIdMiddleware)
    register_exception_handlers(app)

    @app.get("/boom")
    async def boom() -> None:
        raise RuntimeError("gagal untuk budi@kampus.ac.id")

    client = TestClient(app, raise_server_exceptions=False)
    with structlog.testing.capture_logs() as captured:
        response = client.get("/boom", headers={"x-request-id": "req-boom-1"})

    assert response.status_code == 500
    body = response.json()
    assert body["code"] == "internal_error"
    assert body["request_id"] == "req-boom-1"
    assert "budi@kampus.ac.id" not in response.text

    err_events = [e for e in captured if e.get("event") == "unhandled_exception"]
    assert len(err_events) == 1
    assert err_events[0]["request_id"] == "req-boom-1"
    assert err_events[0]["error_type"] == "RuntimeError"
    assert "budi@kampus.ac.id" not in str(captured)


def test_every_expensive_endpoint_has_a_rate_limit_configured() -> None:
    expected = {
        "app.routers.extractions.create_extraction": USER_EXTRACTION_LIMIT,
        "app.routers.extractions.get_extraction": "120/hour",
        "app.routers.extractions.confirm_guest_extraction": CONFIRM_LIMIT,
        "app.routers.extractions.confirm_extraction": CONFIRM_LIMIT,
        "app.routers.postings.run_eligibility": ELIGIBILITY_LIMIT,
        "app.routers.plan.build_plan": PLAN_LIMIT,
        "app.routers.me.export_me": EXPORT_LIMIT,
        "app.routers.me.delete_me": DELETE_ACCOUNT_LIMIT,
        "app.routers.reminders.unsubscribe_confirm_page": UNSUBSCRIBE_LIMIT,
        "app.routers.reminders.unsubscribe_execute": UNSUBSCRIBE_LIMIT,
        "app.routers.practice.create_practice_session": PRACTICE_SESSION_LIMIT,
        "app.routers.practice.create_practice_turn": PRACTICE_TURN_LIMIT,
        "app.routers.practice.finish_practice_session": PRACTICE_FINISH_LIMIT,
        "app.routers.opportunities.list_opportunities": "60/hour",
    }
    registered = limiter._route_limits
    for route_key in expected:
        assert route_key in registered, f"Missing @limiter.limit on {route_key}"
        assert len(registered[route_key]) >= 1


def test_unsubscribe_endpoint_enforces_rate_limit_with_problem_json() -> None:
    app = create_app()
    client = TestClient(app)

    for _ in range(30):
        res = client.get("/v1/email/unsubscribe?token=bad")
        assert res.status_code == 400

    blocked = client.get(
        "/v1/email/unsubscribe?token=bad",
        headers={"x-request-id": "req-limit-unsub"},
    )
    assert blocked.status_code == 429
    assert blocked.headers["content-type"].startswith("application/problem+json")
    body = blocked.json()
    assert body["code"] == "rate_limited"
    assert body["request_id"] == "req-limit-unsub"
    assert blocked.headers["x-request-id"] == "req-limit-unsub"


def test_confirm_endpoint_enforces_rate_limit_per_user() -> None:
    user_id = uuid.UUID("11111111-2222-3333-4444-555555555555")
    app = FastAPI()
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, rate_limit_handler)
    app.add_middleware(RequestIdMiddleware)
    register_exception_handlers(app)

    from app.confirm_service import ConfirmOutcome

    class _DummyConfirm:
        async def confirm_user(self, *args: Any, **kwargs: Any) -> ConfirmOutcome:
            del args, kwargs
            return ConfirmOutcome(
                posting_id=uuid.UUID("22222222-2222-2222-2222-222222222222")
            )

        async def confirm_guest(self, uid: uuid.UUID, payload: Any) -> ConfirmOutcome:
            del uid, payload
            return ConfirmOutcome(
                posting_id=uuid.UUID("22222222-2222-2222-2222-222222222222")
            )

    app.state.confirm_service = _DummyConfirm()
    principal = Principal(kind="user", user_id=user_id, email="uji@internsync.test")

    def _override_user(request: Request) -> Principal:
        request.state.principal = principal
        return principal

    app.dependency_overrides[current_user] = _override_user
    app.include_router(api_router)
    client = TestClient(app)

    body = {"ticket": "x" * 32, "corrections": [], "job_type": "mandiri"}
    for _ in range(30):
        res = client.post("/v1/extractions/confirm", json=body)
        assert res.status_code == 200

    blocked = client.post("/v1/extractions/confirm", json=body)
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "rate_limited"
    assert blocked.json()["request_id"]

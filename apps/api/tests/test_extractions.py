"""Extraction endpoint tests with a fake service — no DB, no provider (docs/10 3.8)."""

from __future__ import annotations

import uuid
from typing import Any

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from slowapi.errors import RateLimitExceeded

from app.deps import Principal, current_user, optional_current_user
from app.errors import register_exception_handlers
from app.extraction_service import ExtractionOutcome
from app.guest_ticket import GuestTickets
from app.providers import build_llm_client, build_usage_service
from app.ratelimit import rate_limit_handler
from app.routers import extractions

SECRET = "unit-test-secret-that-is-32-bytes-ok!!"
USER_ID = uuid.UUID("11111111-2222-3333-4444-555555555555")
RESULT: dict[str, Any] = {
    "position": {"value": "PR Intern", "status": "ditemukan", "confidence": 0.9, "evidence": []}
}


class FakeService:
    """Stands in for ExtractionService: records calls, returns canned outcomes."""

    def __init__(self, *, stored: dict[str, Any] | None = None) -> None:
        self.calls: list[dict[str, Any]] = []
        self._stored = stored

    async def create(self, request: Any, **kwargs: Any) -> ExtractionOutcome:
        # The real service raises 422 here; mirror that so the router is honest.
        from app.extraction_service import normalize_source_text

        if kwargs.get("source_text") is None and request.source_type != "image":
            normalize_source_text(request)
        self.calls.append({"request": request, **kwargs})
        return ExtractionOutcome(
            id=uuid.UUID(int=7),
            status="needs_review",
            pipeline_version="0.1.0",
            cost_usd=0.0012,
            latency_ms=42,
            result=RESULT,
            from_cache=False,
        )

    async def fetch(self, extraction_id: uuid.UUID, user_id: uuid.UUID) -> dict[str, Any] | None:
        return self._stored


def _user_principal() -> Principal:
    return Principal(kind="user", user_id=USER_ID, email="uji@internsync.test")


def _guest_principal() -> Principal:
    return Principal(kind="guest")


def _build_app(service: FakeService, principal: Principal) -> FastAPI:
    from slowapi.errors import RateLimitExceeded

    from app.ratelimit import rate_limit_handler

    app = FastAPI()
    register_exception_handlers(app)
    app.add_exception_handler(RateLimitExceeded, rate_limit_handler)
    app.state.extraction_service = service
    app.state.guest_tickets = GuestTickets(secret=SECRET)
    app.include_router(extractions.router, prefix="/v1")

    def _principal(request: Request) -> Principal:
        # Mirror the real dependency: the limiter key reads request.state.principal.
        request.state.principal = principal
        return principal
    app.dependency_overrides[current_user] = _principal
    app.dependency_overrides[optional_current_user] = _principal
    return app


@pytest.fixture
def app() -> tuple[FastAPI, FakeService]:
    service = FakeService()
    return _build_app(service, _user_principal()), service


def _guest_app() -> tuple[FastAPI, FakeService]:
    service = FakeService()
    return _build_app(service, _guest_principal()), service


def test_user_extraction_returns_id(app: tuple[FastAPI, FakeService]) -> None:
    fastapi_app, service = app
    with TestClient(fastapi_app) as client:
        response = client.post(
            "/v1/extractions",
            json={"source_type": "text", "text": "Posisi: PR Intern di PT Contoh."},
            headers={"Idempotency-Key": "abc"},
        )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["id"] == str(uuid.UUID(int=7))
    assert body["status"] == "needs_review"
    assert body["cost_usd"] == pytest.approx(0.0012)
    assert body["pipeline_version"] == "0.1.0"
    assert service.calls[0]["user_id"] == USER_ID


def test_guest_extraction_returns_ticket_and_no_db_write() -> None:
    fastapi_app, service = _guest_app()
    with TestClient(fastapi_app) as client:
        response = client.post(
            "/v1/extractions",
            json={"source_type": "text", "text": "Posisi: PR Intern di PT Contoh."},
            headers={"x-forwarded-for": "203.0.113.9"},
        )
    assert response.status_code == 200
    body = response.json()
    assert body["ticket"].count(".") == 2
    assert "id" not in body
    assert body["guest_remaining"] == 4
    assert response.headers["x-guest-remaining"] == "4"
    assert service.calls[0]["user_id"] is None
    assert service.calls[0]["text_hash"]


def test_guest_without_authorization_gets_a_ticket() -> None:
    """First guest call has no token yet; the API must still answer (docs/05 §2)."""
    from app.config import Settings, get_settings

    app = FastAPI()
    register_exception_handlers(app)
    app.add_exception_handler(RateLimitExceeded, rate_limit_handler)
    app.state.extraction_service = FakeService()
    app.state.guest_tickets = GuestTickets(secret=SECRET)
    app.include_router(extractions.router, prefix="/v1")
    app.dependency_overrides[get_settings] = lambda: Settings(
        guest_ticket_secret=SECRET, supabase_jwks_url="", supabase_jwt_secret=""
    )

    with TestClient(app) as client:
        response = client.post(
            "/v1/extractions",
            json={"source_type": "text", "text": "Posisi: PR Intern di PT Contoh."},
        )
    assert response.status_code == 200, response.text
    assert response.json()["ticket"].count(".") == 2


def test_malformed_bearer_is_401_not_guest() -> None:
    from app.config import Settings, get_settings

    app = FastAPI()
    register_exception_handlers(app)
    app.add_exception_handler(RateLimitExceeded, rate_limit_handler)
    app.state.extraction_service = FakeService()
    app.state.guest_tickets = GuestTickets(secret=SECRET)
    app.include_router(extractions.router, prefix="/v1")
    app.dependency_overrides[get_settings] = lambda: Settings(
        guest_ticket_secret=SECRET,
        supabase_jwks_url="",
        supabase_jwt_secret=SECRET,
    )

    with TestClient(app) as client:
        response = client.post(
            "/v1/extractions",
            json={"source_type": "text", "text": "Posisi: PR Intern."},
            headers={"Authorization": "Bearer not-a-real-token"},
        )
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"


def test_signed_in_user_is_rate_limited_after_30_calls() -> None:
    unique_user = uuid.UUID(int=424242)
    app = _build_app(
        FakeService(),
        Principal(kind="user", user_id=unique_user, email="limit@internsync.test"),
    )
    payload = {"source_type": "text", "text": "Posisi: PR Intern."}
    with TestClient(app) as client:
        for _ in range(30):
            assert client.post("/v1/extractions", json=payload).status_code == 200
        blocked = client.post("/v1/extractions", json=payload)
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "rate_limited"
    assert blocked.json()["request_id"]


def test_guest_is_rate_limited_after_five_calls() -> None:
    fastapi_app, _ = _guest_app()
    payload = {"source_type": "text", "text": "Posisi: PR Intern."}
    with TestClient(fastapi_app) as client:
        for _ in range(5):
            assert client.post("/v1/extractions", json=payload).status_code == 200
        blocked = client.post("/v1/extractions", json=payload)
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "rate_limited"


def test_empty_text_is_422(app: tuple[FastAPI, FakeService]) -> None:
    fastapi_app, _ = app
    with TestClient(fastapi_app) as client:
        response = client.post("/v1/extractions", json={"source_type": "text", "text": "   "})
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"


def test_text_over_30000_chars_is_422(app: tuple[FastAPI, FakeService]) -> None:
    fastapi_app, _ = app
    too_long = {"source_type": "text", "text": "a" * 30_001}
    with TestClient(fastapi_app) as client:
        response = client.post("/v1/extractions", json=too_long)
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"


def test_image_source_requires_valid_base64_and_mime(
    app: tuple[FastAPI, FakeService],
) -> None:
    fastapi_app, _ = app
    with TestClient(fastapi_app) as client:
        missing = client.post(
            "/v1/extractions",
            json={"source_type": "image", "image_path": "poster.png"},
        )
        assert missing.status_code == 422
        assert missing.json()["code"] == "validation_error"

        valid = client.post(
            "/v1/extractions",
            json={
                "source_type": "image",
                "image_base64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
                "image_mime": "image/png",
            },
        )
        assert valid.status_code == 200


def test_guest_cannot_extract_panduan() -> None:
    fastapi_app, _ = _guest_app()
    with TestClient(fastapi_app) as client:
        response = client.post(
            "/v1/extractions",
            json={
                "doc_kind": "panduan",
                "source_type": "text",
                "text": "Panduan KP: langkah 1 urus surat pengantar ke prodi.",
            },
        )
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"


def test_guest_cannot_read_history() -> None:
    fastapi_app, _ = _guest_app()
    with TestClient(fastapi_app) as client:
        response = client.get(f"/v1/extractions/{uuid.UUID(int=7)}")
    assert response.status_code == 403
    assert response.json()["code"] == "forbidden"


def test_missing_extraction_is_404(app: tuple[FastAPI, FakeService]) -> None:
    fastapi_app, _ = app
    with TestClient(fastapi_app) as client:
        response = client.get(f"/v1/extractions/{uuid.UUID(int=9)}")
    assert response.status_code == 404
    assert response.json()["code"] == "not_found"


def test_detail_exposes_stored_row() -> None:
    stored = {
        "id": uuid.UUID(int=3),
        "user_id": USER_ID,
        "doc_kind": "lowongan",
        "source_type": "text",
        "source_ref": None,
        "text_hash": "abc123",
        "status": "confirmed",
        "pipeline_version": "0.1.0",
        "result": RESULT,
        "cost_usd": 0.0,
        "latency_ms": 10,
        "error_code": None,
        "created_at": "2026-12-17T10:00:00+00:00",
    }
    app = _build_app(FakeService(stored=stored), _user_principal())

    with TestClient(app) as client:
        response = client.get(f"/v1/extractions/{uuid.UUID(int=3)}")
    assert response.status_code == 200
    body = response.json()
    assert body["extraction"]["status"] == "confirmed"
    assert body["eligibility_allowed"] is True


def test_openapi_matches_documented_codes(app: tuple[FastAPI, FakeService]) -> None:
    fastapi_app, _ = app
    spec = fastapi_app.openapi()
    responses = spec["paths"]["/v1/extractions"]["post"]["responses"]
    for status in ("200", "401", "422", "429", "502", "503"):
        assert status in responses, status

def test_providers_are_none_without_config() -> None:
    from app.config import Settings

    settings = Settings(
        supabase_url="",
        supabase_service_role_key="",
        llm_api_key="",
        llm_api_keys="",
        llm_model_extract="",
    )
    assert build_llm_client(settings) is None
    assert build_usage_service(settings) is None
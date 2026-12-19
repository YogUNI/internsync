"""Auth tests: JWT verification, guest tickets, problem+json codes (docs/05 §1)."""

from __future__ import annotations

import time
import uuid
from typing import Annotated, Any

import jwt
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.deps import Principal, current_user
from app.errors import ProblemError, register_exception_handlers
from app.middleware import RequestIdMiddleware

SECRET = "unit-test-secret-that-is-32b-ok!!"
USER_ID = uuid.UUID("11111111-2222-3333-4444-555555555555")


@pytest.fixture
def app() -> FastAPI:
    app = FastAPI()
    register_exception_handlers(app)
    app.add_middleware(RequestIdMiddleware)

    @app.get("/whoami")
    async def whoami(principal: Annotated[Principal, Depends(current_user)]) -> dict[str, str]:
        return {"kind": principal.kind, "user_id": str(principal.user_id or "")}

    return app


def _client(app: FastAPI, **settings_overrides: Any) -> TestClient:
    """Isolate tests from the developer's real `.env` (JWKS would win over HS256)."""
    base = {"supabase_jwks_url": "", "supabase_jwt_secret": "", "guest_ticket_secret": ""}
    app.dependency_overrides[get_settings] = lambda: Settings(**{**base, **settings_overrides})
    return TestClient(app)


def _user_token(secret: str, **overrides: Any) -> str:
    now = int(time.time())
    claims = {
        "aud": "authenticated",
        "sub": str(USER_ID),
        "email": "uji@internsync.test",
        "iat": now,
        "exp": now + 3600,
        **overrides,
    }
    return jwt.encode(claims, secret, algorithm="HS256")


def test_missing_token_is_401(app: FastAPI) -> None:
    with _client(app) as client:
        response = client.get("/whoami")
    assert response.status_code == 401
    assert response.headers["content-type"].startswith("application/problem+json")
    assert response.json()["code"] == "unauthorized"


def test_guest_ticket_is_accepted(app: FastAPI) -> None:
    from app.guest_ticket import GuestTickets

    token = GuestTickets(secret=SECRET).encode({"result": {}}, "0.1.0")
    with _client(app, guest_ticket_secret=SECRET) as client:
        response = client.get("/whoami", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert response.json()["kind"] == "guest"


def test_user_token_is_verified_with_secret(app: FastAPI) -> None:
    token = _user_token(SECRET)
    with _client(app, supabase_jwt_secret=SECRET) as client:
        response = client.get("/whoami", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert response.json() == {"kind": "user", "user_id": str(USER_ID)}


def test_token_signed_with_other_secret_is_rejected(app: FastAPI) -> None:
    token = _user_token("a-completely-different-secret-value!")
    with _client(app, supabase_jwt_secret=SECRET) as client:
        response = client.get("/whoami", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"


def test_expired_user_token_is_rejected(app: FastAPI) -> None:
    now = int(time.time())
    token = jwt.encode(
        {"aud": "authenticated", "sub": str(USER_ID), "iat": now - 7200, "exp": now - 60},
        SECRET,
        algorithm="HS256",
    )
    with _client(app, supabase_jwt_secret=SECRET) as client:
        response = client.get("/whoami", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_wrong_audience_is_rejected(app: FastAPI) -> None:
    token = _user_token(SECRET, aud="service_role")
    with _client(app, supabase_jwt_secret=SECRET) as client:
        response = client.get("/whoami", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_unconfigured_auth_fails_closed(app: FastAPI) -> None:
    """With no JWKS and no secret we must refuse, not guess."""
    token = _user_token(SECRET)
    with _client(app, guest_ticket_secret=SECRET) as client:
        response = client.get("/whoami", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 503
    assert response.json()["code"] == "internal_error"


def test_problem_error_shape(app: FastAPI) -> None:
    @app.get("/boom")
    async def boom() -> None:
        raise ProblemError(429, "rate_limited", "Too many requests", "Coba lagi.")

    with _client(app) as client:
        response = client.get("/boom", headers={"x-request-id": "trace-me"})
    body = response.json()
    assert response.status_code == 429
    assert body["code"] == "rate_limited"
    assert body["detail"] == "Coba lagi."
    assert body["request_id"] == "trace-me"
    assert body["type"] == "about:blank"
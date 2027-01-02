"""Tests for IP spoofing protection, JWKS caching, sub validation, and GuestTickets bounds."""

from __future__ import annotations

import json
import time
import uuid
from typing import Any

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from app import deps
from app.config import Settings
from app.errors import ProblemError, register_exception_handlers
from app.guest_ticket import MAX_PAYLOAD_BYTES, GuestTickets


def _rsa_keypair(kid: str) -> tuple[Any, dict[str, Any]]:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk_dict = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(private_key.public_key()))
    jwk_dict["kid"] = kid
    jwk_dict["use"] = "sig"
    jwk_dict["alg"] = "RS256"
    return private_key, jwk_dict


def test_client_ip_ignores_spoofed_x_forwarded_for() -> None:
    app = FastAPI()
    app.state.settings = Settings()

    @app.get("/ip")
    async def read_ip(request: Request) -> dict[str, str]:
        return {"ip": deps.client_ip(request)}

    client = TestClient(app)
    res = client.get("/ip", headers={"X-Forwarded-For": "203.0.113.99, 10.0.0.1"})
    assert res.status_code == 200
    assert res.json()["ip"] == "testclient"


def test_client_ip_reads_explicit_trusted_proxy_header_only_when_configured() -> None:
    app = FastAPI()
    app.state.settings = Settings(trusted_proxy_header="Fly-Client-IP")

    @app.get("/ip")
    async def read_ip(request: Request) -> dict[str, str]:
        return {"ip": deps.client_ip(request)}

    client = TestClient(app)
    res = client.get(
        "/ip",
        headers={"Fly-Client-IP": "198.51.100.7", "X-Forwarded-For": "203.0.113.99"},
    )
    assert res.json()["ip"] == "198.51.100.7"


@pytest.mark.asyncio
async def test_jwks_is_cached_and_refreshes_on_unknown_kid(monkeypatch: pytest.MonkeyPatch) -> None:
    deps.clear_jwks_cache()
    key1, jwk1 = _rsa_keypair("kid-1")
    key2, jwk2 = _rsa_keypair("kid-2")
    fetches = 0
    active_keys = [jwk1]

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal fetches
        fetches += 1
        return httpx.Response(200, json={"keys": list(active_keys)})

    transport = httpx.MockTransport(handler)
    original_client = httpx.AsyncClient

    def fake_async_client(*args: Any, **kwargs: Any) -> httpx.AsyncClient:
        kwargs["transport"] = transport
        return original_client(*args, **kwargs)

    monkeypatch.setattr(deps.httpx, "AsyncClient", fake_async_client)
    settings = Settings(
        supabase_url="https://example.supabase.co",
        supabase_jwks_url="https://example.supabase.co/auth/v1/.well-known/jwks.json",
    )

    sub = str(uuid.uuid4())
    iss = "https://example.supabase.co/auth/v1"
    tok1 = jwt.encode(
        {"sub": sub, "aud": "authenticated", "iss": iss, "exp": int(time.time()) + 60},
        key1,
        algorithm="RS256",
        headers={"kid": "kid-1"},
    )
    claims_a = await deps.decode_supabase_token(tok1, settings)
    claims_b = await deps.decode_supabase_token(tok1, settings)
    assert claims_a["sub"] == sub
    assert claims_b["sub"] == sub
    assert fetches == 1  # cached!

    # Rotate key -> unknown kid triggers a single forced refresh.
    active_keys = [jwk1, jwk2]
    tok2 = jwt.encode(
        {"sub": sub, "aud": "authenticated", "iss": iss, "exp": int(time.time()) + 60},
        key2,
        algorithm="RS256",
        headers={"kid": "kid-2"},
    )
    claims_c = await deps.decode_supabase_token(tok2, settings)
    assert claims_c["sub"] == sub
    assert fetches == 2

    # L-02: Token missing `iss` or `exp` must be rejected cleanly with 401
    bad_iss = jwt.encode(
        {"sub": sub, "aud": "authenticated", "exp": int(time.time()) + 60},
        key2,
        algorithm="RS256",
        headers={"kid": "kid-2"},
    )
    with pytest.raises(ProblemError) as exc_info:
        await deps.decode_supabase_token(bad_iss, settings)
    assert exc_info.value.status == 401


def test_non_uuid_subject_returns_401_not_500() -> None:
    secret = "test-jwt-secret-32-bytes-minimum!!"
    token = jwt.encode(
        {"sub": "not-a-uuid", "aud": "authenticated", "exp": int(time.time()) + 60},
        secret,
        algorithm="HS256",
    )
    app = FastAPI()
    register_exception_handlers(app)
    app.dependency_overrides[deps.get_settings] = lambda: Settings(supabase_jwt_secret=secret)

    @app.get("/me")
    async def me(principal: deps.CurrentUser) -> dict[str, str]:
        return {"user_id": str(principal.user_id)}

    client = TestClient(app)
    res = client.get("/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401
    assert res.json()["code"] == "unauthorized"


def test_guest_tickets_enforces_max_payload_bytes_and_caps_ip_memory() -> None:
    tickets = GuestTickets(secret="guest-secret-32-bytes-for-testing!", max_tracked_ips=3)

    # Oversized decode is rejected with 413 payload_too_large.
    oversized = "a" * (MAX_PAYLOAD_BYTES + 10)
    with pytest.raises(ProblemError) as exc_info:
        tickets.decode(oversized)
    assert exc_info.value.status == 413
    assert exc_info.value.code == "payload_too_large"

    # Oversized encode is rejected with 413 payload_too_large.
    huge_result = {"blob": "x" * (MAX_PAYLOAD_BYTES + 100)}
    with pytest.raises(ProblemError) as exc_enc:
        tickets.encode(huge_result, "0.1.0")
    assert exc_enc.value.status == 413

    # Memory cap evicts oldest IPs instead of growing unbounded.
    for idx in range(10):
        assert tickets.take_slot(f"192.0.2.{idx}") is True
    assert len(tickets._hits) <= 3


@pytest.mark.asyncio
async def test_extraction_service_does_not_leak_internal_errors_as_502(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from internsync_ai import pipeline as ai_pipeline

    from app.extraction_service import ExtractionService
    from app.schemas.extraction import ExtractionRequest

    def boom(*args: Any, **kwargs: Any) -> Any:
        raise RuntimeError("secret-internal-path-/etc/passwd")

    monkeypatch.setattr(ai_pipeline, "run", boom)
    service = ExtractionService(settings=Settings(), cache=False)
    req = ExtractionRequest(
        source_type="text",
        text="Lowongan Magang Data Analyst minimal semester 5 di Jakarta.",
    )
    with pytest.raises(RuntimeError, match="secret-internal-path"):
        await service.create(req, user_id=None)


@pytest.mark.asyncio
async def test_extraction_service_resolves_url_via_fetch_url_and_maps_errors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from internsync_ai.preprocess.fetch_url import FetchError

    import app.extraction_service as ext_mod
    from app.schemas.extraction import ExtractionRequest

    monkeypatch.setattr(
        ext_mod,
        "fetch_url",
        lambda url: "Posisi: Product Intern\nPerusahaan: PT Contoh Jaya\nMinimal semester 5.",
    )
    service = ext_mod.ExtractionService(settings=Settings(), cache=False)
    req = ExtractionRequest(source_type="url", url="https://example.com/lowongan")
    outcome = await service.create(req, user_id=None)
    assert outcome.result["position"]["value"] == "Product Intern"
    assert outcome.result["min_semester"]["value"] == 5

    def fail_fetch(url: str) -> str:
        raise FetchError("login_page", "halaman login")

    monkeypatch.setattr(ext_mod, "fetch_url", fail_fetch)
    with pytest.raises(ProblemError) as exc_info:
        await service.create(req, user_id=None)
    assert exc_info.value.status == 422
    assert exc_info.value.code == "link_unreadable"


"""Security headers and CORS restriction tests (docs/08 §3, docs/10 6.5)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app


def _make_client(monkeypatch: pytest.MonkeyPatch, allowed_origins: str) -> TestClient:
    monkeypatch.setenv("ALLOWED_ORIGINS", allowed_origins)
    get_settings.cache_clear()
    try:
        return TestClient(create_app())
    finally:
        get_settings.cache_clear()


def test_allowed_origins_list_strips_whitespace_and_trailing_slashes() -> None:
    settings = Settings(allowed_origins=" https://app.internsync.id/ , http://localhost:3000/ ")
    assert settings.allowed_origins_list == [
        "https://app.internsync.id",
        "http://localhost:3000",
    ]


def test_allowed_origins_list_rejects_wildcard() -> None:
    settings = Settings(allowed_origins="*")
    with pytest.raises(ValueError, match="wildcard"):
        _ = settings.allowed_origins_list


def test_cors_allows_configured_origin_and_exposes_headers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client = _make_client(monkeypatch, "https://app.internsync.id/")
    response = client.get("/healthz", headers={"Origin": "https://app.internsync.id"})

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "https://app.internsync.id"
    exposed_raw = response.headers.get("access-control-expose-headers", "")
    exposed = {h.strip().lower() for h in exposed_raw.split(",")}
    assert {"x-request-id", "x-guest-remaining", "content-disposition"}.issubset(exposed)


def test_cors_blocks_unlisted_origin_on_simple_and_preflight_requests(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client = _make_client(monkeypatch, "http://localhost:3000")

    simple = client.get("/healthz", headers={"Origin": "https://evil.example"})
    assert simple.status_code == 200
    assert "access-control-allow-origin" not in simple.headers

    preflight = client.options(
        "/healthz",
        headers={
            "Origin": "https://evil.example",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight.status_code == 400
    assert "access-control-allow-origin" not in preflight.headers


def test_security_headers_present_on_json_and_error_responses(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client = _make_client(monkeypatch, "http://localhost:3000")

    ok = client.get("/healthz")
    assert ok.headers["x-content-type-options"] == "nosniff"
    assert ok.headers["referrer-policy"] == "no-referrer"
    assert ok.headers["x-frame-options"] == "DENY"

    not_found = client.get("/missing-route")
    assert not_found.status_code == 404
    assert not_found.headers["x-content-type-options"] == "nosniff"
    assert not_found.headers["referrer-policy"] == "no-referrer"
    assert not_found.headers["x-frame-options"] == "DENY"


def test_security_headers_present_on_html_unsubscribe_response(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client = _make_client(monkeypatch, "http://localhost:3000")

    response = client.get("/v1/email/unsubscribe?token=invalid")
    assert response.status_code == 400
    assert response.headers["content-type"].startswith("text/html")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["referrer-policy"] == "no-referrer"
    assert response.headers["x-frame-options"] == "DENY"

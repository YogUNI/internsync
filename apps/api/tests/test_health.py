from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_healthz() -> None:
    response = client.get("/healthz")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_readyz_is_degraded_without_lifespan() -> None:
    """Lifespan never ran here, so nothing is wired yet — returns 503 degraded."""
    response = client.get("/readyz")
    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "degraded"
    assert "checks" in body


def test_not_found_returns_problem_json() -> None:
    response = client.get("/does-not-exist")
    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/problem+json")
    body = response.json()
    assert body["code"] == "not_found"
    assert body["status"] == 404
    assert body["type"] == "about:blank"
    assert body["request_id"]
    assert response.headers["x-request-id"] == body["request_id"]


def test_request_id_is_echoed() -> None:
    response = client.get("/healthz", headers={"x-request-id": "test-request-id"})
    assert response.headers["x-request-id"] == "test-request-id"


def test_cors_allows_configured_origin() -> None:
    response = client.options(
        "/healthz",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_lifespan_wires_services() -> None:
    """Inside lifespan, /readyz is 503 without DB/auth config and 200 when all checks pass."""
    from app.config import Settings
    from app.main import create_app

    live_app = create_app()
    with TestClient(live_app) as live:
        assert live_app.state.extraction_service is not None
        assert live_app.state.limiter is not None

        # Simulate a fully configured production instance -> 200 ok.
        live_app.state.admin = object()
        live_app.state.settings = Settings(supabase_jwt_secret="test-secret")
        ok_res = live.get("/readyz")
        assert ok_res.status_code == 200
        assert ok_res.json()["status"] == "ok"

        # Without admin or auth -> 503 degraded.
        live_app.state.admin = None
        deg_res = live.get("/readyz")
        assert deg_res.status_code == 503
        assert deg_res.json()["status"] == "degraded"

    # Outside the lifespan requests still answer without crashing.
    assert client.get("/healthz").status_code == 200


def test_dockerfile_copies_ai_contract_directories() -> None:
    from pathlib import Path

    dockerfile = (Path(__file__).resolve().parents[1] / "Dockerfile").read_text(encoding="utf-8")
    for folder in ("COPY schema /app/schema", "COPY prompts /app/prompts", "COPY copy /app/copy"):
        assert folder in dockerfile

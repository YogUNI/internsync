from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_healthz() -> None:
    response = client.get("/healthz")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_readyz_is_degraded_without_lifespan() -> None:
    """Lifespan never ran here, so nothing is wired yet — and that is reported."""
    response = client.get("/readyz")
    assert response.status_code == 200
    assert response.json() == {"status": "degraded"}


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
    """Inside the lifespan the API is ready and the router state exists."""
    from app.main import create_app

    live_app = create_app()
    with TestClient(live_app) as live:
        assert live.get("/readyz").json() == {"status": "ok"}
        assert live_app.state.extraction_service is not None
        assert live_app.state.limiter is not None

    # Outside the lifespan requests still answer without crashing.
    assert client.get("/healthz").status_code == 200

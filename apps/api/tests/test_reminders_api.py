"""Cron endpoint and unsubscribe link through FastAPI (docs/10 5.6)."""

from __future__ import annotations

import json
import uuid
from datetime import date
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import Settings
from app.email_service import FakeSender, unsubscribe_token
from app.errors import register_exception_handlers
from app.ratelimit import limiter
from app.reminder_service import ReminderRunResult
from app.routers import internal_router
from app.routers.reminders import router as reminders_router

SECRET = "cron-secret-for-tests"


class StubReminderService:
    def __init__(self) -> None:
        self.calls: list[date | None] = []

    async def run(self, today: date | None = None) -> ReminderRunResult:
        self.calls.append(today)
        return ReminderRunResult(sent=1, failed=0, skipped=2)


class RecordingAdmin:
    def __init__(self) -> None:
        self.inserted: list[tuple[str, list[dict[str, Any]]]] = []
        self.rpc_calls: list[tuple[str, dict[str, Any]]] = []

    async def insert(self, table: str, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        self.inserted.append((table, rows))
        return rows

    async def rpc(self, fn: str, params: dict[str, Any]) -> Any:
        self.rpc_calls.append((fn, params))
        return {
            "expired_poster_paths": ["u1/a.png", "u1/b.jpg"],
            "llm_usage_deleted": 5,
            "audit_logs_deleted": 1,
        }

    async def delete_storage_objects(self, bucket: str, paths: list[str]) -> int:
        assert bucket == "posters"
        return len(paths)


def _app(**overrides: Any) -> FastAPI:
    overrides.setdefault("email_unsubscribe_secret", SECRET)
    settings = Settings(
        cron_shared_secret=SECRET,
        allowed_origins="http://localhost:3000",
        **overrides,
    )
    app = FastAPI()
    register_exception_handlers(app)
    app.state.limiter = limiter
    app.state.settings = settings
    app.state.reminder_service = StubReminderService()
    app.state.admin = RecordingAdmin()
    app.include_router(reminders_router, prefix="/v1")
    app.include_router(internal_router)
    return app


def test_cron_requires_secret_header() -> None:
    client = TestClient(_app())
    assert client.post("/internal/cron/reminders").status_code == 401
    wrong = client.post("/internal/cron/reminders", headers={"x-cron-secret": "salah"})
    assert wrong.status_code == 401
    assert wrong.headers["content-type"].startswith("application/problem+json")
    assert wrong.json()["code"] == "unauthorized"


def test_cron_runs_once_with_secret() -> None:
    app = _app()
    client = TestClient(app)
    response = client.post("/internal/cron/reminders", headers={"x-cron-secret": SECRET})
    assert response.status_code == 200
    assert response.json() == {"sent": 1, "failed": 0, "skipped": 2}
    assert len(app.state.reminder_service.calls) == 1


def test_cron_without_email_config_returns_503() -> None:
    app = _app()
    app.state.reminder_service = None
    client = TestClient(app)
    response = client.post("/internal/cron/reminders", headers={"x-cron-secret": SECRET})
    assert response.status_code == 503
    assert response.json()["title"] == "Email belum dikonfigurasi"


def test_unsubscribe_get_renders_confirmation_without_mutating_and_post_revokes() -> None:
    app = _app()
    client = TestClient(app)
    user_id = uuid.uuid4()
    tok = unsubscribe_token(user_id, SECRET)

    # GET renders safe confirmation form (antivirus prefetch cannot revoke consent).
    get_res = client.get("/v1/email/unsubscribe", params={"token": tok})
    assert get_res.status_code == 200
    assert "Matikan pengingat" in get_res.text
    assert app.state.admin.inserted == []

    # POST actually revokes consent.
    post_res = client.post("/v1/email/unsubscribe", data={"token": tok})
    assert post_res.status_code == 200
    assert "Pengingat dimatikan" in post_res.text
    table, rows = app.state.admin.inserted[0]
    assert table == "consents"
    assert rows == [
        {
            "user_id": str(user_id),
            "purpose": "reminders",
            "policy_version": "v1",
            "granted": False,
        }
    ]


def test_retention_cron_requires_secret_and_calls_purge_rpc() -> None:
    app = _app()
    client = TestClient(app)
    assert client.post("/internal/cron/retention").status_code == 401
    res = client.post("/internal/cron/retention", headers={"x-cron-secret": SECRET})
    assert res.status_code == 200
    assert res.json() == {"posters_deleted": 2, "llm_usage_deleted": 5, "audit_logs_deleted": 1}
    assert app.state.admin.rpc_calls == [("purge_expired_data", {})]


def test_unsubscribe_rejects_bad_token() -> None:
    app = _app()
    client = TestClient(app)
    response = client.get("/v1/email/unsubscribe", params={"token": "apa-saja"})
    assert response.status_code == 400
    assert "tidak sah" in response.text
    assert app.state.admin.inserted == []


def test_unsubscribe_uses_dedicated_secret_when_set() -> None:
    app = _app(email_unsubscribe_secret="khusus-unsubscribe")
    client = TestClient(app)
    user_id = uuid.uuid4()
    assert (
        client.get(
            "/v1/email/unsubscribe",
            params={"token": unsubscribe_token(user_id, "khusus-unsubscribe")},
        ).status_code
        == 200
    )
    assert (
        client.get(
            "/v1/email/unsubscribe", params={"token": unsubscribe_token(user_id, SECRET)}
        ).status_code
        == 400
    )


def test_unsubscribe_returns_503_when_admin_missing() -> None:
    app = _app()
    app.state.admin = None
    client = TestClient(app)
    user_id = uuid.uuid4()
    response = client.get(
        "/v1/email/unsubscribe", params={"token": unsubscribe_token(user_id, SECRET)}
    )
    assert response.status_code == 503
    assert "tidak tersedia" in response.text.lower()


def test_email_body_exposes_no_profile_fields() -> None:
    from app.email_service import reminder_email

    message = reminder_email(
        to="uji@internsync.test",
        kind="d7",
        title="Praktik PR",
        company=None,
        deadline="2026-12-27",
        posting_id="p1",
        unsubscribe_url="https://api.test/u",
    )
    payload = json.dumps({"subject": message.subject, "text": message.text})
    for forbidden in ("IPK", "semester", "Program studi"):
        assert forbidden.lower() not in payload.lower()
    assert FakeSender() is not None
"""DELETE /v1/me with an in-memory admin (docs/10 6.4)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.deps import Principal, current_user
from app.errors import register_exception_handlers
from app.routers import api_router

USER_ID = uuid.UUID("11111111-2222-3333-4444-555555555555")


class FakeAdmin:
    def __init__(self) -> None:
        self.deleted: list[uuid.UUID] = []

    async def delete_auth_user(self, user_id: uuid.UUID) -> None:
        self.deleted.append(user_id)


def _app(admin: Any, principal: Principal | None = None) -> FastAPI:
    app = FastAPI()
    register_exception_handlers(app)
    app.state.admin = admin
    app.dependency_overrides[current_user] = lambda: principal or Principal(
        kind="user", user_id=USER_ID, email="uji@internsync.test"
    )
    app.include_router(api_router)
    return app


def test_delete_needs_the_confirm_header() -> None:
    admin = FakeAdmin()
    client = TestClient(_app(admin))
    missing = client.delete("/v1/me")
    assert missing.status_code == 400
    assert missing.json()["code"] == "bad_request"
    assert missing.json()["title"] == "Konfirmasi diperlukan"

    not_true = client.delete("/v1/me", headers={"X-Confirm-Delete": "ya"})
    assert not_true.status_code == 400
    assert admin.deleted == []


def test_delete_with_confirmation_calls_gotrue() -> None:
    admin = FakeAdmin()
    response = TestClient(_app(admin)).delete(
        "/v1/me", headers={"X-Confirm-Delete": "true"}
    )
    assert response.status_code == 200
    assert response.json() == {"deleted": True}
    assert admin.deleted == [USER_ID]


def test_delete_accepts_header_case_insensitively() -> None:
    admin = FakeAdmin()
    response = TestClient(_app(admin)).delete(
        "/v1/me", headers={"x-confirm-delete": " TRUE "}
    )
    assert response.status_code == 200
    assert admin.deleted == [USER_ID]


def test_guest_cannot_delete() -> None:
    admin = FakeAdmin()
    response = TestClient(_app(admin, Principal(kind="guest"))).delete(
        "/v1/me", headers={"X-Confirm-Delete": "true"}
    )
    assert response.status_code == 401
    assert admin.deleted == []


def test_delete_without_admin_is_503() -> None:
    response = TestClient(_app(None)).delete(
        "/v1/me", headers={"X-Confirm-Delete": "true"}
    )
    assert response.status_code == 503
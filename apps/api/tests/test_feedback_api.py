"""Unit tests for POST /v1/feedback (docs/01 F8, docs/04 §2)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.deps import Principal, current_user
from app.errors import register_exception_handlers
from app.routers import api_router

USER_ID = uuid.UUID("11111111-2222-3333-4444-555555555555")
TARGET_ID = uuid.UUID("22222222-3333-4444-5555-666666666666")


class _FakeAdmin:
    def __init__(self) -> None:
        self.rows: list[dict[str, Any]] = []

    async def insert(self, table: str, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        assert table == "feedback"
        saved = [{**row, "id": str(uuid.uuid4())} for row in rows]
        self.rows.extend(saved)
        return saved


def _make_app(admin: Any, principal: Principal | None = None) -> FastAPI:
    app = FastAPI()
    register_exception_handlers(app)
    app.state.admin = admin
    app.dependency_overrides[current_user] = lambda: principal or Principal(
        kind="user", user_id=USER_ID, email="uji@internsync.test"
    )
    app.include_router(api_router)
    return app


def test_feedback_saves_row_for_authenticated_user() -> None:
    admin = _FakeAdmin()
    res = TestClient(_make_app(admin)).post(
        "/v1/feedback",
        json={
            "target_type": "extraction",
            "target_id": str(TARGET_ID),
            "helpful": True,
            "note": "  Hasilnya akurat!  ",
        },
    )
    assert res.status_code == 201
    assert res.json()["saved"] is True
    assert len(admin.rows) == 1
    assert admin.rows[0]["user_id"] == str(USER_ID)
    assert admin.rows[0]["target_type"] == "extraction"
    assert admin.rows[0]["note"] == "Hasilnya akurat!"


def test_feedback_rejects_guest_and_invalid_target_type() -> None:
    admin = _FakeAdmin()
    guest = TestClient(_make_app(admin, Principal(kind="guest"))).post(
        "/v1/feedback",
        json={
            "target_type": "eligibility",
            "target_id": str(TARGET_ID),
            "helpful": False,
        },
    )
    assert guest.status_code == 401

    bad = TestClient(_make_app(admin)).post(
        "/v1/feedback",
        json={
            "target_type": "invalid",
            "target_id": str(TARGET_ID),
            "helpful": True,
        },
    )
    assert bad.status_code == 422


def test_feedback_accepts_assistant_target_type() -> None:
    admin = _FakeAdmin()
    res = TestClient(_make_app(admin)).post(
        "/v1/feedback",
        json={
            "target_type": "assistant",
            "target_id": str(TARGET_ID),
            "helpful": True,
            "note": "intent:career_consult|doc:02_cv_dan_portofolio",
        },
    )
    assert res.status_code == 201
    assert res.json()["saved"] is True
    assert admin.rows[0]["target_type"] == "assistant"

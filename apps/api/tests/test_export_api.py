"""GET /v1/me/export with an in-memory admin (docs/10 6.3)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.deps import Principal, current_user
from app.errors import register_exception_handlers
from app.export_service import EXPORT_SCHEMA_VERSION, TABLES, ExportService
from app.routers import api_router

USER_ID = uuid.UUID("11111111-2222-3333-4444-555555555555")


class FakeAdmin:
    def __init__(self) -> None:
        self.calls: list[tuple[str, dict[str, str]]] = []

    async def select(
        self, table: str, *, params: dict[str, str], limit: int | None = None
    ) -> list[dict[str, Any]]:
        self.calls.append((table, dict(params)))
        if table == "profiles":
            return [{"program_name": "Ilmu Komunikasi", "semester": 6}]
        return [{"table": table, "user_id": params["user_id"]}]


def _app(admin: FakeAdmin | None, principal: Principal | None = None) -> FastAPI:
    app = FastAPI()
    register_exception_handlers(app)
    app.state.export_service = ExportService(admin=admin)  # type: ignore[arg-type]
    app.dependency_overrides[current_user] = lambda: principal or Principal(
        kind="user", user_id=USER_ID, email="uji@internsync.test"
    )
    app.include_router(api_router)
    return app


def test_export_includes_every_table_with_the_user_filter() -> None:
    admin = FakeAdmin()
    response = TestClient(_app(admin)).get("/v1/me/export")

    assert response.status_code == 200
    body = response.json()
    assert body["schema_version"] == EXPORT_SCHEMA_VERSION
    assert body["account"] == {"user_id": str(USER_ID), "email": "uji@internsync.test"}
    assert set(body["data"]) == {key for key, _, _ in TABLES}
    assert body["data"]["profile"] == {"program_name": "Ilmu Komunikasi", "semester": 6}
    assert isinstance(body["data"]["applications"], list)

    # Every query is scoped to the caller and asks only for the listed columns.
    assert len(admin.calls) == len(TABLES)
    for (table, params), (_, expected_table, columns) in zip(admin.calls, TABLES, strict=True):
        assert table == expected_table
        assert params["user_id"] == f"eq.{USER_ID}"
        assert params["select"] == columns


def test_export_sets_the_download_filename_header() -> None:
    response = TestClient(_app(FakeAdmin())).get("/v1/me/export")
    disposition = response.headers["content-disposition"]
    assert disposition.startswith('attachment; filename="internsync-export-')
    assert disposition.endswith('.json"')


def test_export_without_a_profile_sends_null() -> None:
    class EmptyAdmin(FakeAdmin):
        async def select(
            self, table: str, *, params: dict[str, str], limit: int | None = None
        ) -> list[dict[str, Any]]:
            return []

    body = TestClient(_app(EmptyAdmin())).get("/v1/me/export").json()
    assert body["data"]["profile"] is None
    assert body["data"]["tasks"] == []


def test_guest_cannot_export() -> None:
    response = TestClient(
        _app(FakeAdmin(), Principal(kind="guest"))
    ).get("/v1/me/export")
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"


def test_export_without_service_is_503() -> None:
    app = _app(FakeAdmin())
    app.state.export_service = None
    response = TestClient(app).get("/v1/me/export")
    assert response.status_code == 503


def test_export_without_admin_is_503() -> None:
    response = TestClient(_app(None)).get("/v1/me/export")
    assert response.status_code == 503


def test_export_paginates_tables_over_page_size() -> None:
    class PagedAdmin(FakeAdmin):
        async def select(
            self, table: str, *, params: dict[str, str], limit: int | None = None
        ) -> list[dict[str, Any]]:
            self.calls.append((table, dict(params)))
            if table == "profiles":
                return [{"program_name": "Informatika", "semester": 6}]
            if table == "tasks":
                offset = int(params.get("offset", "0"))
                if offset == 0:
                    return [{"id": f"t-{i}"} for i in range(1000)]
                return [{"id": "t-1000"}, {"id": "t-1001"}]
            return []

    admin = PagedAdmin()
    response = TestClient(_app(admin)).get("/v1/me/export")
    assert response.status_code == 200
    body = response.json()
    assert len(body["data"]["tasks"]) == 1002
    task_offsets = [params.get("offset") for tbl, params in admin.calls if tbl == "tasks"]
    assert task_offsets == ["0", "1000"]


def test_filename_is_stable_per_day() -> None:
    moment = datetime(2026, 12, 22, 8, 30, tzinfo=UTC)
    assert ExportService.filename(moment) == "internsync-export-2026-12-22.json"
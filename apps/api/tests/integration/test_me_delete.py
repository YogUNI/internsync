"""DELETE /v1/me removes the auth user and every owned row (docs/10 6.4)."""

from __future__ import annotations

import uuid
from typing import Any

import httpx
from fastapi import FastAPI

from app.config import get_settings
from app.db import SupabaseAdmin
from app.errors import register_exception_handlers
from app.export_service import TABLES
from app.routers import api_router

from .conftest import delete_user, ephemeral_user, needs_supabase, settings
from .test_extractions_flow import _auth
from .test_me_export import _seed

pytestmark = needs_supabase

OWNED_TABLES = [table for _, table, _ in TABLES]


def _app(admin: SupabaseAdmin) -> FastAPI:
    app = FastAPI()
    register_exception_handlers(app)
    app.state.admin = admin
    app.include_router(api_router)
    app.dependency_overrides[get_settings] = lambda: settings()
    return app


async def _rows_for(admin: SupabaseAdmin, table: str, user_id: uuid.UUID) -> list[dict[str, Any]]:
    return await admin.select(table, params={"user_id": f"eq.{user_id}", "select": "user_id"})


async def test_delete_account_leaves_no_rows(admin: SupabaseAdmin) -> None:
    owner = await ephemeral_user()
    other = await ephemeral_user()
    try:
        await _seed(admin, owner, title="Posting Akan Dihapus")
        await _seed(admin, other, title="Posting Tetangga")

        app = _app(admin)
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as client:
            refused = await client.delete("/v1/me", headers=_auth(owner))
            assert refused.status_code == 400

            response = await client.delete(
                "/v1/me",
                headers={**_auth(owner), "X-Confirm-Delete": "true"},
            )
            assert response.status_code == 200, response.text
            assert response.json() == {"deleted": True}

        # GoTrue row gone; the token can no longer be used either.
        assert await admin.auth_user(owner) is None
        for table in OWNED_TABLES:
            assert await _rows_for(admin, table, owner) == [], table

        # The other account keeps its data untouched.
        postings = await admin.select(
            "postings",
            params={"user_id": f"eq.{other}", "select": "title"},
        )
        assert [row["title"] for row in postings] == ["Posting Tetangga"]

        # Idempotent: the same token calling again is a no-op (GoTrue 404 is
        # treated as success) and still leaves nothing behind.
        async with httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as client:
            again = await client.delete(
                "/v1/me",
                headers={**_auth(owner), "X-Confirm-Delete": "true"},
            )
        assert again.status_code == 200
        assert await admin.auth_user(owner) is None
    finally:
        await delete_user(owner)
        await delete_user(other)
"""Shared fixtures for the live-Supabase integration tests (docs/10)."""

from __future__ import annotations

import os
import uuid
from collections.abc import AsyncIterator

import httpx
import pytest

from app.config import Settings
from app.db import SupabaseAdmin

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
JWT_SECRET = os.environ.get("SUPABASE_JWT_SECRET", "")
ANON_KEY = os.environ.get("SUPABASE_ANON_KEY", "")

needs_supabase = pytest.mark.skipif(
    not (SUPABASE_URL and SERVICE_KEY),
    reason="Supabase env (SUPABASE_URL/SERVICE_ROLE_KEY) not set",
)


def service_headers() -> dict[str, str]:
    return {"apikey": SERVICE_KEY, "Authorization": f"Bearer {SERVICE_KEY}"}


def settings() -> Settings:
    return Settings(
        supabase_url=SUPABASE_URL,
        supabase_service_role_key=SERVICE_KEY,
        supabase_jwt_secret=JWT_SECRET,
        supabase_jwks_url="",
        guest_ticket_secret="integration-secret-that-is-32-bytes!",
        llm_api_key="",
        llm_model_extract="",
    )


async def ephemeral_user() -> uuid.UUID:
    async with httpx.AsyncClient(
        base_url=SUPABASE_URL, headers=service_headers(), timeout=30
    ) as client:
        created = await client.post(
            "/auth/v1/admin/users",
            json={
                "email": f"integ-{uuid.uuid4().hex[:10]}@internsync.test",
                "email_confirm": True,
            },
        )
        created.raise_for_status()
        return uuid.UUID(created.json()["id"])


async def delete_user(user_id: uuid.UUID) -> None:
    async with httpx.AsyncClient(
        base_url=SUPABASE_URL, headers=service_headers(), timeout=30
    ) as client:
        await client.delete(f"/auth/v1/admin/users/{user_id}")


@pytest.fixture
def admin() -> SupabaseAdmin:
    return SupabaseAdmin(settings())


@pytest.fixture
async def user_id(admin: SupabaseAdmin) -> AsyncIterator[uuid.UUID]:
    """An ephemeral Supabase user, deleted afterwards."""
    new_id = await ephemeral_user()
    yield new_id
    await delete_user(new_id)
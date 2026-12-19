"""End-to-end extraction flow against the local Supabase stack (docs/10 3.8).

Skipped unless SUPABASE_URL / SERVICE_ROLE_KEY / JWT_SECRET are exported, so the
plain `pytest` run stays green without infrastructure. The AI tiers run through
`FakeLLMClient`; nothing reaches an external provider.
"""

from __future__ import annotations

import os
import time
import uuid
from collections.abc import AsyncIterator
from typing import Any

import jwt
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.db import SupabaseAdmin
from app.extraction_service import ExtractionService
from app.guest_ticket import GuestTickets
from app.main import create_app
from app.usage_store import SupabaseUsageStore

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
JWT_SECRET = os.environ.get("SUPABASE_JWT_SECRET", "")
ANON_KEY = os.environ.get("SUPABASE_ANON_KEY", "")

pytestmark = pytest.mark.skipif(
    not (SUPABASE_URL and SERVICE_KEY),
    reason="Supabase env (SUPABASE_URL/SERVICE_ROLE_KEY) not set",
)

POSTING_TEXT = (
    "Posisi: PR Intern\n"
    "Perusahaan: PT Contoh Komunikasi\n"
    "Lokasi: Jakarta Selatan\n"
    "Bidang: Public Relations\n"
    "Batas akhir: 20 November 2026\n"
    "Durasi: 3 bulan\n"
    "Mahasiswa minimal semester 5 dengan IPK minimal 3,00.\n"
    "Jurusan: Ilmu Komunikasi\n"
    "Dokumen: CV, portofolio, dan transkrip nilai.\n"
    "Menguasai copywriting dan media relations.\n"
    "Diutamakan pengalaman event management.\n"
)


def _settings() -> Settings:
    return Settings(
        supabase_url=SUPABASE_URL,
        supabase_service_role_key=SERVICE_KEY,
        supabase_jwt_secret=JWT_SECRET,
        supabase_jwks_url="",
        guest_ticket_secret="integration-secret-that-is-32-bytes!",
        llm_api_key="",
        llm_model_extract="",
    )


def _user_token(user_id: uuid.UUID) -> str:
    now = int(time.time())
    return jwt.encode(
        {
            "aud": "authenticated",
            "sub": str(user_id),
            "email": "integration@internsync.test",
            "iat": now,
            "exp": now + 3600,
        },
        JWT_SECRET,
        algorithm="HS256",
    )


@pytest.fixture
def admin() -> SupabaseAdmin:
    return SupabaseAdmin(_settings())


@pytest.fixture
async def user_id(admin: SupabaseAdmin) -> AsyncIterator[uuid.UUID]:
    """An ephemeral Supabase user, deleted afterwards."""
    import httpx

    email = f"integ-{uuid.uuid4().hex[:10]}@internsync.test"
    async with httpx.AsyncClient(
        base_url=SUPABASE_URL,
        headers={"apikey": SERVICE_KEY, "Authorization": f"Bearer {SERVICE_KEY}"},
        timeout=30,
    ) as client:
        created = await client.post(
            "/auth/v1/admin/users",
            json={"email": email, "email_confirm": True},
        )
        created.raise_for_status()
        new_id = uuid.UUID(created.json()["id"])
    yield new_id
    async with httpx.AsyncClient(
        base_url=SUPABASE_URL,
        headers={"apikey": SERVICE_KEY, "Authorization": f"Bearer {SERVICE_KEY}"},
        timeout=30,
    ) as client:
        await client.delete(f"/auth/v1/admin/users/{new_id}")


def _app(settings: Settings) -> tuple[Any, ExtractionService]:
    app = create_app()
    app.state.guest_tickets = GuestTickets(secret=settings.guest_ticket_secret)
    service = ExtractionService(
        settings=settings,
        admin=SupabaseAdmin(settings),
        client=None,  # Tier 1 only: deterministic, no provider call
        usage=None,
    )
    app.state.extraction_service = service
    app.dependency_overrides[get_settings] = lambda: settings
    return app, service


async def test_user_extraction_is_stored_and_readable(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    settings = _settings()
    app, _ = _app(settings)

    with TestClient(app) as client:
        created = client.post(
            "/v1/extractions",
            json={"source_type": "text", "text": POSTING_TEXT},
            headers={"Authorization": f"Bearer {_user_token(user_id)}"},
        )
    assert created.status_code == 200, created.text
    body = created.json()
    assert body["status"] == "needs_review"
    assert body["result"]["position"]["status"] == "ditemukan"
    extraction_id = body["id"]

    rows = await admin.select(
        "extractions", params={"id": f"eq.{extraction_id}", "user_id": f"eq.{user_id}"}
    )
    assert len(rows) == 1
    assert rows[0]["status"] == "needs_review"

    with TestClient(app) as client:
        fetched = client.get(
            f"/v1/extractions/{extraction_id}",
            headers={"Authorization": f"Bearer {_user_token(user_id)}"},
        )
    assert fetched.status_code == 200
    assert fetched.json()["extraction"]["id"] == extraction_id
    assert fetched.json()["eligibility_allowed"] is False  # not confirmed yet


async def test_second_identical_extraction_is_served_from_cache(
    user_id: uuid.UUID,
) -> None:
    settings = _settings()
    app, _ = _app(settings)
    headers = {"Authorization": f"Bearer {_user_token(user_id)}"}
    payload = {"source_type": "text", "text": POSTING_TEXT}

    with TestClient(app) as client:
        first = client.post("/v1/extractions", json=payload, headers=headers)
        second = client.post("/v1/extractions", json=payload, headers=headers)

    assert first.status_code == second.status_code == 200
    assert second.json()["id"] == first.json()["id"]
    assert second.json()["cost_usd"] == 0.0


async def test_another_user_cannot_read_the_extraction(user_id: uuid.UUID) -> None:
    settings = _settings()
    app, _ = _app(settings)

    with TestClient(app) as client:
        created = client.post(
            "/v1/extractions",
            json={"source_type": "text", "text": POSTING_TEXT},
            headers={"Authorization": f"Bearer {_user_token(user_id)}"},
        )
    extraction_id = created.json()["id"]

    import httpx

    other = uuid.uuid4()
    async with httpx.AsyncClient(
        base_url=SUPABASE_URL,
        headers={"apikey": SERVICE_KEY, "Authorization": f"Bearer {SERVICE_KEY}"},
        timeout=30,
    ) as client:
        made = await client.post(
            "/auth/v1/admin/users",
            json={"email": f"integ-{other.hex[:10]}@internsync.test", "email_confirm": True},
        )
        other_id = uuid.UUID(made.json()["id"])
    try:
        with TestClient(app) as client:
            response = client.get(
                f"/v1/extractions/{extraction_id}",
                headers={"Authorization": f"Bearer {_user_token(other_id)}"},
            )
        assert response.status_code == 404  # scoped lookup, never leaks existence
    finally:
        async with httpx.AsyncClient(
            base_url=SUPABASE_URL,
            headers={"apikey": SERVICE_KEY, "Authorization": f"Bearer {SERVICE_KEY}"},
            timeout=30,
        ) as client:
            await client.delete(f"/auth/v1/admin/users/{other_id}")


async def test_guest_extraction_writes_nothing(user_id: uuid.UUID) -> None:
    settings = _settings()
    app, _ = _app(settings)
    before = await SupabaseAdmin(settings).select(
        "extractions", params={"select": "id", "text_hash": "not.is.null"}, limit=1000
    )

    with TestClient(app) as client:
        response = client.post(
            "/v1/extractions",
            json={"source_type": "text", "text": POSTING_TEXT},
            headers={"Authorization": f"Bearer {_guest_ticket(settings)}"},
        )
    assert response.status_code == 200
    body = response.json()
    assert "id" not in body and "ticket" in body

    after = await SupabaseAdmin(settings).select(
        "extractions", params={"select": "id", "text_hash": "not.is.null"}, limit=1000
    )
    assert len(after) == len(before), "guest mode must not insert rows"


def _guest_ticket(settings: Settings) -> str:
    return GuestTickets(secret=settings.guest_ticket_secret).encode({}, "0.1.0")


async def test_usage_is_recorded_in_llm_usage(user_id: uuid.UUID) -> None:
    """The usage store writes one row per call and sums today's spend."""
    from internsync_ai.llm import UsageRecord

    store = SupabaseUsageStore(_settings())
    before = await store.spent_today_usd()
    await store.record(
        UsageRecord(model="test-model", input_tokens=1000, output_tokens=500, cost_usd=0.001)
    )
    after = await store.spent_today_usd()
    await store.close()
    assert after == pytest.approx(before + 0.001, abs=1e-6)


def test_router_is_registered_on_the_real_app() -> None:
    app = create_app()
    paths = set(app.openapi()["paths"])
    assert "/v1/extractions" in paths
    assert "/v1/extractions/{extraction_id}" in paths
    assert "/healthz" in paths

"""End-to-end extraction and confirmation flow against local Supabase (docs/10 3.8–3.9).

Skipped unless SUPABASE_URL / SERVICE_ROLE_KEY / JWT_SECRET are exported, so the
plain `pytest` run stays green without infrastructure. The AI tiers run through
Tier 1 only; nothing reaches an external provider.

Each test uses a single `TestClient` context: the services hold an httpx client
bound to the client's event loop.
"""

from __future__ import annotations

import os
import time
import uuid
from collections.abc import AsyncIterator

import httpx
import jwt
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from slowapi.errors import RateLimitExceeded

from app.config import Settings, get_settings
from app.confirm_service import ConfirmService
from app.db import SupabaseAdmin
from app.errors import register_exception_handlers
from app.extraction_service import ExtractionService
from app.guest_ticket import GuestTickets
from app.ratelimit import rate_limit_handler
from app.routers import api_router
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


def _auth(user_id: uuid.UUID) -> dict[str, str]:
    return {"Authorization": f"Bearer {_user_token(user_id)}"}


def _service_headers() -> dict[str, str]:
    return {"apikey": SERVICE_KEY, "Authorization": f"Bearer {SERVICE_KEY}"}


async def _ephemeral_user() -> uuid.UUID:
    async with httpx.AsyncClient(
        base_url=SUPABASE_URL, headers=_service_headers(), timeout=30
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


async def _delete_user(user_id: uuid.UUID) -> None:
    async with httpx.AsyncClient(
        base_url=SUPABASE_URL, headers=_service_headers(), timeout=30
    ) as client:
        await client.delete(f"/auth/v1/admin/users/{user_id}")


@pytest.fixture
def admin() -> SupabaseAdmin:
    return SupabaseAdmin(_settings())


@pytest.fixture
async def user_id(admin: SupabaseAdmin) -> AsyncIterator[uuid.UUID]:
    """An ephemeral Supabase user, deleted afterwards."""
    new_id = await _ephemeral_user()
    yield new_id
    await _delete_user(new_id)


def _app(settings: Settings) -> FastAPI:
    """A plain app (no lifespan) with real Supabase services injected."""
    app = FastAPI()
    register_exception_handlers(app)
    app.add_exception_handler(RateLimitExceeded, rate_limit_handler)
    tickets = GuestTickets(secret=settings.guest_ticket_secret)
    admin = SupabaseAdmin(settings)
    app.state.guest_tickets = tickets
    app.state.extraction_service = ExtractionService(
        settings=settings,
        admin=admin,
        client=None,  # Tier 1 only: deterministic, no provider call
        usage=None,
    )
    app.state.confirm_service = ConfirmService(admin=admin, tickets=tickets)
    app.include_router(api_router)
    app.dependency_overrides[get_settings] = lambda: settings
    return app


def _create(client: TestClient, user_id: uuid.UUID, text: str = POSTING_TEXT) -> str:
    created = client.post(
        "/v1/extractions",
        json={"source_type": "text", "text": text},
        headers=_auth(user_id),
    )
    assert created.status_code == 200, created.text
    extraction_id: str = created.json()["id"]
    return extraction_id


def _guest_ticket(settings: Settings) -> str:
    return GuestTickets(secret=settings.guest_ticket_secret).encode({}, "0.1.0")


# ------------------------------------------------------- 3.8: ekstraksi


async def test_user_extraction_is_stored_and_readable(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    app = _app(_settings())
    with TestClient(app) as client:
        extraction_id = _create(client, user_id)

        rows = await admin.select(
            "extractions",
            params={"id": f"eq.{extraction_id}", "user_id": f"eq.{user_id}"},
        )
        assert len(rows) == 1
        assert rows[0]["status"] == "needs_review"
        assert rows[0]["result"]["position"]["status"] == "ditemukan"

        fetched = client.get(f"/v1/extractions/{extraction_id}", headers=_auth(user_id))
        assert fetched.status_code == 200
        assert fetched.json()["extraction"]["id"] == extraction_id
        assert fetched.json()["eligibility_allowed"] is False  # not confirmed yet


async def test_second_identical_extraction_is_served_from_cache(
    user_id: uuid.UUID,
) -> None:
    app = _app(_settings())
    payload = {"source_type": "text", "text": POSTING_TEXT}
    with TestClient(app) as client:
        first = client.post("/v1/extractions", json=payload, headers=_auth(user_id))
        second = client.post("/v1/extractions", json=payload, headers=_auth(user_id))

    assert first.status_code == second.status_code == 200
    assert second.json()["id"] == first.json()["id"]
    assert second.json()["cost_usd"] == 0.0


async def test_another_user_cannot_read_the_extraction(user_id: uuid.UUID) -> None:
    app = _app(_settings())
    other_id = await _ephemeral_user()
    try:
        with TestClient(app) as client:
            extraction_id = _create(client, user_id)
            response = client.get(
                f"/v1/extractions/{extraction_id}", headers=_auth(other_id)
            )
        assert response.status_code == 404  # scoped lookup, never leaks existence
    finally:
        await _delete_user(other_id)


async def test_guest_extraction_writes_nothing(user_id: uuid.UUID) -> None:
    settings = _settings()
    app = _app(settings)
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
    from app.main import create_app

    app = create_app()
    paths = set(app.openapi()["paths"])
    assert "/v1/extractions" in paths
    assert "/v1/extractions/{extraction_id}" in paths
    assert "/v1/extractions/{extraction_id}/confirm" in paths
    assert "/v1/extractions/confirm" in paths
    assert "/healthz" in paths


# ------------------------------------------------------- 3.9: konfirmasi


async def test_confirm_user_creates_posting_and_corrections(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    app = _app(_settings())
    with TestClient(app) as client:
        extraction_id = _create(client, user_id)
        response = client.post(
            f"/v1/extractions/{extraction_id}/confirm",
            json={
                "corrections": [{"field": "deadline", "new_value": "2026-12-01"}],
                "job_type": "mandiri",
            },
            headers=_auth(user_id),
        )
        assert response.status_code == 200, response.text
        posting_id = response.json()["posting_id"]

        posting = await admin.select_one("postings", params={"id": f"eq.{posting_id}"})
        assert posting is not None
        assert posting["title"] == "PR Intern"
        assert posting["company"] == "PT Contoh Komunikasi"
        assert posting["job_type"] == "mandiri"
        assert posting["deadline"] == "2026-12-01"
        assert posting["requirements"]["deadline"]["value"] == "2026-12-01"
        assert posting["requirements"]["deadline"]["status"] == "ditemukan"
        assert posting["source_text"] is None

        extraction = await admin.select_one(
            "extractions", params={"id": f"eq.{extraction_id}"}
        )
        assert extraction is not None
        assert extraction["status"] == "confirmed"
        assert extraction["result"]["deadline"]["value"] == "2026-12-01"

        corrections = await admin.select(
            "extraction_corrections",
            params={"extraction_id": f"eq.{extraction_id}", "select": "*"},
        )
        assert len(corrections) == 1
        assert corrections[0]["field"] == "deadline"
        assert corrections[0]["old_value"] == "2026-11-20"
        assert corrections[0]["new_value"] == "2026-12-01"

        detail = client.get(f"/v1/extractions/{extraction_id}", headers=_auth(user_id))
        assert detail.json()["extraction"]["status"] == "confirmed"
        assert detail.json()["eligibility_allowed"] is True


async def test_confirm_twice_is_conflict(user_id: uuid.UUID) -> None:
    app = _app(_settings())
    with TestClient(app) as client:
        extraction_id = _create(client, user_id)
        url = f"/v1/extractions/{extraction_id}/confirm"
        first = client.post(url, json={"corrections": []}, headers=_auth(user_id))
        second = client.post(url, json={"corrections": []}, headers=_auth(user_id))
    assert first.status_code == 200
    assert second.status_code == 409
    assert second.json()["code"] == "conflict"


async def test_confirm_other_users_extraction_is_404(user_id: uuid.UUID) -> None:
    app = _app(_settings())
    other_id = await _ephemeral_user()
    try:
        with TestClient(app) as client:
            extraction_id = _create(client, user_id)
            response = client.post(
                f"/v1/extractions/{extraction_id}/confirm",
                json={"corrections": []},
                headers=_auth(other_id),
            )
        assert response.status_code == 404
        assert response.json()["code"] == "not_found"
    finally:
        await _delete_user(other_id)


async def test_source_text_is_stored_only_with_consent(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    app = _app(_settings())
    await admin.insert(
        "consents",
        [
            {
                "user_id": str(user_id),
                "purpose": "store_posting_text",
                "policy_version": "v1",
                "granted": True,
            }
        ],
    )

    with TestClient(app) as client:
        extraction_id = _create(client, user_id, POSTING_TEXT)
        granted = client.post(
            f"/v1/extractions/{extraction_id}/confirm",
            json={"corrections": [], "source_text": POSTING_TEXT},
            headers=_auth(user_id),
        )
        assert granted.status_code == 200, granted.text
        posting = await admin.select_one(
            "postings", params={"id": f"eq.{granted.json()['posting_id']}"}
        )
        assert posting is not None and posting["source_text"] == POSTING_TEXT

        # Latest consent wins: withdrawing it stops storing the raw text.
        await admin.insert(
            "consents",
            [
                {
                    "user_id": str(user_id),
                    "purpose": "store_posting_text",
                    "policy_version": "v1",
                    "granted": False,
                }
            ],
        )
        second_text = POSTING_TEXT + "\nInfo tambahan: kerja hybrid."
        second_id = _create(client, user_id, second_text)
        refused = client.post(
            f"/v1/extractions/{second_id}/confirm",
            json={"corrections": [], "source_text": second_text},
            headers=_auth(user_id),
        )
        assert refused.status_code == 200, refused.text
        second_posting = await admin.select_one(
            "postings", params={"id": f"eq.{refused.json()['posting_id']}"}
        )
        assert second_posting is not None and second_posting["source_text"] is None


async def test_source_text_must_match_extraction(user_id: uuid.UUID) -> None:
    app = _app(_settings())
    with TestClient(app) as client:
        extraction_id = _create(client, user_id)
        response = client.post(
            f"/v1/extractions/{extraction_id}/confirm",
            json={"corrections": [], "source_text": "teks yang berbeda"},
            headers=_auth(user_id),
        )
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"


async def test_guest_confirmation_creates_rows(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    settings = _settings()
    app = _app(settings)
    guest = GuestTickets(secret=settings.guest_ticket_secret)
    with TestClient(app) as client:
        extracted = client.post(
            "/v1/extractions",
            json={"source_type": "text", "text": POSTING_TEXT},
            headers={"Authorization": f"Bearer {guest.encode({}, '0.1.0')}"},
        )
        assert extracted.status_code == 200, extracted.text
        ticket = extracted.json()["ticket"]

        confirmed = client.post(
            "/v1/extractions/confirm",
            json={
                "ticket": ticket,
                "corrections": [{"field": "deadline", "new_value": "2026-12-05"}],
                "job_type": "mandiri",
            },
            headers=_auth(user_id),
        )
        assert confirmed.status_code == 200, confirmed.text
        posting_id = confirmed.json()["posting_id"]

        posting = await admin.select_one("postings", params={"id": f"eq.{posting_id}"})
        assert posting is not None
        assert posting["deadline"] == "2026-12-05"
        assert posting["requirements"]["deadline"]["value"] == "2026-12-05"
        extraction = await admin.select_one(
            "extractions", params={"id": f"eq.{posting['extraction_id']}"}
        )
        assert extraction is not None
        assert extraction["status"] == "confirmed"
        assert extraction["user_id"] == str(user_id)
        assert extraction["cost_usd"] == 0

        rows = await admin.select(
            "extraction_corrections",
            params={"extraction_id": f"eq.{posting['extraction_id']}", "select": "*"},
        )
        assert len(rows) == 1 and rows[0]["field"] == "deadline"


async def test_guest_confirmation_requires_a_signed_in_user() -> None:
    settings = _settings()
    app = _app(settings)
    guest = GuestTickets(secret=settings.guest_ticket_secret)
    with TestClient(app) as client:
        extracted = client.post(
            "/v1/extractions",
            json={"source_type": "text", "text": POSTING_TEXT},
            headers={"Authorization": f"Bearer {guest.encode({}, '0.1.0')}"},
        )
        ticket = extracted.json()["ticket"]
        response = client.post(
            "/v1/extractions/confirm",
            json={"ticket": ticket},
            headers={"Authorization": f"Bearer {guest.encode({}, '0.1.0')}"},
        )
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"


async def test_confirm_optin_community_share_inserts_into_opportunity_feed(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    unique_text = POSTING_TEXT + f"\nKode lowongan uji: {uuid.uuid4().hex[:8]}"
    app = _app(_settings())
    with TestClient(app) as client:
        extraction_id = _create(client, user_id, unique_text)
        response = client.post(
            f"/v1/extractions/{extraction_id}/confirm",
            json={"corrections": [], "job_type": "mandiri", "share_to_community": True},
            headers=_auth(user_id),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["shared_to_community"] is True

        ext = await admin.select_one("extractions", params={"id": f"eq.{extraction_id}"})
        assert ext is not None
        expected_slug = f"community-{str(ext['text_hash'])[:16]}"
        feed_row = await admin.select_one(
            "opportunity_feed", params={"slug": f"eq.{expected_slug}"}
        )
        assert feed_row is not None
        assert feed_row["source_type"] == "community_optin"
        assert feed_row["title"] == "PR Intern"
        assert feed_row["company"] == "PT Contoh Komunikasi"
        await admin.delete("opportunity_feed", params={"slug": f"eq.{expected_slug}"})
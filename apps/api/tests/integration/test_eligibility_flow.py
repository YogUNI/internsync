"""Eligibility flow against local Supabase (docs/10 4.5).

Skipped unless SUPABASE_URL / SERVICE_ROLE_KEY are exported. Fixtures live in
`conftest.py`; request helpers come from the extraction flow tests.
"""

from __future__ import annotations

import uuid
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from slowapi.errors import RateLimitExceeded

from app.config import get_settings
from app.confirm_service import ConfirmService
from app.db import SupabaseAdmin
from app.eligibility_service import EligibilityService
from app.errors import register_exception_handlers
from app.extraction_service import ExtractionService
from app.guest_ticket import GuestTickets
from app.ratelimit import rate_limit_handler
from app.routers import api_router

from .conftest import delete_user, ephemeral_user, needs_supabase, settings
from .test_extractions_flow import POSTING_TEXT, _auth

pytestmark = needs_supabase


def _app(settings: Any) -> FastAPI:
    app = FastAPI()
    register_exception_handlers(app)
    app.add_exception_handler(RateLimitExceeded, rate_limit_handler)
    admin = SupabaseAdmin(settings)
    tickets = GuestTickets(secret=settings.guest_ticket_secret)
    app.state.guest_tickets = tickets
    app.state.extraction_service = ExtractionService(
        settings=settings, admin=admin, client=None, usage=None
    )
    app.state.confirm_service = ConfirmService(admin=admin, tickets=tickets)
    app.state.eligibility_service = EligibilityService(admin=admin)
    app.include_router(api_router)
    app.dependency_overrides[get_settings] = lambda: settings
    return app


def _create_posting(client: TestClient, user_id: uuid.UUID) -> str:
    created = client.post(
        "/v1/extractions",
        json={"source_type": "text", "text": POSTING_TEXT},
        headers=_auth(user_id),
    )
    assert created.status_code == 200, created.text
    confirmed = client.post(
        f"/v1/extractions/{created.json()['id']}/confirm",
        json={"corrections": [], "job_type": "mandiri"},
        headers=_auth(user_id),
    )
    assert confirmed.status_code == 200, confirmed.text
    posting_id: str = confirmed.json()["posting_id"]
    return posting_id


async def _insert_profile(
    admin: SupabaseAdmin, user_id: uuid.UUID, **overrides: Any
) -> None:
    row: dict[str, Any] = {
        "user_id": str(user_id),
        "program_name": "Ilmu Komunikasi",
        "semester": 6,
        "gpa": 3.5,
        "skills": ["copywriting", "media relations", "event management"],
        "interests": ["Public Relations"],
        "documents_owned": ["cv", "portofolio", "transkrip"],
    }
    row.update(overrides)
    await admin.insert("profiles", [row])


async def test_eligibility_is_layak_and_recorded(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    app = _app(settings())
    await _insert_profile(admin, user_id)
    with TestClient(app) as client:
        posting_id = _create_posting(client, user_id)
        response = client.post(
            f"/v1/postings/{posting_id}/eligibility", headers=_auth(user_id)
        )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["overall"] == "layak"
    assert body["engine_version"] == "e1"
    assert body["skill_score"] == pytest.approx(1.0)
    assert body["posting_id"] == posting_id

    criteria = {item["criterion"]: item for item in body["criteria"]}
    assert criteria["min_semester"]["status"] == "pass"
    assert criteria["min_semester"]["profile_value"] == "6"
    assert criteria["min_semester"]["requirement"] == "minimal semester 5"
    assert criteria["accepted_majors"]["status"] == "pass"
    assert criteria["min_gpa"]["status"] == "pass"
    assert criteria["document:cv"]["status"] == "pass"
    assert criteria["document:portofolio"]["status"] == "pass"
    assert criteria["document:transkrip"]["status"] == "pass"
    assert all(item["action_code"] is None for item in body["criteria"])

    breakdown = {item["skill"]: item for item in body["skill_breakdown"]}
    assert breakdown["copywriting"]["match"] == 1.0
    assert breakdown["Public Relations"]["via"] == "interest"

    rows = await admin.select(
        "eligibility_runs",
        params={"id": f"eq.{body['run_id']}", "select": "*"},
    )
    assert len(rows) == 1
    run = rows[0]
    assert run["posting_id"] == posting_id
    assert run["engine_version"] == "e1"
    assert run["profile_snapshot"]["semester"] == 6
    assert run["profile_snapshot"]["documents_owned"] == ["cv", "portofolio", "transkrip"]
    assert "display_name" not in run["profile_snapshot"]
    assert run["result"]["overall"] == "layak"


async def test_runs_are_appended_not_overwritten(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    app = _app(settings())
    await _insert_profile(admin, user_id)
    with TestClient(app) as client:
        posting_id = _create_posting(client, user_id)
        first = client.post(
            f"/v1/postings/{posting_id}/eligibility", headers=_auth(user_id)
        )
        second = client.post(
            f"/v1/postings/{posting_id}/eligibility", headers=_auth(user_id)
        )
    assert first.status_code == second.status_code == 200
    assert first.json()["run_id"] != second.json()["run_id"]
    assert first.json()["overall"] == second.json()["overall"]
    rows = await admin.select(
        "eligibility_runs",
        params={"posting_id": f"eq.{posting_id}", "select": "id"},
    )
    assert len(rows) == 2


async def test_missing_profile_needs_verification(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    app = _app(settings())
    with TestClient(app) as client:
        posting_id = _create_posting(client, user_id)
        response = client.post(
            f"/v1/postings/{posting_id}/eligibility", headers=_auth(user_id)
        )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["overall"] == "perlu_verifikasi"
    assert body["skill_score"] == 0.0
    codes = {item["reason_code"] for item in body["criteria"]}
    assert "profile_missing" in codes
    assert any(item["action_code"] == "complete_profile" for item in body["criteria"])


async def test_other_users_posting_is_404(user_id: uuid.UUID) -> None:
    app = _app(settings())
    other_id = await ephemeral_user()
    try:
        with TestClient(app) as client:
            posting_id = _create_posting(client, user_id)
            response = client.post(
                f"/v1/postings/{posting_id}/eligibility", headers=_auth(other_id)
            )
        assert response.status_code == 404
        assert response.json()["code"] == "not_found"
    finally:
        await delete_user(other_id)


async def test_guest_cannot_run_eligibility(user_id: uuid.UUID) -> None:
    app = _app(settings())
    guest = GuestTickets(secret=settings().guest_ticket_secret)
    with TestClient(app) as client:
        posting_id = _create_posting(client, user_id)
        response = client.post(
            f"/v1/postings/{posting_id}/eligibility",
            headers={"Authorization": f"Bearer {guest.encode({}, '0.1.0')}"},
        )
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"
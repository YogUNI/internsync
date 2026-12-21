"""Plan flow against local Supabase (docs/10 5.3)."""

from __future__ import annotations

import uuid
from typing import Any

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
from app.plan_service import PlanService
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
    app.state.plan_service = PlanService(admin=admin)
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
    return str(confirmed.json()["posting_id"])


async def _profile(admin: SupabaseAdmin, user_id: uuid.UUID, **overrides: Any) -> None:
    row: dict[str, Any] = {
        "user_id": str(user_id),
        "program_name": "Ilmu Komunikasi",
        "semester": 6,
        "gpa": 3.5,
        "skills": ["copywriting"],
        "interests": [],
        "documents_owned": ["cv"],
    }
    row.update(overrides)
    await admin.insert("profiles", [row])


async def test_plan_is_created_and_regenerated(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    app = _app(settings())
    await _profile(admin, user_id)
    with TestClient(app) as client:
        posting_id = _create_posting(client, user_id)
        first = client.post(f"/v1/postings/{posting_id}/plan", headers=_auth(user_id))
        assert first.status_code == 200, first.text
        body = first.json()
        keys = [task["template_key"] for task in body["tasks"]]
        assert {"cek_syarat", "siapkan_cv", "kirim_lamaran"} <= set(keys)
        assert "document:portofolio" in keys  # profil hanya punya cv
        assert body["deadline"]
        assert all(task["status"] == "todo" for task in body["tasks"])

        again = client.post(f"/v1/postings/{posting_id}/plan", headers=_auth(user_id))
        assert again.status_code == 200
        assert [task["id"] for task in again.json()["tasks"]] == [
            task["id"] for task in body["tasks"]
        ]

        regenerated = client.post(
            f"/v1/postings/{posting_id}/plan",
            json={"regenerate": True},
            headers=_auth(user_id),
        )
        assert regenerated.status_code == 200, regenerated.text
        new_keys = [task["template_key"] for task in regenerated.json()["tasks"]]
        assert len(new_keys) == len(set(new_keys))
        assert set(new_keys) == set(keys)


async def test_done_tasks_survive_regeneration(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    app = _app(settings())
    await _profile(admin, user_id)
    with TestClient(app) as client:
        posting_id = _create_posting(client, user_id)
        first = client.post(f"/v1/postings/{posting_id}/plan", headers=_auth(user_id))
        tasks = first.json()["tasks"]
        cv = next(task for task in tasks if task["template_key"] == "siapkan_cv")

        await admin.update(
            "tasks", params={"id": f"eq.{cv['id']}"}, values={"status": "done"}
        )

        regenerated = client.post(
            f"/v1/postings/{posting_id}/plan",
            json={"regenerate": True},
            headers=_auth(user_id),
        )
        assert regenerated.status_code == 200
        rows = regenerated.json()["tasks"]
        assert next(
            task for task in rows if task["template_key"] == "siapkan_cv"
        )["status"] == "done"
        assert len([task for task in rows if task["template_key"] == "siapkan_cv"]) == 1


async def test_guide_steps_become_plan_tasks(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    app = _app(settings())
    await _profile(admin, user_id)
    guide_rows = await admin.insert(
        "extractions",
        [
            {
                "user_id": str(user_id),
                "doc_kind": "panduan",
                "source_type": "text",
                "text_hash": uuid.uuid4().hex,
                "status": "needs_review",
                "pipeline_version": "0.1.0-guide",
                "result": {
                    "title": "Panduan Kampus",
                    "steps": [
                        {
                            "title": "Minta surat pengantar ke akademik",
                            "description": None,
                            "kind": "persetujuan",
                            "lead_time_days": 6,
                            "documents": [],
                            "evidence": [{"quote": "Minta surat pengantar"}],
                        }
                    ],
                },
            }
        ],
    )
    guide_id = str(guide_rows[0]["id"])

    with TestClient(app) as client:
        posting_id = _create_posting(client, user_id)
        response = client.post(
            f"/v1/postings/{posting_id}/plan",
            json={"guide_extraction_id": guide_id},
            headers=_auth(user_id),
        )
    assert response.status_code == 200, response.text
    guide = [task for task in response.json()["tasks"] if task["source"] == "guide"]
    assert len(guide) == 1
    assert guide[0]["title"] == "Minta surat pengantar ke akademik"
    assert guide[0]["template_key"].startswith("guide:")


async def test_plan_rejects_other_users_posting(user_id: uuid.UUID) -> None:
    app = _app(settings())
    other = await ephemeral_user()
    try:
        with TestClient(app) as client:
            posting_id = _create_posting(client, user_id)
            response = client.post(
                f"/v1/postings/{posting_id}/plan", headers=_auth(other)
            )
        assert response.status_code == 404
        assert response.json()["code"] == "not_found"
    finally:
        await delete_user(other)


async def test_plan_rejects_guests(user_id: uuid.UUID) -> None:
    app = _app(settings())
    tickets = GuestTickets(secret=settings().guest_ticket_secret)
    with TestClient(app) as client:
        posting_id = _create_posting(client, user_id)
        response = client.post(
            f"/v1/postings/{posting_id}/plan",
            headers={"Authorization": f"Bearer {tickets.encode({}, '0.1.0')}"},
        )
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"
"""GET /v1/me/export against local Supabase (docs/10 6.3)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import get_settings
from app.db import SupabaseAdmin
from app.errors import register_exception_handlers
from app.export_service import ExportService
from app.routers import api_router

from .conftest import delete_user, ephemeral_user, needs_supabase, settings
from .test_extractions_flow import _auth

pytestmark = needs_supabase


def _app() -> FastAPI:
    app = FastAPI()
    register_exception_handlers(app)
    app.state.export_service = ExportService(admin=SupabaseAdmin(settings()))
    app.include_router(api_router)
    app.dependency_overrides[get_settings] = lambda: settings()
    return app


async def _seed(admin: SupabaseAdmin, user_id: uuid.UUID, *, title: str) -> dict[str, str]:
    await admin.insert(
        "profiles",
        [
            {
                "user_id": str(user_id),
                "program_name": "Ilmu Komunikasi",
                "semester": 6,
                "gpa": 3.4,
                "skills": ["copywriting"],
                "documents_owned": ["cv"],
            }
        ],
    )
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
    posting = (
        await admin.insert(
            "postings",
            [
                {
                    "user_id": str(user_id),
                    "title": title,
                    "company": "Kantor Berita",
                    "requirements": {"schema_version": 1},
                    "deadline": "2026-12-27",
                    "source_text": f"Teks lowongan {title}",
                }
            ],
        )
    )[0]
    application = (
        await admin.insert(
            "applications",
            [
                {
                    "user_id": str(user_id),
                    "posting_id": posting["id"],
                    "status": "preparing",
                    "deadline": "2026-12-27",
                }
            ],
        )
    )[0]
    await admin.insert(
        "tasks",
        [
            {
                "user_id": str(user_id),
                "application_id": application["id"],
                "title": "Rapikan CV",
                "source": "template",
                "template_key": f"cv-{uuid.uuid4().hex[:8]}",
                "sort_order": 1,
            }
        ],
    )
    await admin.insert(
        "eligibility_runs",
        [
            {
                "user_id": str(user_id),
                "posting_id": posting["id"],
                "profile_snapshot": {"semester": 6},
                "result": {"overall": "layak"},
                "engine_version": "test",
            }
        ],
    )
    await admin.insert(
        "practice_sessions",
        [
            {
                "user_id": str(user_id),
                "scenario": "wawancara",
                "style": "standar",
                "summary": {"tempo": {"wpm": 120}},
            }
        ],
    )
    return {"posting_id": str(posting["id"]), "application_id": str(application["id"])}


async def test_export_contains_only_the_callers_rows(admin: SupabaseAdmin) -> None:
    owner = await ephemeral_user()
    other = await ephemeral_user()
    try:
        ids = await _seed(admin, owner, title="Posting Milik Sendiri")
        await _seed(admin, other, title="Posting Orang Lain")

        response = TestClient(_app()).get("/v1/me/export", headers=_auth(owner))
        assert response.status_code == 200, response.text
        body: dict[str, Any] = response.json()

        assert body["schema_version"] == 1
        assert body["account"]["user_id"] == str(owner)
        assert body["account"]["email"].endswith("@internsync.test")

        data = body["data"]
        assert data["profile"]["program_name"] == "Ilmu Komunikasi"
        assert [c["purpose"] for c in data["consents"]] == ["store_posting_text"]
        assert [p["title"] for p in data["postings"]] == ["Posting Milik Sendiri"]
        assert data["postings"][0]["source_text"] == "Teks lowongan Posting Milik Sendiri"
        assert [a["id"] for a in data["applications"]] == [ids["application_id"]]
        assert [t["title"] for t in data["tasks"]] == ["Rapikan CV"]
        assert len(data["eligibility_runs"]) == 1
        assert data["practice_sessions"][0]["summary"] == {"tempo": {"wpm": 120}}
        assert data["reminders"] == []
        assert data["practice_turns"] == []

        serialized = response.text
        assert "Posting Orang Lain" not in serialized
        assert str(other) not in serialized
    finally:
        await delete_user(owner)
        await delete_user(other)


async def test_export_requires_sign_in(admin: SupabaseAdmin) -> None:
    del admin
    response = TestClient(_app()).get("/v1/me/export")
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"
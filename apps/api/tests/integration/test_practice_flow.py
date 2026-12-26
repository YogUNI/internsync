"""Practice Room end-to-end flow against local Supabase (docs/10 8.1, C19 consent gate)."""

from __future__ import annotations

import json
import uuid
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient
from internsync_ai.llm import FakeLLMClient, LLMResult
from slowapi.errors import RateLimitExceeded

from app.config import get_settings
from app.db import SupabaseAdmin
from app.errors import register_exception_handlers
from app.practice_service import PracticeService
from app.ratelimit import limiter, rate_limit_handler
from app.routers import api_router

from .conftest import delete_user, ephemeral_user, needs_supabase, settings
from .test_extractions_flow import _auth

pytestmark = needs_supabase


def _app(cfg: Any, client: FakeLLMClient | None = None) -> FastAPI:
    limiter.reset()
    app = FastAPI()
    app.state.limiter = limiter
    register_exception_handlers(app)
    app.add_exception_handler(RateLimitExceeded, rate_limit_handler)
    admin = SupabaseAdmin(cfg)
    app.state.practice_service = PracticeService(settings=cfg, admin=admin, client=client)
    app.include_router(api_router)
    app.dependency_overrides[get_settings] = lambda: cfg
    return app


async def test_practice_session_enforces_consent_gate_and_user_isolation(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    rubric_payload = json.dumps(
        {
            "parts": [
                {"name": "pertanyaan", "present": 1, "note": "Rumusan masalah jelas."},
                {"name": "metode", "present": 1, "note": "Menyebut evaluasi golden set."},
                {"name": "hasil", "present": 0, "note": "Belum menyebut angka F1."},
                {"name": "keterbatasan", "present": 0, "note": "Belum menyebut batas sampel."},
            ],
            "advice": "Tambahkan angka hasil utama dan satu keterbatasan penelitianmu.",
        }
    )
    fake_llm = FakeLLMClient(
        [
            LLMResult(text="Mengapa metode itu yang dipilih?", model="gemini-3.5-flash-lite"),
            LLMResult(text=rubric_payload, model="gemini-3.5-flash-lite"),
        ]
    )
    app = _app(settings(), client=fake_llm)
    other_id = await ephemeral_user(admin)
    try:
        with TestClient(app) as client:
            # 1. Default consent OFF -> store_transcript=True must be downgraded to False
            created = client.post(
                "/v1/practice/sessions",
                json={"scenario": "sidang", "style": "standar", "store_transcript": True},
                headers=_auth(user_id),
            )
            assert created.status_code == 200, created.text
            sid = created.json()["session_id"]
            assert created.json()["store_transcript"] is False

            turn = client.post(
                f"/v1/practice/sessions/{sid}/turns",
                json={
                    "transcript": "Penelitian saya mengekstrak syarat magang dari teks lowongan.",
                    "metrics": {"wpm": 130, "pauses": 2, "fillers": 1, "duration_s": 25},
                },
                headers=_auth(user_id),
            )
            assert turn.status_code == 200
            assert "event: done" in turn.text

            # Cross-user access must return 404
            intrude = client.post(
                f"/v1/practice/sessions/{sid}/finish",
                headers=_auth(other_id),
            )
            assert intrude.status_code == 404

            fin = client.post(
                f"/v1/practice/sessions/{sid}/finish",
                headers=_auth(user_id),
            )
            assert fin.status_code == 200, fin.text
            assert fin.json()["summary"]["structure"]["score"] == 2

            # Verify DB: practice_turns has 0 rows; practice_sessions has summary + ended_at
            turns_off = await admin.select(
                "practice_turns", params={"session_id": f"eq.{sid}"}
            )
            assert turns_off == []
            session_row = await admin.select_one(
                "practice_sessions", params={"id": f"eq.{sid}"}
            )
            assert session_row is not None
            assert session_row["ended_at"] is not None
            assert session_row["summary"]["structure"]["score"] == 2

            # 2. Grant store_practice_transcript consent -> turns are persisted
            await admin.insert(
                "consents",
                [
                    {
                        "user_id": str(user_id),
                        "purpose": "store_practice_transcript",
                        "granted": True,
                        "policy_version": "v1",
                    }
                ],
            )
            created_on = client.post(
                "/v1/practice/sessions",
                json={"scenario": "presentasi", "style": "ramah", "store_transcript": True},
                headers=_auth(user_id),
            )
            assert created_on.status_code == 200, created_on.text
            assert created_on.json()["store_transcript"] is True
            sid_on = created_on.json()["session_id"]

            t_on = client.post(
                f"/v1/practice/sessions/{sid_on}/turns",
                json={"transcript": "Pesan utamanya adalah persiapan magang terstruktur."},
                headers=_auth(user_id),
            )
            assert t_on.status_code == 200
            turns_on = await admin.select(
                "practice_turns", params={"session_id": f"eq.{sid_on}"}
            )
            assert len(turns_on) >= 2
    finally:
        await delete_user(admin, other_id)

"""Tests for Idempotency-Key store and router integration (Batch 1 P1-14)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.deps import Principal, current_user, optional_current_user
from app.errors import register_exception_handlers
from app.extraction_service import ExtractionOutcome
from app.idempotency import IdempotencyStore
from app.routers.extractions import router as extractions_router
from app.routers.practice import router as practice_router

USER_ID = uuid.UUID("11111111-1111-4111-8111-111111111111")


class _StubExtractionService:
    def __init__(self) -> None:
        self.calls = 0

    async def create(self, request: Any, *, user_id: Any, **kwargs: Any) -> ExtractionOutcome:
        self.calls += 1
        return ExtractionOutcome(
            id=uuid.uuid4(),
            status="needs_review",
            pipeline_version="0.1.0",
            cost_usd=0.0,
            latency_ms=5,
            result={
                "position": {
                    "value": "Intern",
                    "status": "ditemukan",
                    "confidence": 0.9,
                    "evidence": [],
                }
            },
            from_cache=False,
        )


class _StubPracticeService:
    def __init__(self) -> None:
        self.calls = 0

    async def create_session(self, user_id: uuid.UUID, **kwargs: Any) -> dict[str, Any]:
        self.calls += 1
        return {
            "session_id": str(uuid.uuid4()),
            "scenario": kwargs.get("scenario", "wawancara"),
            "style": kwargs.get("style", "ramah"),
            "persona": {"name": "Mbak Dira", "voice": "id-ID"},
            "first_question": "Ceritakan dirimu.",
            "store_transcript": False,
        }


def _make_app() -> tuple[FastAPI, _StubExtractionService, _StubPracticeService]:
    app = FastAPI()
    register_exception_handlers(app)
    ext = _StubExtractionService()
    prac = _StubPracticeService()
    app.state.extraction_service = ext
    app.state.practice_service = prac
    app.state.idempotency_store = IdempotencyStore()

    async def fake_user() -> Principal:
        return Principal(kind="user", user_id=USER_ID, email="mhs@example.com")

    app.dependency_overrides[current_user] = fake_user
    app.dependency_overrides[optional_current_user] = fake_user
    app.include_router(extractions_router, prefix="/v1")
    app.include_router(practice_router, prefix="/v1")
    return app, ext, prac


def test_extractions_idempotency_replays_response_and_rejects_mismatch() -> None:
    app, ext, _ = _make_app()
    client = TestClient(app)
    payload = {
        "source_type": "text",
        "text": "Lowongan Magang Data Analyst minimal semester 5 di Jakarta.",
    }
    headers = {"Idempotency-Key": "req-ext-001"}

    r1 = client.post("/v1/extractions", json=payload, headers=headers)
    r2 = client.post("/v1/extractions", json=payload, headers=headers)
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r1.json() == r2.json()
    assert ext.calls == 1

    # Different payload with the same Idempotency-Key -> 409 conflict.
    r3 = client.post(
        "/v1/extractions",
        json={"source_type": "text", "text": "Lowongan berbeda sama sekali minimal semester 6."},
        headers=headers,
    )
    assert r3.status_code == 409
    assert r3.json()["code"] == "conflict"
    assert ext.calls == 1


def test_practice_session_idempotency_replays_response_and_rejects_mismatch() -> None:
    app, _, prac = _make_app()
    client = TestClient(app)
    headers = {"Idempotency-Key": "req-prac-001"}

    r1 = client.post(
        "/v1/practice/sessions",
        json={"scenario": "wawancara", "style": "ramah"},
        headers=headers,
    )
    r2 = client.post(
        "/v1/practice/sessions",
        json={"scenario": "wawancara", "style": "ramah"},
        headers=headers,
    )
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r1.json() == r2.json()
    assert prac.calls == 1

    r3 = client.post(
        "/v1/practice/sessions",
        json={"scenario": "presentasi", "style": "tegas"},
        headers=headers,
    )
    assert r3.status_code == 409
    assert r3.json()["code"] == "conflict"
    assert prac.calls == 1

"""Tests for URL/Poster confirmation with consent ON, extracted_text, and posting_id (MAT-01/03)."""

from __future__ import annotations

import base64
import hashlib
import uuid
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from internsync_ai.models import JobRequirements
from internsync_ai.preprocess.hash import text_hash as compute_text_hash

from app.config import Settings
from app.confirm_service import ConfirmService
from app.deps import Principal, current_user, optional_current_user
from app.errors import register_exception_handlers
from app.extraction_service import ExtractionService
from app.guest_ticket import GuestTickets
from app.routers.extractions import router as extractions_router
from app.schemas.extraction import ConfirmRequest, ExtractionRequest, GuestConfirmRequest

USER_ID = uuid.UUID("11111111-1111-1111-1111-111111111111")
EXTRACTION_ID = uuid.UUID("22222222-2222-2222-2222-222222222222")
POSTING_ID = uuid.UUID("33333333-3333-3333-3333-333333333333")


class _StubAdmin:
    def __init__(
        self,
        *,
        extraction_row: dict[str, Any] | None = None,
        posting_rows: list[dict[str, Any]] | None = None,
        consent_granted: bool = True,
    ) -> None:
        self.extraction_row = extraction_row
        self.posting_rows = posting_rows or []
        self.consent_granted = consent_granted
        self.rpc_calls: list[tuple[str, dict[str, Any]]] = []
        self.select_calls: list[tuple[str, dict[str, str]]] = []

    async def select_one(self, table: str, *, params: dict[str, str]) -> dict[str, Any] | None:
        if table == "extractions":
            return self.extraction_row
        if table == "consents":
            return {"granted": self.consent_granted}
        return None

    async def select(
        self, table: str, *, params: dict[str, str], limit: int | None = None
    ) -> list[dict[str, Any]]:
        self.select_calls.append((table, dict(params)))
        if table == "postings":
            return self.posting_rows
        return []

    async def rpc(self, name: str, body: dict[str, Any]) -> Any:
        self.rpc_calls.append((name, body))
        return str(POSTING_ID)


@pytest.mark.asyncio
async def test_confirm_poster_with_consent_on_ignores_stray_source_text_and_succeeds() -> None:
    png_bytes = b"\x89PNG\r\n\x1a\nfake-poster-data"
    image_hash = hashlib.sha256(png_bytes).hexdigest()
    admin = _StubAdmin(
        extraction_row={
            "id": str(EXTRACTION_ID),
            "user_id": str(USER_ID),
            "doc_kind": "lowongan",
            "source_type": "image",
            "source_ref": None,
            "text_hash": image_hash,
            "status": "needs_review",
            "pipeline_version": "r1+ner:none+llm:vision",
            "result": JobRequirements().model_dump(mode="json"),
        },
        consent_granted=True,
    )
    service = ConfirmService(admin=admin, tickets=None)  # type: ignore[arg-type]

    # Previously sending "Poster: loker.png" failed with 422; now poster safely ignores source_text.
    outcome = await service.confirm_user(
        EXTRACTION_ID,
        USER_ID,
        ConfirmRequest(corrections=[], job_type="mandiri", source_text="Poster: loker.png"),
    )
    assert outcome.posting_id == POSTING_ID
    assert admin.rpc_calls[0][1]["p_source_text"] is None
    assert admin.rpc_calls[0][1]["p_source_type"] == "image"


@pytest.mark.asyncio
async def test_confirm_guest_poster_with_consent_on_succeeds() -> None:
    png_bytes = b"\x89PNG\r\n\x1a\nguest-poster"
    image_hash = hashlib.sha256(png_bytes).hexdigest()
    tickets = GuestTickets(secret="test-ticket-secret-minimum-32-bytes-ok")
    ticket = tickets.encode(
        JobRequirements().model_dump(mode="json"),
        "r1+ner:none+llm:vision",
        text_hash=image_hash,
        source_type="image",
    )
    admin = _StubAdmin(consent_granted=True)
    service = ConfirmService(admin=admin, tickets=tickets)  # type: ignore[arg-type]

    outcome = await service.confirm_guest(
        USER_ID,
        GuestConfirmRequest(
            ticket=ticket,
            corrections=[],
            job_type="mandiri",
            source_text="Poster: loker.jpg",
        ),
    )
    assert outcome.posting_id == POSTING_ID
    assert admin.rpc_calls[0][1]["p_source_text"] is None


@pytest.mark.asyncio
async def test_url_extraction_returns_extracted_text_that_passes_confirm_hash(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fetched_text = (
        "Lowongan PR Intern PT Contoh Nusantara. Minimal semester 5, IPK 3.00. "
        "Kirim CV dan portofolio sebelum 20 Januari 2027."
    )
    monkeypatch.setattr("app.extraction_service.fetch_url", lambda _url: fetched_text)

    extract_service = ExtractionService(
        settings=Settings(),
        admin=None,
        client=None,
        usage=None,
        cache=False,
    )
    outcome = await extract_service.create(
        ExtractionRequest(
            source_type="url",
            url="https://example.id/lowongan/pr-intern",
            save=False,
        ),
        user_id=None,
    )
    assert outcome.extracted_text == fetched_text

    # Confirming with the returned extracted_text matches text_hash and stores text when consent ON.
    admin = _StubAdmin(
        extraction_row={
            "id": str(EXTRACTION_ID),
            "user_id": str(USER_ID),
            "doc_kind": "lowongan",
            "source_type": "url",
            "source_ref": "https://example.id/lowongan/pr-intern",
            "text_hash": compute_text_hash(fetched_text),
            "status": "needs_review",
            "pipeline_version": outcome.pipeline_version,
            "result": outcome.result,
        },
        consent_granted=True,
    )
    confirm_service = ConfirmService(admin=admin, tickets=None)  # type: ignore[arg-type]
    confirm_outcome = await confirm_service.confirm_user(
        EXTRACTION_ID,
        USER_ID,
        ConfirmRequest(corrections=[], job_type="mandiri", source_text=outcome.extracted_text),
    )
    assert confirm_outcome.posting_id == POSTING_ID
    assert admin.rpc_calls[0][1]["p_source_text"] == fetched_text


def test_get_extraction_returns_posting_id_when_confirmed() -> None:
    admin = _StubAdmin(
        extraction_row={
            "id": str(EXTRACTION_ID),
            "user_id": str(USER_ID),
            "doc_kind": "lowongan",
            "source_type": "text",
            "source_ref": None,
            "text_hash": "a" * 64,
            "status": "confirmed",
            "pipeline_version": "r1+ner:none+llm:none",
            "result": JobRequirements().model_dump(mode="json"),
            "cost_usd": 0.0,
            "latency_ms": 12,
            "error_code": None,
            "created_at": "2026-12-28T05:00:00+00:00",
        },
        posting_rows=[{"id": str(POSTING_ID)}],
    )
    app = FastAPI()
    register_exception_handlers(app)
    app.state.extraction_service = ExtractionService(
        settings=Settings(),
        admin=admin,  # type: ignore[arg-type]
        client=None,
        usage=None,
    )
    app.dependency_overrides[current_user] = lambda: Principal(kind="user", user_id=USER_ID)
    app.dependency_overrides[optional_current_user] = lambda: Principal(
        kind="user", user_id=USER_ID
    )
    app.include_router(extractions_router, prefix="/v1")

    with TestClient(app) as client:
        res = client.get(f"/v1/extractions/{EXTRACTION_ID}")
    assert res.status_code == 200
    body = res.json()
    assert body["eligibility_allowed"] is True
    assert body["posting_id"] == str(POSTING_ID)
    assert admin.select_calls[-1][0] == "postings"
    assert admin.select_calls[-1][1]["order"] == "confirmed_at.desc"


def test_base64_poster_payload_does_not_return_extracted_text(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Sanity check: image extractions never echo base64 back in extracted_text."""
    from internsync_ai.llm import FakeLLMClient, LLMResult

    b64 = base64.b64encode(b"\x89PNG\r\n\x1a\nposter").decode("ascii")
    fake_payload = (
        '{"position": {"value": "Design Intern", "status": "ditemukan", '
        '"confidence": 0.9, "evidence": [{"quote": "Design Intern"}]}}'
    )
    fake = FakeLLMClient(
        [
            LLMResult(
                text=fake_payload,
                model="test-vision",
                input_tokens=10,
                output_tokens=10,
            )
        ]
    )
    service = ExtractionService(settings=Settings(), admin=None, client=fake, usage=None)
    import asyncio

    outcome = asyncio.run(
        service.create(
            ExtractionRequest(
                source_type="image",
                image_base64=b64,
                image_mime="image/png",
                save=False,
            ),
            user_id=None,
        )
    )
    assert outcome.extracted_text is None

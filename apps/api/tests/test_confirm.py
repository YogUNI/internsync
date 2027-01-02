"""Tests for extraction confirmation (docs/10 3.9): corrections, consent, guest."""

from __future__ import annotations

import time
import uuid
from typing import Any, cast

import jwt
import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from internsync_ai.models import Evidence, Field, JobRequirements
from internsync_ai.preprocess.hash import text_hash

from app.confirm_service import (
    ConfirmOutcome,
    ConfirmService,
    apply_corrections,
    build_community_feed_row,
)
from app.db import SupabaseAdmin, SupabaseError
from app.deps import Principal, current_user
from app.errors import ProblemError, register_exception_handlers
from app.guest_ticket import GuestTickets
from app.routers import extractions
from app.schemas.extraction import ConfirmRequest, Correction, GuestConfirmRequest

SECRET = "unit-test-secret-that-is-32-bytes-ok!!"
USER_ID = uuid.UUID("11111111-2222-3333-4444-555555555555")
EXTRACTION_ID = uuid.UUID("22222222-3333-4444-5555-666666666666")
POSTING_ID = uuid.UUID("33333333-4444-5555-6666-777777777777")
TEXT = "Posisi: PR Intern\nBatas akhir: 20 November 2026"
DIGEST = text_hash(TEXT)


def extraction_result() -> dict[str, Any]:
    requirements = JobRequirements(
        position=Field(
            value="PR Intern",
            status="ditemukan",
            confidence=0.9,
            evidence=[Evidence(quote="PR Intern")],
        ),
        company=Field(value="PT Contoh", status="ditemukan", confidence=0.9),
        deadline=Field(
            value="2026-11-20",
            status="ditemukan",
            confidence=0.9,
            evidence=[Evidence(quote="20 November 2026")],
        ),
    )
    return requirements.model_dump(mode="json")


def stored_extraction(**overrides: Any) -> dict[str, Any]:
    row: dict[str, Any] = {
        "id": str(EXTRACTION_ID),
        "user_id": str(USER_ID),
        "doc_kind": "lowongan",
        "source_type": "text",
        "source_ref": None,
        "text_hash": DIGEST,
        "status": "needs_review",
        "pipeline_version": "0.1.0",
        "result": extraction_result(),
    }
    row.update(overrides)
    return row


class FakeAdmin:
    def __init__(
        self,
        *,
        extraction: dict[str, Any] | None = None,
        consent: dict[str, Any] | None = None,
        rpc_error: Exception | None = None,
        upsert_error: Exception | None = None,
        posting_id: str = str(POSTING_ID),
    ) -> None:
        self.extraction = extraction
        self.consent = consent
        self.rpc_error = rpc_error
        self.upsert_error = upsert_error
        self.posting_id = posting_id
        self.rpc_calls: list[tuple[str, dict[str, Any]]] = []
        self.upsert_calls: list[tuple[str, list[dict[str, Any]], str]] = []

    async def select_one(self, table: str, *, params: dict[str, str]) -> dict[str, Any] | None:
        if table == "extractions":
            return self.extraction
        if table == "consents":
            return self.consent
        return None

    async def rpc(self, fn: str, params: dict[str, Any]) -> Any:
        self.rpc_calls.append((fn, params))
        if self.rpc_error is not None:
            raise self.rpc_error
        return self.posting_id

    async def upsert(
        self, table: str, rows: list[dict[str, Any]], *, on_conflict: str
    ) -> list[dict[str, Any]]:
        self.upsert_calls.append((table, rows, on_conflict))
        if self.upsert_error is not None:
            raise self.upsert_error
        return rows


def service(admin: FakeAdmin, tickets: GuestTickets | None = None) -> ConfirmService:
    return ConfirmService(admin=cast(SupabaseAdmin, admin), tickets=tickets)


# ---------------------------------------------------------------- corrections


def test_correction_marks_field_confirmed_and_drops_old_evidence() -> None:
    result, audit = apply_corrections(
        extraction_result(),
        [Correction(field="deadline", new_value="2026-12-01")],
    )
    deadline = result["deadline"]
    assert deadline["value"] == "2026-12-01"
    assert deadline["status"] == "ditemukan"
    assert deadline["confidence"] == 1.0
    assert deadline["evidence"] == []
    assert audit == [
        {"field": "deadline", "old_value": "2026-11-20", "new_value": "2026-12-01"}
    ]


def test_clearing_a_field_marks_it_tidak_disebutkan() -> None:
    result, _ = apply_corrections(
        extraction_result(), [Correction(field="deadline", new_value=None)]
    )
    assert result["deadline"]["value"] is None
    assert result["deadline"]["status"] == "tidak_disebutkan"


def test_unknown_field_is_rejected() -> None:
    with pytest.raises(ProblemError) as excinfo:
        apply_corrections(extraction_result(), [Correction(field="gaji", new_value="5jt")])
    assert excinfo.value.status == 422


def test_wrong_value_type_is_rejected() -> None:
    with pytest.raises(ProblemError) as excinfo:
        apply_corrections(
            extraction_result(), [Correction(field="min_semester", new_value="lima")]
        )
    assert excinfo.value.status == 422


def test_invalid_deadline_format_is_rejected() -> None:
    with pytest.raises(ProblemError) as excinfo:
        apply_corrections(
            extraction_result(), [Correction(field="deadline", new_value="20 November 2026")]
        )
    assert excinfo.value.status == 422
    assert "YYYY-MM-DD" in excinfo.value.detail


def test_invalid_enum_value_is_rejected() -> None:
    with pytest.raises(ProblemError) as excinfo:
        apply_corrections(
            extraction_result(), [Correction(field="work_mode", new_value="luar angkasa")]
        )
    assert excinfo.value.status == 422


def test_list_field_correction_is_accepted() -> None:
    result, _ = apply_corrections(
        extraction_result(),
        [Correction(field="required_skills", new_value=["copywriting", "excel"])],
    )
    assert result["required_skills"]["value"] == ["copywriting", "excel"]


# ---------------------------------------------------------- user confirmation


async def test_confirm_user_calls_rpc_with_corrected_result() -> None:
    admin = FakeAdmin(extraction=stored_extraction())
    outcome = await service(admin).confirm_user(
        EXTRACTION_ID,
        USER_ID,
        ConfirmRequest(
            corrections=[Correction(field="deadline", new_value="2026-12-01")],
            job_type="mandiri",
        ),
    )
    assert outcome.posting_id == POSTING_ID
    assert outcome.shared_to_community is False
    assert admin.upsert_calls == []
    fn, params = admin.rpc_calls[0]
    assert fn == "confirm_extraction"
    assert params["p_user_id"] == str(USER_ID)
    assert params["p_extraction_id"] == str(EXTRACTION_ID)
    assert params["p_result"]["deadline"]["value"] == "2026-12-01"
    assert params["p_corrections"] == [
        {"field": "deadline", "old_value": "2026-11-20", "new_value": "2026-12-01"}
    ]
    assert params["p_title"] == "PR Intern"
    assert params["p_company"] == "PT Contoh"
    assert params["p_job_type"] == "mandiri"
    assert params["p_deadline"] == "2026-12-01"
    assert params["p_source_text"] is None
    assert params["p_text_hash"] == DIGEST
    assert params["p_pipeline_version"] == "0.1.0"


async def test_confirm_user_missing_extraction_is_404() -> None:
    admin = FakeAdmin(extraction=None)
    with pytest.raises(ProblemError) as excinfo:
        await service(admin).confirm_user(EXTRACTION_ID, USER_ID, ConfirmRequest())
    assert excinfo.value.status == 404
    assert admin.rpc_calls == []


async def test_confirm_user_already_confirmed_is_409() -> None:
    admin = FakeAdmin(extraction=stored_extraction(status="confirmed"))
    with pytest.raises(ProblemError) as excinfo:
        await service(admin).confirm_user(EXTRACTION_ID, USER_ID, ConfirmRequest())
    assert excinfo.value.status == 409
    assert admin.rpc_calls == []


async def test_source_text_requires_matching_hash() -> None:
    admin = FakeAdmin(extraction=stored_extraction(), consent={"granted": True})
    with pytest.raises(ProblemError) as excinfo:
        await service(admin).confirm_user(
            EXTRACTION_ID,
            USER_ID,
            ConfirmRequest(source_text="Teks lain yang diedit pengguna"),
        )
    assert excinfo.value.status == 422
    assert admin.rpc_calls == []


async def test_source_text_stored_only_with_consent() -> None:
    granted = FakeAdmin(extraction=stored_extraction(), consent={"granted": True})
    await service(granted).confirm_user(
        EXTRACTION_ID, USER_ID, ConfirmRequest(source_text=TEXT)
    )
    assert granted.rpc_calls[0][1]["p_source_text"] == TEXT

    refused = FakeAdmin(extraction=stored_extraction(), consent={"granted": False})
    await service(refused).confirm_user(
        EXTRACTION_ID, USER_ID, ConfirmRequest(source_text=TEXT)
    )
    assert refused.rpc_calls[0][1]["p_source_text"] is None

    no_row = FakeAdmin(extraction=stored_extraction(), consent=None)
    await service(no_row).confirm_user(
        EXTRACTION_ID, USER_ID, ConfirmRequest(source_text=TEXT)
    )
    assert no_row.rpc_calls[0][1]["p_source_text"] is None


async def test_rpc_conflict_maps_to_409() -> None:
    admin = FakeAdmin(
        extraction=stored_extraction(),
        rpc_error=SupabaseError("already_confirmed"),
    )
    with pytest.raises(ProblemError) as excinfo:
        await service(admin).confirm_user(EXTRACTION_ID, USER_ID, ConfirmRequest())
    assert excinfo.value.status == 409


async def test_rpc_not_found_maps_to_404() -> None:
    admin = FakeAdmin(
        extraction=stored_extraction(), rpc_error=SupabaseError("not_found")
    )
    with pytest.raises(ProblemError) as excinfo:
        await service(admin).confirm_user(EXTRACTION_ID, USER_ID, ConfirmRequest())
    assert excinfo.value.status == 404


async def test_confirm_without_admin_is_503() -> None:
    empty = ConfirmService(admin=None, tickets=None)
    with pytest.raises(ProblemError) as excinfo:
        await empty.confirm_user(EXTRACTION_ID, USER_ID, ConfirmRequest())
    assert excinfo.value.status == 503


# --------------------------------------------------------- guest confirmation


def guest_tickets() -> GuestTickets:
    return GuestTickets(secret=SECRET)


def guest_ticket(**encode_kwargs: Any) -> str:
    return guest_tickets().encode(
        extraction_result(), "0.1.0", text_hash=DIGEST, **encode_kwargs
    )


async def test_confirm_guest_creates_extraction_via_rpc() -> None:
    admin = FakeAdmin()
    tickets = guest_tickets()
    outcome = await service(admin, tickets).confirm_guest(
        USER_ID,
        GuestConfirmRequest(ticket=guest_ticket(), job_type="wajib_kuliah"),
    )
    assert outcome.posting_id == POSTING_ID
    assert outcome.shared_to_community is False
    params = admin.rpc_calls[0][1]
    assert params["p_extraction_id"] is None
    assert params["p_text_hash"] == DIGEST
    assert params["p_pipeline_version"] == "0.1.0"
    assert params["p_job_type"] == "wajib_kuliah"
    assert params["p_title"] == "PR Intern"


async def test_guest_ticket_without_hash_is_rejected() -> None:
    tickets = guest_tickets()
    legacy = tickets.encode(extraction_result(), "0.1.0")  # no text_hash
    admin = FakeAdmin()
    with pytest.raises(ProblemError) as excinfo:
        await service(admin, tickets).confirm_guest(
            USER_ID, GuestConfirmRequest(ticket=legacy)
        )
    assert excinfo.value.status == 422
    assert admin.rpc_calls == []


async def test_tampered_or_expired_ticket_is_401() -> None:
    tickets = guest_tickets()
    expired = jwt.encode(
        {
            "aud": "guest-extraction",
            "iat": int(time.time()) - 7200,
            "exp": int(time.time()) - 3600,
            "ticket": {"result": extraction_result(), "text_hash": DIGEST},
        },
        SECRET,
        algorithm="HS256",
    )
    for bad in (expired, "not.a.valid.jwt.token"):
        admin = FakeAdmin()
        with pytest.raises(ProblemError) as excinfo:
            await service(admin, tickets).confirm_guest(
                USER_ID, GuestConfirmRequest(ticket=bad)
            )
        assert excinfo.value.status == 401
        assert admin.rpc_calls == []


# ------------------------------------------------------------ router surface


class FakeConfirmService:
    def __init__(self) -> None:
        self.calls: list[tuple[str, Any]] = []

    async def confirm_user(
        self, extraction_id: uuid.UUID, user_id: uuid.UUID, request: ConfirmRequest
    ) -> ConfirmOutcome:
        self.calls.append(("user", (extraction_id, user_id, request)))
        return ConfirmOutcome(
            posting_id=POSTING_ID,
            shared_to_community=request.share_to_community,
        )

    async def confirm_guest(
        self, user_id: uuid.UUID, request: GuestConfirmRequest
    ) -> ConfirmOutcome:
        self.calls.append(("guest", (user_id, request)))
        return ConfirmOutcome(
            posting_id=POSTING_ID,
            shared_to_community=request.share_to_community,
        )


def _build_app(principal: Principal) -> tuple[FastAPI, FakeConfirmService]:
    app = FastAPI()
    register_exception_handlers(app)
    fake = FakeConfirmService()
    app.state.confirm_service = fake
    app.include_router(extractions.router, prefix="/v1")

    def _principal(request: Request) -> Principal:
        request.state.principal = principal
        return principal

    app.dependency_overrides[current_user] = _principal
    return app, fake


def test_confirm_endpoint_returns_posting_id() -> None:
    app, fake = _build_app(Principal(kind="user", user_id=USER_ID))
    with TestClient(app) as client:
        response = client.post(
            f"/v1/extractions/{EXTRACTION_ID}/confirm",
            json={
                "corrections": [{"field": "deadline", "new_value": "2026-12-01"}],
                "job_type": "mandiri",
            },
        )
    assert response.status_code == 200
    assert response.json() == {
        "posting_id": str(POSTING_ID),
        "shared_to_community": False,
    }
    assert fake.calls[0][0] == "user"


def test_guest_cannot_confirm() -> None:
    app, fake = _build_app(Principal(kind="guest"))
    with TestClient(app) as client:
        one = client.post(
            f"/v1/extractions/{EXTRACTION_ID}/confirm", json={"corrections": []}
        )
        two = client.post("/v1/extractions/confirm", json={"ticket": "x" * 20})
    assert one.status_code == 401
    assert two.status_code == 401
    assert one.json()["code"] == "unauthorized"
    assert fake.calls == []


def test_guest_confirm_endpoint_returns_posting_id() -> None:
    app, fake = _build_app(Principal(kind="user", user_id=USER_ID))
    with TestClient(app) as client:
        response = client.post(
            "/v1/extractions/confirm",
            json={"ticket": guest_ticket(), "corrections": [], "job_type": "mandiri"},
        )
    assert response.status_code == 200
    assert response.json() == {
        "posting_id": str(POSTING_ID),
        "shared_to_community": False,
    }
    assert fake.calls[0][0] == "guest"


def test_confirm_validation_rejects_bad_job_type() -> None:
    app, _ = _build_app(Principal(kind="user", user_id=USER_ID))
    with TestClient(app) as client:
        response = client.post(
            f"/v1/extractions/{EXTRACTION_ID}/confirm", json={"job_type": "aneh"}
        )
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"


# ---------------------------------------------- opt-in community share (G2.1)


async def test_confirm_user_optin_share_writes_sanitized_opportunity_feed_row() -> None:
    from datetime import date, timedelta

    future_dl = (date.today() + timedelta(days=30)).isoformat()
    fresh = extraction_result()
    fresh["deadline"]["value"] = future_dl
    admin = FakeAdmin(
        extraction=stored_extraction(
            result=fresh,
            source_type="url",
            source_ref="https://glints.com/id/opportunities/jobs/pr-intern",
        )
    )
    outcome = await service(admin).confirm_user(
        EXTRACTION_ID,
        USER_ID,
        ConfirmRequest(
            corrections=[
                Correction(field="location", new_value="Jakarta 081234567890"),
                Correction(field="required_skills", new_value=["Copywriting", "Canva"]),
            ],
            job_type="mandiri",
            share_to_community=True,
        ),
    )
    assert outcome.posting_id == POSTING_ID
    assert outcome.shared_to_community is True
    assert len(admin.upsert_calls) == 1
    table, rows, on_conflict = admin.upsert_calls[0]
    assert table == "opportunity_feed"
    assert on_conflict == "slug"
    row = rows[0]
    assert "user_id" not in row
    assert row["slug"] == f"community-{DIGEST[:16]}"
    assert row["title"] == "PR Intern"
    assert row["company"] == "PT Contoh"
    assert row["domain"] == "pemasaran"
    assert row["source_type"] == "community_optin"
    assert row["source_platform"] == "Glints"
    assert row["source_url"] == "https://glints.com/id/opportunities/jobs/pr-intern"
    assert row["skills"] == ["copywriting", "canva"]
    assert "081234567890" not in row["location"]
    assert "081234567890" not in row["description"]


async def test_confirm_user_optin_share_skips_when_company_missing() -> None:
    no_company = extraction_result()
    no_company["company"] = {
        "value": None,
        "status": "tidak_disebutkan",
        "confidence": 0.0,
        "evidence": [],
    }
    admin = FakeAdmin(extraction=stored_extraction(result=no_company))
    outcome = await service(admin).confirm_user(
        EXTRACTION_ID,
        USER_ID,
        ConfirmRequest(share_to_community=True),
    )
    assert outcome.posting_id == POSTING_ID
    assert outcome.shared_to_community is False
    assert admin.upsert_calls == []


async def test_confirm_user_optin_share_is_failsafe_on_db_error() -> None:
    admin = FakeAdmin(
        extraction=stored_extraction(),
        upsert_error=SupabaseError("temporary network failure"),
    )
    outcome = await service(admin).confirm_user(
        EXTRACTION_ID,
        USER_ID,
        ConfirmRequest(share_to_community=True),
    )
    assert outcome.posting_id == POSTING_ID
    assert outcome.shared_to_community is False


def test_build_community_feed_row_blocks_non_http_urls() -> None:
    from datetime import date, timedelta

    fresh = extraction_result()
    fresh["deadline"]["value"] = (date.today() + timedelta(days=30)).isoformat()
    row = build_community_feed_row(
        result=fresh,
        job_type="mandiri",
        text_hash="abcdef0123456789ffff",
        source_ref="javascript:alert(1)",
    )
    assert row is not None
    assert row["source_url"] is None
    assert row["source_platform"] == "Komunitas INTERNSYNC"
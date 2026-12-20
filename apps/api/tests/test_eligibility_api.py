"""Tests for the eligibility endpoint and profile mapping (docs/10 4.5)."""

from __future__ import annotations

import uuid
from typing import Any

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from internsync_ai.eligibility import Profile
from internsync_ai.models import Evidence, Field, JobRequirements

from app.deps import Principal, current_user
from app.eligibility_service import (
    EligibilityService,
    profile_from_row,
    profile_snapshot,
    result_payload,
)
from app.errors import ProblemError, register_exception_handlers
from app.routers import postings

USER_ID = uuid.UUID("11111111-2222-3333-4444-555555555555")
POSTING_ID = uuid.UUID("22222222-3333-4444-5555-666666666666")
RUN_ID = uuid.UUID("33333333-4444-5555-6666-777777777777")


def posting(requirements: dict[str, Any] | None = None) -> dict[str, Any]:
    return {
        "id": str(POSTING_ID),
        "user_id": str(USER_ID),
        "title": "PR Intern",
        "requirements": requirements
        or JobRequirements(
            min_semester=Field(value=5, status="ditemukan", confidence=0.9),
            accepted_majors=Field(value=["Ilmu Komunikasi"], status="ditemukan"),
            min_gpa=Field(value=3.0, status="ditemukan"),
            required_documents=Field(
                value=["cv", "portofolio"],
                status="ditemukan",
                evidence=[Evidence(quote="Dokumen: CV, portofolio")],
            ),
            required_skills=Field(value=["copywriting"], status="ditemukan"),
            field_area=Field(value="Public Relations", status="ditemukan"),
        ).model_dump(mode="json"),
    }


def profile_row(**overrides: Any) -> dict[str, Any]:
    row: dict[str, Any] = {
        "user_id": str(USER_ID),
        "program_name": "Ilmu Komunikasi",
        "semester": 6,
        "gpa": 3.4,
        "skills": ["copywriting"],
        "interests": ["Public Relations"],
        "documents_owned": ["cv"],
    }
    row.update(overrides)
    return row


class FakeAdmin:
    def __init__(
        self,
        *,
        posting_row: dict[str, Any] | None = None,
        profile: dict[str, Any] | None = None,
    ) -> None:
        self.posting_row = posting_row if posting_row is not None else posting()
        self.profile = profile if profile is not None else profile_row()
        self.inserted: list[tuple[str, list[dict[str, Any]]]] = []

    async def select_one(self, table: str, *, params: dict[str, str]) -> dict[str, Any] | None:
        if table == "postings":
            return self.posting_row
        if table == "profiles":
            return self.profile
        return None

    async def insert(self, table: str, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        self.inserted.append((table, rows))
        return [{**rows[0], "id": str(RUN_ID)}]


# ------------------------------------------------------------ row mapping


def test_profile_from_row_maps_every_field() -> None:
    profile = profile_from_row(profile_row())
    assert profile.semester == 6
    assert profile.gpa == pytest.approx(3.4)
    assert profile.program_name == "Ilmu Komunikasi"
    assert profile.skills == ("copywriting",)
    assert profile.interests == ("Public Relations",)
    assert profile.documents_owned == ("cv",)
    assert profile.final_year is False


def test_missing_profile_row_gives_empty_profile() -> None:
    assert profile_from_row(None) == Profile()


def test_documents_null_means_not_filled_but_empty_list_is_explicit() -> None:
    assert profile_from_row(profile_row(documents_owned=None)).documents_owned is None
    assert profile_from_row(profile_row(documents_owned=[])).documents_owned == ()


def test_profile_snapshot_has_no_personal_fields() -> None:
    snapshot = profile_snapshot(profile_from_row(profile_row()))
    assert snapshot["semester"] == 6
    assert snapshot["documents_owned"] == ["cv"]
    assert "display_name" not in snapshot
    assert "university_name" not in snapshot


# ------------------------------------------------------------------ service


async def test_run_records_the_eligibility_run() -> None:
    admin = FakeAdmin()
    service = EligibilityService(admin=admin)  # type: ignore[arg-type]
    payload = await service.run(POSTING_ID, USER_ID)

    assert payload["run_id"] == str(RUN_ID)
    assert payload["overall"] == "belum_layak"  # portofolio belum dimiliki
    assert payload["engine_version"] == "e1"

    table, rows = admin.inserted[0]
    assert table == "eligibility_runs"
    row = rows[0]
    assert row["posting_id"] == str(POSTING_ID)
    assert row["user_id"] == str(USER_ID)
    assert row["engine_version"] == "e1"
    assert row["profile_snapshot"]["program_name"] == "Ilmu Komunikasi"
    assert row["result"]["overall"] == payload["overall"]


async def test_run_returns_criteria_and_skill_breakdown() -> None:
    admin = FakeAdmin()
    service = EligibilityService(admin=admin)  # type: ignore[arg-type]
    payload = await service.run(POSTING_ID, USER_ID)

    criteria = {item["criterion"]: item for item in payload["criteria"]}
    assert criteria["min_semester"]["status"] == "pass"
    assert criteria["document:cv"]["status"] == "pass"
    assert criteria["document:portofolio"]["status"] == "fail"
    assert criteria["document:portofolio"]["action_code"] == "make_portfolio"
    assert criteria["document:portofolio"]["requirement"] == "Dokumen: CV, portofolio"

    breakdown = {item["skill"]: item for item in payload["skill_breakdown"]}
    assert breakdown["copywriting"]["match"] == 1.0
    assert breakdown["copywriting"]["weight"] == 0.5
    assert breakdown["Public Relations"]["via"] == "interest"


async def test_run_with_complete_profile_is_layak() -> None:
    admin = FakeAdmin(profile=profile_row(documents_owned=["cv", "portofolio"]))
    service = EligibilityService(admin=admin)  # type: ignore[arg-type]
    payload = await service.run(POSTING_ID, USER_ID)
    assert payload["overall"] == "layak"
    assert payload["skill_score"] == pytest.approx(1.0)


async def test_run_without_posting_is_404() -> None:
    admin = FakeAdmin()
    admin.posting_row = None  # type: ignore[assignment]
    service = EligibilityService(admin=admin)  # type: ignore[arg-type]
    with pytest.raises(ProblemError) as excinfo:
        await service.run(POSTING_ID, USER_ID)
    assert excinfo.value.status == 404
    assert admin.inserted == []


async def test_run_with_broken_requirements_is_422() -> None:
    admin = FakeAdmin(posting_row=posting({"min_semester": "bukan objek"}))
    service = EligibilityService(admin=admin)  # type: ignore[arg-type]
    with pytest.raises(ProblemError) as excinfo:
        await service.run(POSTING_ID, USER_ID)
    assert excinfo.value.status == 422
    assert admin.inserted == []


async def test_run_without_admin_is_503() -> None:
    service = EligibilityService(admin=None)
    with pytest.raises(ProblemError) as excinfo:
        await service.run(POSTING_ID, USER_ID)
    assert excinfo.value.status == 503


def test_result_payload_is_json_ready() -> None:
    from internsync_ai.eligibility import evaluate

    profile = profile_from_row(profile_row(documents_owned=["cv", "portofolio"]))
    requirements = JobRequirements.model_validate(posting()["requirements"])
    payload = result_payload(evaluate(profile, requirements))
    assert payload["overall"] == "layak"
    assert isinstance(payload["criteria"][0], dict)
    assert isinstance(payload["skill_breakdown"][0], dict)


# ------------------------------------------------------------------- router


class FakeEligibilityService:
    def __init__(self) -> None:
        self.calls: list[tuple[uuid.UUID, uuid.UUID]] = []

    async def run(self, posting_id: uuid.UUID, user_id: uuid.UUID) -> dict[str, Any]:
        self.calls.append((posting_id, user_id))
        return {
            "run_id": str(RUN_ID),
            "posting_id": str(posting_id),
            "overall": "perlu_verifikasi",
            "skill_score": 0.62,
            "engine_version": "e1",
            "criteria": [
                {
                    "criterion": "min_semester",
                    "kind": "hard",
                    "status": "pass",
                    "requirement": "semester 5 ke atas",
                    "profile_value": "6",
                    "reason_code": "semester_ok",
                    "action_code": None,
                }
            ],
            "skill_breakdown": [
                {"skill": "canva", "weight": 0.5, "match": 1.0, "via": "exact"}
            ],
        }


def _build_app(principal: Principal) -> tuple[FastAPI, FakeEligibilityService]:
    app = FastAPI()
    register_exception_handlers(app)
    fake = FakeEligibilityService()
    app.state.eligibility_service = fake
    app.include_router(postings.router, prefix="/v1")

    def _principal(request: Request) -> Principal:
        request.state.principal = principal
        return principal

    app.dependency_overrides[current_user] = _principal
    return app, fake


def test_endpoint_returns_documented_shape() -> None:
    app, fake = _build_app(Principal(kind="user", user_id=USER_ID))
    with TestClient(app) as client:
        response = client.post(f"/v1/postings/{POSTING_ID}/eligibility")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["run_id"] == str(RUN_ID)
    assert body["posting_id"] == str(POSTING_ID)
    assert body["overall"] == "perlu_verifikasi"
    assert body["skill_score"] == pytest.approx(0.62)
    assert body["criteria"][0]["reason_code"] == "semester_ok"
    assert body["skill_breakdown"][0]["via"] == "exact"
    assert fake.calls == [(POSTING_ID, USER_ID)]


def test_endpoint_rejects_guests() -> None:
    app, fake = _build_app(Principal(kind="guest"))
    with TestClient(app) as client:
        response = client.post(f"/v1/postings/{POSTING_ID}/eligibility")
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"
    assert fake.calls == []


def test_endpoint_without_service_is_503() -> None:
    app = FastAPI()
    register_exception_handlers(app)
    app.include_router(postings.router, prefix="/v1")
    app.dependency_overrides[current_user] = lambda: Principal(
        kind="user", user_id=USER_ID
    )
    with TestClient(app) as client:
        response = client.post(f"/v1/postings/{POSTING_ID}/eligibility")
    assert response.status_code == 503
    assert response.json()["code"] == "internal_error"


def test_endpoint_validates_uuid() -> None:
    app, _ = _build_app(Principal(kind="user", user_id=USER_ID))
    with TestClient(app) as client:
        response = client.post("/v1/postings/bukan-uuid/eligibility")
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"
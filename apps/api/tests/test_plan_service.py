"""Plan service and endpoint (docs/10 5.3)."""

from __future__ import annotations

import uuid
from typing import Any

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from internsync_ai.eligibility import evaluate
from internsync_ai.models import Field, JobRequirements
from internsync_ai.plan import load_templates

from app.deps import Principal, current_user
from app.errors import ProblemError, register_exception_handlers
from app.plan_service import PlanService, _step_key, eligibility_from_run
from app.routers import plan as plan_router

USER_ID = uuid.UUID("11111111-2222-3333-4444-555555555555")
POSTING_ID = uuid.UUID("22222222-3333-4444-5555-666666666666")
APP_ID = uuid.UUID("33333333-4444-5555-6666-777777777777")
GUIDE_ID = uuid.UUID("44444444-5555-6666-7777-888888888888")


def posting_row(**overrides: Any) -> dict[str, Any]:
    row = {
        "id": str(POSTING_ID),
        "user_id": str(USER_ID),
        "title": "PR Intern",
        "job_type": "mandiri",
        "deadline": "2026-11-20",
        "requirements": JobRequirements(
            min_semester=Field(value=5, status="ditemukan"),
            accepted_majors=Field(value=["Ilmu Komunikasi"], status="ditemukan"),
            min_gpa=Field(value=3.0, status="ditemukan"),
            required_documents=Field(value=["cv", "portofolio"], status="ditemukan"),
        ).model_dump(mode="json"),
    }
    row.update(overrides)
    return row


class FakeAdmin:
    """In-memory PostgREST stub that understands the filters the service uses."""

    def __init__(self) -> None:
        self.applications: list[dict[str, Any]] = [
            {
                "id": str(APP_ID),
                "user_id": str(USER_ID),
                "posting_id": str(POSTING_ID),
                "status": "preparing",
                "deadline": "2026-11-20",
            }
        ]
        self.tasks: list[dict[str, Any]] = []
        self.runs: list[dict[str, Any]] = []
        self.profile: dict[str, Any] | None = {
            "user_id": str(USER_ID),
            "program_name": "Ilmu Komunikasi",
            "semester": 6,
            "gpa": 3.5,
            "documents_owned": ["cv"],
            "skills": [],
            "interests": [],
        }
        self.guide: dict[str, Any] | None = None
        self.inserted_applications = 0
        self.deletes: list[dict[str, str]] = []
        self.deleted_guides: list[dict[str, str]] = []
        self.updates: list[tuple[str, dict[str, str], dict[str, Any]]] = []

    async def select_one(
        self, table: str, *, params: dict[str, str]
    ) -> dict[str, Any] | None:
        rows = await self.select(table, params=params)
        return rows[0] if rows else None

    async def select(
        self, table: str, *, params: dict[str, str], limit: int | None = None
    ) -> list[dict[str, Any]]:
        if table == "postings":
            return [posting_row()] if params.get("id") == f"eq.{POSTING_ID}" else []
        if table == "applications":
            return [
                row
                for row in self.applications
                if row["posting_id"] == params.get("posting_id", "").removeprefix("eq.")
                and row["user_id"] == params.get("user_id", "").removeprefix("eq.")
            ]
        if table == "tasks":
            rows = [
                row
                for row in self.tasks
                if row["application_id"]
                == params.get("application_id", "").removeprefix("eq.")
            ]
            return sorted(rows, key=lambda row: row["sort_order"])
        if table == "eligibility_runs":
            return self.runs
        if table == "profiles":
            return [self.profile] if self.profile else []
        if table == "extractions":
            return [self.guide] if self.guide else []
        return []

    async def insert(
        self, table: str, rows: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        assert table == "applications"
        self.inserted_applications += 1
        created = [{**rows[0], "id": str(uuid.uuid4())}]
        self.applications.extend(created)
        return created

    async def upsert(
        self, table: str, rows: list[dict[str, Any]], *, on_conflict: str
    ) -> list[dict[str, Any]]:
        assert table == "tasks"
        saved: list[dict[str, Any]] = []
        for row in rows:
            match = next(
                (
                    existing
                    for existing in self.tasks
                    if existing["application_id"] == row["application_id"]
                    and existing["template_key"] == row["template_key"]
                ),
                None,
            )
            if match is None:
                match = {**row, "id": str(uuid.uuid4()), "status": "todo"}
                self.tasks.append(match)
            else:
                match.update(row)
            saved.append(match)
        return saved

    async def delete(self, table: str, *, params: dict[str, str]) -> None:
        if table == "extractions":
            self.deleted_guides.append(params)
            return
        assert table == "tasks"
        self.deletes.append(params)
        keep: list[dict[str, Any]] = []
        for row in self.tasks:
            if row["application_id"] != params["application_id"].removeprefix("eq."):
                keep.append(row)
                continue
            if row["source"] == "user" or row["status"] == "done":
                keep.append(row)
                continue
            if params.get("source") == "not.in.(user,guide)" and row["source"] == "guide":
                keep.append(row)
                continue
            if row.get("template_key") is None:
                keep.append(row)
                continue
            if _kept_by_or(row["template_key"], params.get("or", "")):
                keep.append(row)
        self.tasks = keep

    async def update(
        self, table: str, *, params: dict[str, str], values: dict[str, Any]
    ) -> list[dict[str, Any]]:
        self.updates.append((table, params, values))
        return []


def _kept_by_or(key: str, or_filter: str) -> bool:
    if "template_key.not.in." not in or_filter:
        return False
    inside = or_filter.split("template_key.not.in.(", 1)[1].rstrip(")")
    return key in {item.strip() for item in inside.split(",") if item.strip()}


def service(admin: FakeAdmin | None, *, use_templates: bool = True) -> PlanService:
    return PlanService(
        admin=admin,  # type: ignore[arg-type]
        templates=load_templates() if use_templates else None,
    )


def _today_deadline_days() -> None:
    """Keep the fake posting's deadline in the future relative to the test run."""


# ------------------------------------------------------------------ service


async def test_first_build_creates_the_plan() -> None:
    admin = FakeAdmin()
    result = await service(admin).build(POSTING_ID, USER_ID)

    keys = [task["template_key"] for task in result["tasks"]]
    assert "cek_syarat" in keys
    assert "document:portofolio" in keys  # profil hanya punya cv
    assert all(task["source"] != "user" for task in result["tasks"])
    assert result["tasks"][0]["template_key"] == "cek_ketentuan_kampus"  # lead 21
    assert result["tasks"][0]["due_date"] == "2026-10-30"
    assert result["application_id"] == str(APP_ID)
    assert result["posting_id"] == str(POSTING_ID)
    assert result["deadline"] == "2026-11-20"
    assert admin.inserted_applications == 0  # sudah ada
    assert len(admin.tasks) == len(keys)


async def test_application_is_created_when_missing() -> None:
    admin = FakeAdmin()
    admin.applications = []
    result = await service(admin).build(POSTING_ID, USER_ID)
    assert admin.inserted_applications == 1
    assert admin.applications[0]["status"] == "preparing"
    assert admin.applications[0]["deadline"] == "2026-11-20"
    assert result["tasks"]


async def test_second_call_without_regenerate_returns_existing_rows() -> None:
    admin = FakeAdmin()
    await service(admin).build(POSTING_ID, USER_ID)
    before = len(admin.tasks)
    again = await service(admin).build(POSTING_ID, USER_ID)
    assert len(admin.tasks) == before
    assert [task["template_key"] for task in again["tasks"]] == [
        task["template_key"] for task in (await service(admin).build(POSTING_ID, USER_ID))["tasks"]
    ]


async def test_regenerate_keeps_done_and_user_rows() -> None:
    admin = FakeAdmin()
    first = await service(admin).build(POSTING_ID, USER_ID)
    cv = next(task for task in first["tasks"] if task["template_key"] == "siapkan_cv")
    for row in admin.tasks:
        if row["id"] == cv["id"]:
            row["status"] = "done"
    admin.tasks.append(
        {
            "id": str(uuid.uuid4()),
            "application_id": str(APP_ID),
            "user_id": str(USER_ID),
            "title": "Tanya dosen pembimbing",
            "description": None,
            "due_date": None,
            "status": "todo",
            "source": "user",
            "template_key": None,
            "sort_order": 99,
        }
    )

    result = await service(admin).build(POSTING_ID, USER_ID, regenerate=True)
    keys = [task["template_key"] for task in result["tasks"]]
    assert result["tasks"][0]["source"] == "user"
    assert keys.count("siapkan_cv") == 1
    assert next(t for t in result["tasks"] if t["template_key"] == "siapkan_cv")["status"] == "done"
    assert len(keys) == len(set(keys))
    assert admin.deletes  # baris yang tak lagi dipakai dibersihkan


async def test_regenerate_drops_a_gap_task_once_the_gap_is_gone() -> None:
    admin = FakeAdmin()
    await service(admin).build(POSTING_ID, USER_ID)
    assert any(task["template_key"] == "document:portofolio" for task in admin.tasks)

    admin.profile = {
        **(admin.profile or {}),
        "documents_owned": ["cv", "portofolio"],
    }
    admin.runs = []  # jalankan evaluasi baru dari profil
    result = await service(admin).build(POSTING_ID, USER_ID, regenerate=True)
    assert not any(
        task["template_key"] == "document:portofolio" for task in result["tasks"]
    )


async def test_latest_eligibility_run_is_preferred() -> None:
    admin = FakeAdmin()
    admin.runs = [
        {
            "id": str(uuid.uuid4()),
            "posting_id": str(POSTING_ID),
            "user_id": str(USER_ID),
            "result": {
                "overall": "belum_layak",
                "skill_score": 0.0,
                "engine_version": "e1",
                "criteria": [
                    {
                        "criterion": "document:transkrip",
                        "status": "fail",
                        "reason_code": "doc_missing",
                        "requirement": "Dokumen: transkrip",
                        "profile_value": "",
                        "action_code": "request_transcript",
                        "kind": "hard",
                    }
                ],
                "skill_breakdown": [],
            },
        }
    ]
    result = await service(admin).build(POSTING_ID, USER_ID)
    keys = [task["template_key"] for task in result["tasks"]]
    assert "document:transkrip" in keys
    assert "document:portofolio" not in keys


async def test_guide_steps_become_tasks() -> None:
    admin = FakeAdmin()
    admin.guide = {
        "id": str(GUIDE_ID),
        "user_id": str(USER_ID),
        "doc_kind": "panduan",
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
    result = await service(admin).build(
        POSTING_ID, USER_ID, guide_extraction_id=GUIDE_ID
    )
    guide = [task for task in result["tasks"] if task["source"] == "guide"]
    assert len(guide) == 1
    assert guide[0]["title"] == "Minta surat pengantar ke akademik"
    assert guide[0]["due_date"] == "2026-11-14"
    assert guide[0]["template_key"].startswith("guide:")
    assert admin.deleted_guides == [{"id": f"eq.{GUIDE_ID}", "user_id": f"eq.{USER_ID}"}]


async def test_missing_posting_is_404() -> None:
    admin = FakeAdmin()
    with pytest.raises(ProblemError) as excinfo:
        await service(admin).build(uuid.uuid4(), USER_ID)
    assert excinfo.value.status == 404


async def test_missing_guide_is_404() -> None:
    admin = FakeAdmin()
    with pytest.raises(ProblemError) as excinfo:
        await service(admin).build(POSTING_ID, USER_ID, guide_extraction_id=GUIDE_ID)
    assert excinfo.value.status == 404


async def test_only_chosen_guide_steps_become_tasks() -> None:
    admin = FakeAdmin()
    admin.guide = {
        "id": str(GUIDE_ID),
        "user_id": str(USER_ID),
        "doc_kind": "panduan",
        "result": {
            "title": "Panduan Kampus",
            "steps": [
                {
                    "title": "Langkah pertama",
                    "description": None,
                    "kind": "dokumen",
                    "lead_time_days": 6,
                    "documents": [],
                    "evidence": [{"quote": "pertama"}],
                },
                {
                    "title": "Langkah kedua",
                    "description": None,
                    "kind": "pelaporan",
                    "lead_time_days": 3,
                    "documents": [],
                    "evidence": [{"quote": "kedua"}],
                },
            ],
        },
    }
    result = await service(admin).build(
        POSTING_ID,
        USER_ID,
        guide_extraction_id=GUIDE_ID,
        guide_step_indexes=[1],
        regenerate=True,
    )
    guide = [task["title"] for task in result["tasks"] if task["source"] == "guide"]
    assert guide == ["Langkah kedua"]


async def test_unknown_job_type_is_422() -> None:
    admin = FakeAdmin()
    with pytest.raises(ProblemError) as excinfo:
        await service(admin).build(POSTING_ID, USER_ID, job_type="entah")
    assert excinfo.value.status == 422


async def test_job_type_override_changes_the_templates() -> None:
    admin = FakeAdmin()
    result = await service(admin).build(POSTING_ID, USER_ID, job_type="wajib_kuliah")
    keys = {task["template_key"] for task in result["tasks"]}
    assert {"surat_pengantar", "cek_ketentuan_kampus"} <= keys
    assert any(
        table == "postings" and values == {"job_type": "wajib_kuliah"}
        for table, _params, values in admin.updates
    )


async def test_undated_existing_tasks_are_ordered_chronologically_not_alphabetically() -> None:
    admin = FakeAdmin()
    admin.applications[0]["deadline"] = None
    # Simulate previously persisted rows with bad alphabetical sort_order
    admin.tasks = [
        {
            "id": "1",
            "application_id": str(APP_ID),
            "user_id": str(USER_ID),
            "title": "Kirim lamaran",
            "description": None,
            "due_date": None,
            "status": "todo",
            "source": "template",
            "template_key": "kirim_lamaran",
            "sort_order": 0,
        },
        {
            "id": "2",
            "application_id": str(APP_ID),
            "user_id": str(USER_ID),
            "title": "Rapikan CV",
            "description": None,
            "due_date": None,
            "status": "todo",
            "source": "template",
            "template_key": "siapkan_cv",
            "sort_order": 1,
        },
        {
            "id": "3",
            "application_id": str(APP_ID),
            "user_id": str(USER_ID),
            "title": "Cek ulang syarat lowongan",
            "description": None,
            "due_date": None,
            "status": "todo",
            "source": "template",
            "template_key": "cek_syarat",
            "sort_order": 2,
        },
    ]
    result = await service(admin).build(POSTING_ID, USER_ID)
    assert [t["template_key"] for t in result["tasks"]] == [
        "cek_syarat",
        "siapkan_cv",
        "kirim_lamaran",
    ]


async def test_guide_extraction_is_applied_even_when_regenerate_is_false() -> None:
    admin = FakeAdmin()
    await service(admin).build(POSTING_ID, USER_ID)
    admin.guide = {
        "id": str(GUIDE_ID),
        "user_id": str(USER_ID),
        "doc_kind": "panduan",
        "result": {
            "title": "Panduan Kampus",
            "steps": [
                {
                    "title": "Upload logbook mingguan",
                    "description": None,
                    "kind": "pelaporan",
                    "lead_time_days": 5,
                    "documents": [],
                    "evidence": [{"quote": "Upload logbook"}],
                }
            ],
        },
    }
    result = await service(admin).build(
        POSTING_ID,
        USER_ID,
        guide_extraction_id=GUIDE_ID,
        regenerate=False,
    )
    guide_titles = [t["title"] for t in result["tasks"] if t["source"] == "guide"]
    assert guide_titles == ["Upload logbook mingguan"]


async def test_regenerate_without_new_guide_preserves_existing_guide_tasks() -> None:
    admin = FakeAdmin()
    admin.guide = {
        "id": str(GUIDE_ID),
        "user_id": str(USER_ID),
        "doc_kind": "panduan",
        "result": {
            "title": "Panduan Kampus",
            "steps": [
                {
                    "title": "Minta persetujuan kaprodi",
                    "description": None,
                    "kind": "persetujuan",
                    "lead_time_days": 7,
                    "documents": [],
                    "evidence": [{"quote": "persetujuan kaprodi"}],
                }
            ],
        },
    }
    await service(admin).build(POSTING_ID, USER_ID, guide_extraction_id=GUIDE_ID)
    admin.guide = None
    result = await service(admin).build(
        POSTING_ID, USER_ID, job_type="wajib_kuliah", regenerate=True
    )
    guide_titles = [t["title"] for t in result["tasks"] if t["source"] == "guide"]
    assert guide_titles == ["Minta persetujuan kaprodi"]


def test_eligibility_from_run_round_trips() -> None:
    run = {
        "result": {
            "overall": "layak",
            "skill_score": 1.0,
            "engine_version": "e1",
            "criteria": [
                {
                    "criterion": "min_gpa",
                    "status": "pass",
                    "reason_code": "gpa_ok",
                    "requirement": "3.0",
                    "profile_value": "3.5",
                    "action_code": None,
                    "kind": "hard",
                }
            ],
            "skill_breakdown": [
                {"skill": "Excel", "weight": 0.5, "match": 1.0, "via": "exact"}
            ],
        }
    }
    parsed = eligibility_from_run(run)
    assert parsed.overall == "layak"
    assert parsed.criteria[0].status == "pass"
    assert parsed.skill_breakdown[0].skill == "Excel"


def test_step_keys_are_stable_and_readable() -> None:
    assert _step_key("Minta surat pengantar!", 0) == "minta_surat_pengantar_0"
    assert _step_key("  ", 2) == "langkah_2"
    assert _step_key("a" * 60, 1).endswith("_1")


def test_evaluate_matches_the_service_expectations() -> None:
    admin = FakeAdmin()
    requirements = JobRequirements.model_validate(posting_row()["requirements"])
    result = evaluate(
        __import__("app.eligibility_service", fromlist=["profile_from_row"]).profile_from_row(
            admin.profile
        ),
        requirements,
    )
    assert any(item.criterion == "document:portofolio" for item in result.criteria)


# ------------------------------------------------------------------- router


class FakePlanService:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []

    async def build(
        self, posting_id: uuid.UUID, user_id: uuid.UUID, **kwargs: Any
    ) -> dict[str, Any]:
        self.calls.append({"posting_id": posting_id, "user_id": user_id, **kwargs})
        return {
            "application_id": str(APP_ID),
            "posting_id": str(posting_id),
            "deadline": "2026-11-20",
            "tasks": [
                {
                    "id": str(uuid.uuid4()),
                    "title": "Rapikan CV",
                    "description": None,
                    "due_date": "2026-11-13",
                    "status": "todo",
                    "source": "template",
                    "template_key": "siapkan_cv",
                    "sort_order": 0,
                    "urgent": False,
                }
            ],
        }


def _app(principal: Principal, *, with_service: bool = True) -> tuple[FastAPI, Any]:
    app = FastAPI()
    register_exception_handlers(app)
    fake = FakePlanService()
    if with_service:
        app.state.plan_service = fake
    app.include_router(plan_router.router, prefix="/v1")

    def _principal(request: Request) -> Principal:
        request.state.principal = principal
        return principal

    app.dependency_overrides[current_user] = _principal
    return app, fake


def test_endpoint_returns_the_plan() -> None:
    app, fake = _app(Principal(kind="user", user_id=USER_ID))
    with TestClient(app) as client:
        response = client.post(
            f"/v1/postings/{POSTING_ID}/plan",
            json={"job_type": "mandiri", "guide_extraction_id": None, "regenerate": True},
        )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["application_id"] == str(APP_ID)
    assert body["tasks"][0]["template_key"] == "siapkan_cv"
    assert fake.calls[0]["job_type"] == "mandiri"
    assert fake.calls[0]["regenerate"] is True


def test_endpoint_accepts_an_empty_body() -> None:
    app, fake = _app(Principal(kind="user", user_id=USER_ID))
    with TestClient(app) as client:
        response = client.post(f"/v1/postings/{POSTING_ID}/plan")
    assert response.status_code == 200
    assert fake.calls[0]["job_type"] is None
    assert fake.calls[0]["regenerate"] is False


def test_endpoint_rejects_guests() -> None:
    app, fake = _app(Principal(kind="guest"))
    with TestClient(app) as client:
        response = client.post(f"/v1/postings/{POSTING_ID}/plan")
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"
    assert fake.calls == []


def test_endpoint_without_service_is_503() -> None:
    app, _ = _app(Principal(kind="user", user_id=USER_ID), with_service=False)
    with TestClient(app) as client:
        response = client.post(f"/v1/postings/{POSTING_ID}/plan")
    assert response.status_code == 503
    assert response.json()["code"] == "internal_error"


def test_endpoint_validates_the_job_type() -> None:
    app, _ = _app(Principal(kind="user", user_id=USER_ID))
    with TestClient(app) as client:
        response = client.post(
            f"/v1/postings/{POSTING_ID}/plan", json={"job_type": "entah"}
        )
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"
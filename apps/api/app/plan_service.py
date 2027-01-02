"""Plan service: ensure the application, generate tasks, persist them (docs/10 5.3)."""

from __future__ import annotations

import uuid
from datetime import date
from typing import Any

from internsync_ai.eligibility import EligibilityResult, evaluate
from internsync_ai.eligibility.types import CriterionResult, SkillBreakdown
from internsync_ai.guide import Guide
from internsync_ai.models import JobRequirements
from internsync_ai.plan import GuideStep, PlanPosting, PlanTask, generate
from internsync_ai.plan.templates import PlanTemplates, load_templates
from pydantic import ValidationError

from app.db import SupabaseAdmin, SupabaseError
from app.eligibility_service import profile_from_row
from app.errors import ProblemError

JOB_TYPES = {"mandiri", "wajib_kuliah", "program_resmi", "tidak_jelas"}
INACTIVE_REMOTE = ("source", "neq.user")


def eligibility_from_run(row: dict[str, Any]) -> EligibilityResult:
    result = dict(row.get("result") or {})
    return EligibilityResult(
        overall=result.get("overall", "perlu_verifikasi"),
        skill_score=float(result.get("skill_score") or 0.0),
        criteria=[CriterionResult(**item) for item in result.get("criteria", [])],
        skill_breakdown=[
            SkillBreakdown(**item) for item in result.get("skill_breakdown", [])
        ],
        engine_version=str(result.get("engine_version") or "e1"),
    )


def task_row(task: PlanTask, *, user_id: uuid.UUID, application_id: uuid.UUID) -> dict[str, Any]:
    return {
        "user_id": str(user_id),
        "application_id": str(application_id),
        "title": task.title,
        "description": task.description,
        "due_date": task.due_date.isoformat() if task.due_date else None,
        "source": task.source,
        "template_key": task.template_key,
        "sort_order": task.sort_order,
    }


def planned_task(row: dict[str, Any]) -> PlanTask:
    due = row.get("due_date")
    return PlanTask(
        title=str(row["title"]),
        description=row.get("description"),
        due_date=date.fromisoformat(str(due)) if due else None,
        status=str(row.get("status") or "todo"),  # type: ignore[arg-type]
        source=str(row.get("source") or "template"),  # type: ignore[arg-type]
        template_key=row.get("template_key"),
        sort_order=int(row.get("sort_order") or 0),
    )


class PlanService:
    def __init__(
        self,
        *,
        admin: SupabaseAdmin | None,
        templates: PlanTemplates | None = None,
    ) -> None:
        self._admin = admin
        self._templates = templates

    async def build(
        self,
        posting_id: uuid.UUID,
        user_id: uuid.UUID,
        *,
        job_type: str | None = None,
        guide_extraction_id: uuid.UUID | None = None,
        guide_step_indexes: list[int] | None = None,
        regenerate: bool = False,
    ) -> dict[str, Any]:
        if self._admin is None:
            raise ProblemError(
                503, "internal_error", "Service unavailable", "Penyimpanan belum siap."
            )
        if job_type is not None and job_type not in JOB_TYPES:
            raise ProblemError(
                422, "validation_error", "Validation error", "Jalur magang tidak dikenal."
            )

        posting = await self._admin.select_one(
            "postings",
            params={"id": f"eq.{posting_id}", "user_id": f"eq.{user_id}"},
        )
        if posting is None:
            raise ProblemError(404, "not_found", "Not found", "Lowongan tidak ditemukan.")

        posting_deadline = _date_or_none(posting.get("deadline"))
        chosen = job_type or str(posting.get("job_type") or "tidak_jelas")
        if chosen not in JOB_TYPES:
            chosen = "tidak_jelas"

        # Persist explicit job_type changes back to postings so refreshing /peta retains it.
        if job_type is not None and chosen != posting.get("job_type"):
            await self._admin.update(
                "postings",
                params={"id": f"eq.{posting_id}", "user_id": f"eq.{user_id}"},
                values={"job_type": chosen},
            )

        application = await self._ensure_application(
            posting_id, user_id, posting_deadline
        )
        # On explicit regenerate, trust application.deadline (including None when cleared)
        # so clearing a deadline on /peta does not resurrect the old posting.deadline (B-09).
        app_deadline = _date_or_none(application.get("deadline"))
        deadline = app_deadline if regenerate else (app_deadline or posting_deadline)
        application_id = uuid.UUID(str(application["id"]))
        existing_rows = await self._tasks(application_id, user_id)

        if (
            existing_rows
            and not regenerate
            and guide_extraction_id is None
            and job_type is None
        ):
            return self._payload(application, posting_id, existing_rows)

        eligibility = await self._eligibility(posting, user_id)
        guide_steps = await self._guide_steps(
            guide_extraction_id, user_id, guide_step_indexes
        )

        plan = generate(
            posting=PlanPosting(deadline=deadline, job_type=chosen),  # type: ignore[arg-type]
            eligibility=eligibility,
            templates=self._templates or load_templates(),
            guide_steps=guide_steps,
            existing=[planned_task(row) for row in existing_rows],
        )

        # Always preserve existing guide tasks when appending a second campus guide (B-16).
        await self._persist(
            application_id,
            user_id,
            plan,
            keep_existing_guide=True,
        )
        if guide_extraction_id is not None:
            # Langkah sudah menjadi tugas; teks panduan tidak perlu disimpan.
            await self._admin.delete(
                "extractions",
                params={"id": f"eq.{guide_extraction_id}", "user_id": f"eq.{user_id}"},
            )
        rows = await self._tasks(application_id, user_id)
        return self._payload(application, posting_id, rows)

    async def _ensure_application(
        self, posting_id: uuid.UUID, user_id: uuid.UUID, deadline: date | None
    ) -> dict[str, Any]:
        assert self._admin is not None
        found = await self._admin.select_one(
            "applications",
            params={
                "posting_id": f"eq.{posting_id}",
                "user_id": f"eq.{user_id}",
            },
        )
        if found is not None:
            if found.get("status") == "saved":
                patch: dict[str, Any] = {"status": "preparing"}
                if not found.get("deadline") and deadline is not None:
                    patch["deadline"] = deadline.isoformat()
                updated = await self._admin.update(
                    "applications",
                    params={"id": f"eq.{found['id']}", "user_id": f"eq.{user_id}"},
                    values=patch,
                )
                return updated[0] if updated else {**found, **patch}
            return found
        try:
            rows = await self._admin.insert(
                "applications",
                [
                    {
                        "user_id": str(user_id),
                        "posting_id": str(posting_id),
                        "status": "preparing",
                        "deadline": deadline.isoformat() if deadline else None,
                    }
                ],
            )
        except SupabaseError as exc:  # concurrent create hit the unique index
            again = await self._admin.select_one(
                "applications",
                params={
                    "posting_id": f"eq.{posting_id}",
                    "user_id": f"eq.{user_id}",
                },
            )
            if again is None:
                raise exc
            return again
        return rows[0]

    async def _tasks(
        self, application_id: uuid.UUID, user_id: uuid.UUID
    ) -> list[dict[str, Any]]:
        assert self._admin is not None
        return await self._admin.select(
            "tasks",
            params={
                "application_id": f"eq.{application_id}",
                "user_id": f"eq.{user_id}",
                "order": "sort_order.asc",
            },
        )

    async def _eligibility(
        self, posting: dict[str, Any], user_id: uuid.UUID
    ) -> EligibilityResult | None:
        """Latest recorded run wins; otherwise evaluate now (nothing is written)."""
        assert self._admin is not None
        row = await self._admin.select_one(
            "eligibility_runs",
            params={
                "posting_id": f"eq.{posting['id']}",
                "user_id": f"eq.{user_id}",
                "order": "created_at.desc",
            },
        )
        if row is not None:
            return eligibility_from_run(row)
        try:
            requirements = JobRequirements.model_validate(posting.get("requirements"))
        except ValidationError:
            return None
        profile_row = await self._admin.select_one(
            "profiles", params={"user_id": f"eq.{user_id}"}
        )
        return evaluate(profile_from_row(profile_row), requirements)

    async def _guide_steps(
        self,
        guide_extraction_id: uuid.UUID | None,
        user_id: uuid.UUID,
        indexes: list[int] | None = None,
    ) -> list[GuideStep]:
        if guide_extraction_id is None:
            return []
        assert self._admin is not None
        row = await self._admin.select_one(
            "extractions",
            params={
                "id": f"eq.{guide_extraction_id}",
                "user_id": f"eq.{user_id}",
                "doc_kind": "eq.panduan",
            },
        )
        if row is None:
            raise ProblemError(
                404, "not_found", "Not found", "Panduan tidak ditemukan."
            )
        try:
            guide = Guide.model_validate(row.get("result"))
        except ValidationError as exc:
            raise ProblemError(
                422,
                "validation_error",
                "Validation error",
                "Hasil panduan tidak valid.",
            ) from exc
        wanted = None if indexes is None else set(indexes)
        return [
            GuideStep(
                key=_step_key(step.title, index),
                title=step.title,
                description=step.description,
                lead_time_days=step.lead_time_days,
            )
            for index, step in enumerate(guide.steps)
            if wanted is None or index in wanted
        ]

    async def _persist(
        self,
        application_id: uuid.UUID,
        user_id: uuid.UUID,
        plan: list[PlanTask],
        *,
        keep_existing_guide: bool = False,
    ) -> None:
        """Replace generated rows that are gone; user, done, and preserved guide rows stay."""
        assert self._admin is not None
        generated = [
            task
            for task in plan
            if task.template_key and task.source != "user" and task.status == "todo"
        ]
        keys = [str(task.template_key) for task in generated]

        params = {
            "application_id": f"eq.{application_id}",
            "user_id": f"eq.{user_id}",
            "source": "not.in.(user,guide)" if keep_existing_guide else "neq.user",
            "status": "neq.done",
        }
        if keys:
            joined = ",".join(keys)
            params["or"] = f"(template_key.is.null,template_key.not.in.({joined}))"
        await self._admin.delete("tasks", params=params)

        if not generated:
            return
        await self._admin.upsert(
            "tasks",
            [
                task_row(task, user_id=user_id, application_id=application_id)
                for task in generated
            ],
            on_conflict="application_id,template_key",
        )

    def _lead_time_map(self) -> dict[str, int]:
        table = self._templates or load_templates()
        mapping: dict[str, int] = {}
        for tpl in table.common:
            if tpl.lead_time_days is not None:
                mapping[tpl.key] = tpl.lead_time_days
        for items in table.by_job_type.values():
            for tpl in items:
                if tpl.lead_time_days is not None:
                    mapping.setdefault(tpl.key, tpl.lead_time_days)
        for key, tpl in table.gap_actions.items():
            if tpl.lead_time_days is not None:
                mapping[key] = tpl.lead_time_days
        return mapping

    def _payload(
        self,
        application: dict[str, Any],
        posting_id: uuid.UUID,
        rows: list[dict[str, Any]],
    ) -> dict[str, Any]:
        today = date.today()
        lead_times = self._lead_time_map()

        def _row_sort_key(row: dict[str, Any]) -> tuple[bool, bool, str, int, int, str]:
            key = str(row.get("template_key") or "")
            lead = lead_times.get(key)
            lead_rank = -lead if lead is not None else 1_000_000
            return (
                row.get("source") != "user",
                not row.get("due_date"),
                str(row.get("due_date") or "9999-12-31"),
                lead_rank,
                int(row.get("sort_order") or 0),
                str(row.get("title") or ""),
            )

        ordered = sorted(rows, key=_row_sort_key)
        return {
            "application_id": str(application["id"]),
            "posting_id": str(posting_id),
            "deadline": application.get("deadline"),
            "tasks": [
                {
                    "id": str(row["id"]),
                    "title": row["title"],
                    "description": row.get("description"),
                    "due_date": row.get("due_date"),
                    "status": row.get("status") or "todo",
                    "source": row.get("source") or "template",
                    "template_key": row.get("template_key"),
                    "sort_order": index,
                    "urgent": (row.get("status") or "todo") != "done"
                    and _is_urgent(row.get("due_date"), today),
                }
                for index, row in enumerate(ordered)
            ],
        }


def _step_key(title: str, index: int) -> str:
    slug = "".join(char if char.isalnum() else "_" for char in title.lower())
    slug = "_".join(part for part in slug.split("_") if part)[:40]
    return f"{slug or 'langkah'}_{index}"


def _date_or_none(value: Any) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def _is_urgent(due: Any, today: date) -> bool:
    parsed = _date_or_none(due)
    if parsed is None:
        return False
    return (parsed - today).days < 3
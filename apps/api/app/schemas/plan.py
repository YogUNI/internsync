"""Schemas for the preparation plan (docs/05 §3)."""

from __future__ import annotations

from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

JobType = Literal["mandiri", "wajib_kuliah", "program_resmi", "tidak_jelas"]


class PlanRequest(BaseModel):
    job_type: JobType | None = None
    guide_extraction_id: UUID | None = None
    guide_step_indexes: list[int] | None = None
    regenerate: bool = False


class TaskOut(BaseModel):
    id: UUID
    title: str
    description: str | None = None
    due_date: date | None = None
    status: Literal["todo", "doing", "done"]
    source: Literal["template", "gap", "guide", "user"]
    template_key: str | None = None
    sort_order: int
    urgent: bool


class PlanOut(BaseModel):
    application_id: UUID
    posting_id: UUID
    deadline: date | None = None
    tasks: list[TaskOut]
"""Types for the preparation-plan generator (docs/03 §6)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Literal

TaskStatus = Literal["todo", "doing", "done"]
TaskSource = Literal["template", "gap", "guide", "user"]
JobType = Literal["mandiri", "wajib_kuliah", "program_resmi", "tidak_jelas"]


@dataclass(frozen=True)
class PlanPosting:
    """Only what the plan needs from a confirmed posting."""

    deadline: date | None = None
    job_type: JobType = "tidak_jelas"


@dataclass(frozen=True)
class TemplateTask:
    key: str
    title: str
    description: str | None = None
    lead_time_days: int | None = None


@dataclass(frozen=True)
class GuideStep:
    """A step the user pasted from their campus guide (optional input)."""

    key: str
    title: str
    description: str | None = None
    lead_time_days: int | None = None


@dataclass(frozen=True)
class PlanTask:
    title: str
    description: str | None
    due_date: date | None
    status: TaskStatus
    source: TaskSource
    template_key: str | None
    sort_order: int
    urgent: bool = False
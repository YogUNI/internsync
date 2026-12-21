"""Loads `schema/plan_templates.yaml` (docs/03 §6)."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml  # type: ignore[import-untyped]

from .types import JobType, TemplateTask

ROOT = Path(__file__).resolve().parents[5]


@dataclass(frozen=True)
class PlanTemplates:
    common: tuple[TemplateTask, ...]
    by_job_type: dict[str, tuple[TemplateTask, ...]]
    gap_actions: dict[str, TemplateTask]
    urgent_within_days: int
    version: int = 1

    def for_job_type(self, job_type: JobType | str) -> tuple[TemplateTask, ...]:
        """`common` first, then the job-type specific block."""
        extra = self.by_job_type.get(str(job_type), ())
        return self.common + extra


def _task(raw: dict[str, Any]) -> TemplateTask:
    return TemplateTask(
        key=str(raw["key"]),
        title=str(raw["title"]),
        description=raw.get("description"),
        lead_time_days=(
            int(raw["lead_time_days"]) if raw.get("lead_time_days") is not None else None
        ),
    )


def load_templates(path: Path | None = None) -> PlanTemplates:
    source = path or ROOT / "schema" / "plan_templates.yaml"
    data: Any = yaml.safe_load(source.read_text(encoding="utf-8"))
    templates = data.get("templates") or {}
    common = tuple(_task(item) for item in templates.get("common") or [])
    by_job_type = {
        str(job_type): tuple(_task(item) for item in items or [])
        for job_type, items in templates.items()
        if job_type != "common"
    }
    gap_actions = {
        str(key): _task({**value, "key": key})
        for key, value in (data.get("gap_actions") or {}).items()
    }
    return PlanTemplates(
        common=common,
        by_job_type=by_job_type,
        gap_actions=gap_actions,
        urgent_within_days=int(data.get("urgent_within_days", 3)),
        version=int(data.get("version", 1)),
    )
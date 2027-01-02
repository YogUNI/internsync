"""Preparation-plan generator: templates + gaps + guide steps (docs/03 §6, docs/22 Step 3)."""

from __future__ import annotations

from datetime import date, timedelta

from ..eligibility.types import EligibilityResult
from .templates import PlanTemplates, load_templates
from .types import GuideStep, PlanPosting, PlanTask, TemplateTask


def _due(deadline: date | None, lead_time_days: int | None) -> date | None:
    if deadline is None or lead_time_days is None:
        return None
    return deadline - timedelta(days=lead_time_days)


def _is_urgent(
    due: date | None, today: date, within_days: int, *, status: str = "todo"
) -> bool:
    if status == "done":
        return False
    return due is not None and due < today + timedelta(days=within_days)


def _from_template(
    template: TemplateTask,
    *,
    source: str,
    deadline: date | None,
    today: date,
    urgent_within_days: int,
    key_prefix: str = "",
) -> PlanTask:
    due = _due(deadline, template.lead_time_days)
    return PlanTask(
        title=template.title,
        description=template.description,
        due_date=due,
        status="todo",
        source=source,  # type: ignore[arg-type]
        template_key=f"{key_prefix}{template.key}",
        sort_order=0,
        urgent=_is_urgent(due, today, urgent_within_days),
    )


def _lead_time_index(
    table: PlanTemplates,
    job_type: str,
    guide_steps: list[GuideStep] | None,
) -> dict[str, int]:
    """Map template_key -> lead_time_days so undated plans preserve workflow order."""
    index: dict[str, int] = {}
    for tpl in table.for_job_type(job_type):
        if tpl.lead_time_days is not None:
            index[tpl.key] = tpl.lead_time_days
    for key, tpl in table.gap_actions.items():
        if tpl.lead_time_days is not None:
            index[key] = tpl.lead_time_days
    for step in guide_steps or []:
        if step.lead_time_days is not None:
            index[f"guide:{step.key}"] = step.lead_time_days
    return index


def generate(
    *,
    posting: PlanPosting,
    eligibility: EligibilityResult | None,
    templates: PlanTemplates | None = None,
    guide_steps: list[GuideStep] | None = None,
    user_tasks: list[PlanTask] | None = None,
    existing: list[PlanTask] | None = None,
    today: date | None = None,
) -> list[PlanTask]:
    """Build the plan for one application.

    `existing` is the current `tasks` rows for the application. Rows the user
    created (`source='user'`) and rows already `done` are kept as they are, so
    regenerating never loses work or resets progress. Every generated row is
    unique per `template_key`.
    """
    table = templates or load_templates()
    day = today or date.today()
    kept: dict[str, PlanTask] = {}
    for task in [*(existing or []), *(user_tasks or [])]:
        if task.source in ("user", "guide") or task.status == "done":
            key = task.template_key or f"{task.source}:{task.title}"
            kept[key] = task

    candidates: list[PlanTask] = []

    for template in table.for_job_type(posting.job_type):
        candidates.append(
            _from_template(
                template,
                source="template",
                deadline=posting.deadline,
                today=day,
                urgent_within_days=table.urgent_within_days,
            )
        )

    for criterion in (eligibility.criteria if eligibility else []):
        if criterion.status != "fail":
            continue
        gap = table.gap_actions.get(criterion.criterion)
        if gap is None:
            continue
        candidates.append(
            _from_template(
                gap,
                source="gap",
                deadline=posting.deadline,
                today=day,
                urgent_within_days=table.urgent_within_days,
            )
        )

    for step in guide_steps or []:
        candidates.append(
            _from_template(
                TemplateTask(
                    key=step.key,
                    title=step.title,
                    description=step.description,
                    lead_time_days=step.lead_time_days,
                ),
                source="guide",
                deadline=posting.deadline,
                today=day,
                urgent_within_days=table.urgent_within_days,
                key_prefix="guide:",
            )
        )

    # Avoid duplicate semantic tasks when gap_actions already covers CV / surat pengantar.
    gap_keys = {task.template_key for task in candidates if task.source == "gap"}
    superseded_templates: set[str] = set()
    if "document:cv" in gap_keys:
        superseded_templates.add("siapkan_cv")
    if "document:surat_pengantar" in gap_keys:
        superseded_templates.add("surat_pengantar")

    merged: dict[str, PlanTask] = {}
    for task in candidates:
        key = task.template_key or task.title
        if task.source == "template" and key in superseded_templates:
            continue
        if key in merged:
            continue
        merged[key] = kept.get(key, task)

    for key, task in kept.items():
        merged.setdefault(key, task)

    lead_times = _lead_time_index(table, posting.job_type, guide_steps)

    def _sort_key(task: PlanTask) -> tuple[bool, bool, date, int, int, str]:
        lead = lead_times.get(task.template_key or "")
        # Larger lead_time_days runs earlier (e.g. cek_syarat 14 -> kirim_lamaran 1).
        # Tasks without lead_time_days sort after known workflow steps.
        lead_rank = -lead if lead is not None else 1_000_000
        return (
            task.source != "user",
            task.due_date is None,
            task.due_date or date.max,
            lead_rank,
            task.sort_order,
            task.title,
        )

    ordered = sorted(merged.values(), key=_sort_key)
    return [
        PlanTask(
            title=task.title,
            description=task.description,
            due_date=task.due_date,
            status=task.status,
            source=task.source,
            template_key=task.template_key,
            sort_order=index,
            urgent=_is_urgent(
                task.due_date, day, table.urgent_within_days, status=task.status
            ),
        )
        for index, task in enumerate(ordered)
    ]

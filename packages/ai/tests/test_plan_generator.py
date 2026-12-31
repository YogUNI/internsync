"""Tests for the preparation-plan generator (docs/10 5.1)."""

from __future__ import annotations

from datetime import date

import pytest

from internsync_ai.eligibility import EligibilityResult
from internsync_ai.eligibility.types import CriterionResult
from internsync_ai.plan import (
    GuideStep,
    PlanPosting,
    PlanTask,
    generate,
    load_templates,
)

TODAY = date(2026, 11, 1)
DEADLINE = date(2026, 11, 20)


def eligibility(*criteria: CriterionResult) -> EligibilityResult:
    return EligibilityResult(
        overall="belum_layak",
        skill_score=0.5,
        criteria=list(criteria),
        skill_breakdown=[],
    )


def fail(criterion: str) -> CriterionResult:
    return CriterionResult(criterion, "fail", "doc_missing", action_code="make_cv")


def titles(tasks: list[PlanTask]) -> list[str]:
    return [task.title for task in tasks]


def test_due_date_is_deadline_minus_lead_time() -> None:
    templates = load_templates()
    plan = generate(
        posting=PlanPosting(deadline=DEADLINE, job_type="tidak_jelas"),
        eligibility=eligibility(fail("document:cv")),
        templates=templates,
        today=TODAY,
    )
    cv = next(task for task in plan if task.template_key == "document:cv")
    assert cv.due_date == date(2026, 11, 12)  # 20 Nov - 8 hari
    assert cv.source == "gap"
    assert cv.title == "Susun CV"


def test_no_deadline_means_no_due_date_but_preserves_logical_workflow_order() -> None:
    plan = generate(
        posting=PlanPosting(deadline=None, job_type="tidak_jelas"),
        eligibility=None,
        templates=load_templates(),
        today=TODAY,
    )
    assert plan
    assert all(task.due_date is None for task in plan)
    assert all(task.urgent is False for task in plan)
    # Even without a deadline, "Kirim lamaran" must stay last, never #2 alphabetically.
    assert [task.template_key for task in plan] == [
        "cek_syarat",
        "perbarui_profil",
        "siapkan_cv",
        "surat_lamaran",
        "kirim_lamaran",
    ]


def test_common_tasks_always_present_and_ordered_by_due_date() -> None:
    plan = generate(
        posting=PlanPosting(deadline=DEADLINE, job_type="tidak_jelas"),
        eligibility=None,
        templates=load_templates(),
        today=TODAY,
    )
    keys = [task.template_key for task in plan]
    assert keys == ["cek_syarat", "perbarui_profil", "siapkan_cv", "surat_lamaran", "kirim_lamaran"]
    due = [task.due_date for task in plan]
    assert due == sorted(due)  # type: ignore[type-var]
    assert due[0] == date(2026, 11, 6)  # 20 - 14
    assert due[-1] == date(2026, 11, 19)  # 20 - 1


def test_job_type_adds_its_own_tasks() -> None:
    templates = load_templates()
    plan = generate(
        posting=PlanPosting(deadline=DEADLINE, job_type="wajib_kuliah"),
        eligibility=None,
        templates=templates,
        today=TODAY,
    )
    keys = {task.template_key for task in plan}
    assert {"cek_ketentuan_kampus", "surat_pengantar"} <= keys

    mandiri = generate(
        posting=PlanPosting(deadline=DEADLINE, job_type="mandiri"),
        eligibility=None,
        templates=templates,
        today=TODAY,
    )
    assert "cek_ketentuan_kampus" in {task.template_key for task in mandiri}
    assert "surat_pengantar" not in {task.template_key for task in mandiri}


def test_gap_tasks_only_for_failures_with_a_mapping() -> None:
    plan = generate(
        posting=PlanPosting(deadline=DEADLINE),
        eligibility=eligibility(
            fail("document:portofolio"),
            fail("min_gpa"),
            CriterionResult("min_semester", "pass", "semester_ok"),
        ),
        templates=load_templates(),
        today=TODAY,
    )
    gap = [task for task in plan if task.source == "gap"]
    assert [task.template_key for task in gap] == ["document:portofolio"]
    assert gap[0].due_date == date(2026, 11, 10)  # 20 - 10


def test_guide_steps_become_tasks_with_optional_dates() -> None:
    plan = generate(
        posting=PlanPosting(deadline=DEADLINE),
        eligibility=None,
        templates=load_templates(),
        guide_steps=[
            GuideStep(
                key="minta_tanda_tangan",
                title="Minta tanda tangan kaprodi",
                lead_time_days=6,
            ),
            GuideStep(key="unggah_siakad", title="Unggah berkas di SIAKAD"),
        ],
        today=TODAY,
    )
    guide = {task.template_key: task for task in plan if task.source == "guide"}
    assert guide["guide:minta_tanda_tangan"].due_date == date(2026, 11, 14)
    assert guide["guide:minta_tanda_tangan"].title == "Minta tanda tangan kaprodi"
    assert guide["guide:unggah_siakad"].due_date is None


def test_urgent_flag_uses_the_three_day_window() -> None:
    plan = generate(
        posting=PlanPosting(deadline=date(2026, 11, 4)),
        eligibility=None,
        templates=load_templates(),
        today=TODAY,
    )
    # 4 Nov - 14 = 21 Oct (lewat), 4 Nov - 1 = 3 Nov (mendesak, < 4 Nov)
    assert all(task.urgent for task in plan)
    assert all(task.due_date is not None and task.due_date < date(2026, 11, 4) for task in plan)

    far = generate(
        posting=PlanPosting(deadline=DEADLINE),
        eligibility=None,
        templates=load_templates(),
        today=TODAY,
    )
    assert not any(task.urgent for task in far)


def test_user_tasks_are_kept_first() -> None:
    mine = PlanTask(
        title="Tanya dosen pembimbing",
        description=None,
        due_date=date(2026, 11, 5),
        status="todo",
        source="user",
        template_key=None,
        sort_order=0,
    )
    plan = generate(
        posting=PlanPosting(deadline=DEADLINE),
        eligibility=None,
        templates=load_templates(),
        user_tasks=[mine],
        today=TODAY,
    )
    assert plan[0].source == "user"
    assert plan[0].title == "Tanya dosen pembimbing"
    assert [task.sort_order for task in plan] == list(range(len(plan)))


def test_regeneration_is_idempotent_and_keeps_done_tasks() -> None:
    templates = load_templates()
    first = generate(
        posting=PlanPosting(deadline=DEADLINE, job_type="mandiri"),
        eligibility=eligibility(fail("document:portofolio")),
        templates=templates,
        today=TODAY,
    )
    done = [
        PlanTask(
            title=task.title,
            description=task.description,
            due_date=task.due_date,
            status="done" if task.template_key == "siapkan_cv" else task.status,
            source=task.source,
            template_key=task.template_key,
            sort_order=task.sort_order,
        )
        for task in first
    ]

    second = generate(
        posting=PlanPosting(deadline=DEADLINE, job_type="mandiri"),
        eligibility=eligibility(fail("document:portofolio")),
        templates=templates,
        existing=done,
        today=TODAY,
    )

    assert [task.template_key for task in second] == [
        task.template_key for task in first
    ]
    cv = next(task for task in second if task.template_key == "siapkan_cv")
    assert cv.status == "done"  # tidak direset
    assert len(second) == len(first)
    assert len({task.template_key for task in second}) == len(second)


def test_done_gap_task_is_not_recreated_when_the_gap_is_fixed() -> None:
    templates = load_templates()
    plan = generate(
        posting=PlanPosting(deadline=DEADLINE),
        eligibility=eligibility(),
        templates=templates,
        existing=[
            PlanTask(
                title="Susun portofolio",
                description=None,
                due_date=date(2026, 11, 10),
                status="done",
                source="gap",
                template_key="document:portofolio",
                sort_order=0,
            )
        ],
        today=TODAY,
    )
    assert "document:portofolio" in {task.template_key for task in plan}
    portfolio = next(
        task for task in plan if task.template_key == "document:portofolio"
    )
    assert portfolio.status == "done"


def test_guide_and_gap_do_not_duplicate_existing_keys() -> None:
    plan = generate(
        posting=PlanPosting(deadline=DEADLINE),
        eligibility=eligibility(fail("document:cv")),
        templates=load_templates(),
        guide_steps=[GuideStep(key="cv", title="Minta review CV dari kakak tingkat")],
        today=TODAY,
    )
    keys = [task.template_key for task in plan]
    assert len(keys) == len(set(keys))


def test_tasks_without_dates_sort_last() -> None:
    plan = generate(
        posting=PlanPosting(deadline=DEADLINE),
        eligibility=None,
        templates=load_templates(),
        guide_steps=[GuideStep(key="tanpa_tanggal", title="Tanya kampus soal konversi SKS")],
        today=TODAY,
    )
    assert plan[-1].template_key == "guide:tanpa_tanggal"
    assert plan[-1].due_date is None


@pytest.mark.parametrize("job_type", ["mandiri", "wajib_kuliah", "program_resmi", "tidak_jelas"])
def test_every_job_type_produces_common_tasks(job_type: str) -> None:
    plan = generate(
        posting=PlanPosting(deadline=DEADLINE, job_type=job_type),  # type: ignore[arg-type]
        eligibility=None,
        templates=load_templates(),
        today=TODAY,
    )
    assert {"cek_syarat", "kirim_lamaran"} <= {task.template_key for task in plan}
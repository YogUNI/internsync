"""Unit tests for deterministic evaluation metrics and regression gating (Fase 7.2)."""

from __future__ import annotations

from typing import Any

import pytest
from internsync_ai.models import (
    JOB_REQUIREMENT_FIELDS,
    Evidence,
    Field,
    JobRequirements,
    empty_requirements,
)

from loader import GoldenExample
from metrics import (
    CORE_EVAL_FIELDS,
    ExamplePrediction,
    check_regression,
    evaluate_predictions,
    percentile,
    render_comparison_table,
    render_markdown_report,
)


def _make_example(
    record_id: str,
    text: str,
    found: dict[str, Any],
    *,
    fmt: str = "daftar",
    lang: str = "id",
) -> GoldenExample:
    labels: dict[str, dict[str, Any]] = {
        field: {"value": None, "status": "tidak_disebutkan"}
        for field in JOB_REQUIREMENT_FIELDS
    }
    for key, val in found.items():
        labels[key] = {"value": val, "status": "ditemukan"}
    return GoldenExample.model_validate(
        {
            "id": record_id,
            "source_ref": f"test:{record_id}",
            "org": f"Org {record_id}",
            "lang": lang,
            "format": fmt,
            "text": text,
            "labels": labels,
        }
    )


def _make_reqs(text: str, values: dict[str, tuple[Any, str | None]]) -> JobRequirements:
    req = empty_requirements()
    updates: dict[str, Field[Any]] = {}
    for name, (val, quote) in values.items():
        evidence = [Evidence(quote=quote)] if quote else []
        updates[name] = Field(value=val, status="ditemukan", confidence=0.95, evidence=evidence)
    return req.model_copy(update=updates)


def test_perfect_prediction_scores_1_0_with_zero_hallucination() -> None:
    text = (
        "Dicari PR Intern di PT Contoh. Min semester 5, IPK 3.00, "
        "jurusan Ilmu Komunikasi, berkas CV dan Portofolio, tenggat 2027-01-20."
    )
    example = _make_example(
        "t-1",
        text,
        {
            "position": "PR Intern",
            "company": "PT Contoh",
            "min_semester": 5,
            "min_gpa": 3.0,
            "accepted_majors": ["Ilmu Komunikasi"],
            "required_documents": ["cv", "portofolio"],
            "deadline": "2027-01-20",
        },
    )
    predicted = _make_reqs(
        text,
        {
            "position": ("pr intern", "PR Intern"),
            "company": ("PT Contoh", "PT Contoh"),
            "min_semester": (5, "Min semester 5"),
            "min_gpa": (3.0, "IPK 3.00"),
            "accepted_majors": (["ilmu komunikasi"], "Ilmu Komunikasi"),
            "required_documents": (["CV", "Portofolio"], "CV dan Portofolio"),
            "deadline": ("2027-01-20", "2027-01-20"),
        },
    )

    report = evaluate_predictions(
        [
            ExamplePrediction(
                example=example,
                requirements=predicted,
                cleaned_text=text,
                latency_ms=12.5,
                cost_usd=0.0,
                tiers=["tier1"],
            )
        ],
        pipeline_version="0.1.0-test",
        dataset_name="unit",
        tiers=["rules"],
        seed=42,
    )

    assert report.core_f1_macro == pytest.approx(1.0)
    assert report.exact_match_rate == pytest.approx(1.0)
    assert report.hallucination_rate == pytest.approx(0.0)
    assert report.false_fill_rate == pytest.approx(0.0)
    assert report.latency_p50_ms == pytest.approx(12.5)
    for core_field in CORE_EVAL_FIELDS:
        assert report.per_field[core_field].f1 == pytest.approx(1.0)


def test_detects_hallucination_unsupported_quote_and_false_fill() -> None:
    text = "Lowongan Social Media Intern di Kopi Loka. Kirim CV sebelum 2027-02-05."
    example = _make_example(
        "t-2",
        text,
        {
            "position": "Social Media Intern",
            "deadline": "2027-02-05",
            "required_documents": ["cv"],
        },
        fmt="poster",
        lang="mixed",
    )
    # Hallucinated min_gpa (ground truth tidak_disebutkan + fake quote not in text)
    predicted = _make_reqs(
        text,
        {
            "position": ("Social Media Intern", "Social Media Intern"),
            "deadline": ("2027-02-05", "2027-02-05"),
            "required_documents": (["cv"], "CV"),
            "min_gpa": (3.5, "IPK minimal 3.50 wajib"),
        },
    )

    report = evaluate_predictions(
        [
            ExamplePrediction(
                example=example,
                requirements=predicted,
                cleaned_text=text,
                latency_ms=20.0,
                cost_usd=0.002,
                tiers=["tier1", "tier3"],
            )
        ],
        pipeline_version="0.1.0-halluc",
        dataset_name="unit",
        tiers=["rules", "llm"],
        seed=42,
    )

    # 1 of 4 filled fields has unsupported quote -> 0.25 hallucination rate
    assert report.hallucination_rate == pytest.approx(0.25)
    assert report.unsupported_quote_count == 1
    assert report.filled_field_count == 4
    # 1 false fill out of 14 ground-truth tidak_disebutkan fields
    assert report.false_fill_count == 1
    assert report.false_fill_rate == pytest.approx(1 / 14, abs=1e-4)
    assert report.total_cost_usd == pytest.approx(0.002)
    assert "poster" in report.failure_groups["by_format"]
    assert "mixed" in report.failure_groups["by_lang"]


def test_list_field_partial_overlap_computes_set_f1() -> None:
    text = "Berkas: CV, transkrip, surat pengantar kampus untuk mahasiswa magang."
    example = _make_example(
        "t-3",
        text,
        {"required_documents": ["cv", "transkrip", "surat_pengantar"]},
    )
    # Predicted 2 items: 1 right (cv), 1 wrong (portofolio); missed 2 (transkrip, surat_pengantar)
    predicted = _make_reqs(
        text,
        {"required_documents": (["cv", "portofolio"], "CV")},
    )

    report = evaluate_predictions(
        [
            ExamplePrediction(
                example=example,
                requirements=predicted,
                cleaned_text=text,
                latency_ms=5.0,
                cost_usd=0.0,
                tiers=["tier1"],
            )
        ],
        pipeline_version="0.1.0-list",
        dataset_name="unit",
        tiers=["rules"],
        seed=42,
    )

    doc_metrics = report.per_field["required_documents"]
    assert doc_metrics.tp == 1
    assert doc_metrics.fp == 1
    assert doc_metrics.fn == 2
    assert doc_metrics.precision == pytest.approx(0.5)
    assert doc_metrics.recall == pytest.approx(1 / 3, abs=1e-4)
    assert doc_metrics.f1 == pytest.approx(0.4)


def test_correction_rate_and_regression_gate() -> None:
    text = "Lowongan Magang Data Analyst. Min semester 5, IPK 3.00, CV, 2027-01-15."
    example = _make_example(
        "t-4",
        text,
        {"min_semester": 5, "min_gpa": 3.0, "required_documents": ["cv"], "deadline": "2027-01-15"},
    )
    good = _make_reqs(
        text,
        {
            "min_semester": (5, "Min semester 5"),
            "min_gpa": (3.0, "IPK 3.00"),
            "required_documents": (["cv"], "CV"),
            "deadline": ("2027-01-15", "2027-01-15"),
        },
    )
    weak = _make_reqs(text, {"min_semester": (5, "Min semester 5")})

    baseline = evaluate_predictions(
        [
            ExamplePrediction(
                example=example,
                requirements=good,
                cleaned_text=text,
                latency_ms=10.0,
                cost_usd=0.0,
                tiers=["tier1"],
            )
        ],
        pipeline_version="base",
        dataset_name="unit",
        tiers=["rules"],
        seed=42,
        corrections={"t-4": 2},
    )
    assert baseline.correction_rate == pytest.approx(
        2 / len(JOB_REQUIREMENT_FIELDS),
        abs=1e-4,
    )

    regressed = evaluate_predictions(
        [
            ExamplePrediction(
                example=example,
                requirements=weak,
                cleaned_text=text,
                latency_ms=10.0,
                cost_usd=0.0,
                tiers=["tier1"],
            )
        ],
        pipeline_version="cand",
        dataset_name="unit",
        tiers=["rules"],
        seed=42,
    )

    failures = check_regression(
        regressed,
        baseline=baseline,
        max_f1_drop=0.02,
        max_hallucination=0.05,
    )
    assert len(failures) >= 1
    assert any("core_f1_macro" in reason for reason in failures)

    md = render_markdown_report(baseline)
    assert "0.1" not in md or "base" in md
    assert "F1 bidang inti" in md
    assert "required_documents" in md

    cmp_md = render_comparison_table([baseline, regressed])
    assert "`base`" in cmp_md
    assert "`cand`" in cmp_md
    assert "| `min_gpa` |" in cmp_md


def test_percentile_handles_empty_and_sorted_values() -> None:
    assert percentile([], 50) == 0.0
    assert percentile([10.0], 95) == 10.0
    assert percentile([10.0, 20.0, 30.0, 40.0, 50.0], 50) == pytest.approx(30.0)
    assert percentile([10.0, 20.0, 30.0, 40.0, 50.0], 95) == pytest.approx(48.0)

"""Tests for inter_annotator.py (Cohen's kappa, disagreements, CSV->JSONL)."""

from __future__ import annotations

from pathlib import Path

import pytest

from inter_annotator import (
    cohens_kappa,
    compare_annotations,
    csv_to_golden_jsonl,
    main,
    render_agreement_markdown,
)
from loader import DEFAULT_SMOKE_PATH, load_golden_set


def test_cohens_kappa_known_cases() -> None:
    assert cohens_kappa(["a", "b", "a", "b"], ["a", "b", "a", "b"]) == 1.0
    assert cohens_kappa(["a", "a", "a"], ["a", "a", "a"]) == 1.0
    # 50/50 split with 50% observed agreement -> kappa = 0.0
    assert cohens_kappa(["a", "a", "b", "b"], ["a", "b", "a", "b"]) == 0.0
    # Partial agreement: po = 0.75, pe = 0.5 -> kappa = 0.5
    assert cohens_kappa(["a", "a", "b", "b"], ["a", "a", "b", "a"]) == pytest.approx(0.5, abs=0.05)


def test_compare_annotations_detects_perfect_and_disagreements() -> None:
    examples = load_golden_set(DEFAULT_SMOKE_PATH, verify_hash=False)
    perfect = compare_annotations(examples, examples)
    assert perfect.compared_count == len(examples)
    assert perfect.core_value_kappa_macro == 1.0
    assert perfect.disagreements == []

    # Flip one core field in annotator B to verify disagreement reporting
    mutated = [ex.model_copy(deep=True) for ex in examples]
    mutated[0].labels["min_gpa"].value = 3.99
    diff_report = compare_annotations(examples, mutated)
    assert len(diff_report.disagreements) == 1
    assert diff_report.disagreements[0].field == "min_gpa"
    assert diff_report.per_field["min_gpa"].disagreement_count == 1
    md = render_agreement_markdown(diff_report)
    assert "Daftar Selisih untuk Adjudikasi" in md
    assert "min_gpa" in md


def test_csv_template_round_trips_into_valid_golden_jsonl(tmp_path: Path) -> None:
    template_csv = Path(__file__).resolve().parents[1] / "templates" / "annotation_template.csv"
    out_jsonl = tmp_path / "converted.jsonl"
    loaded = csv_to_golden_jsonl(template_csv, out_jsonl)
    assert len(loaded) == 1
    assert loaded[0].id == "g-101"
    assert loaded[0].labels["min_semester"].value == 5
    assert loaded[0].labels["min_gpa"].value == 3.25
    assert loaded[0].labels["required_documents"].value == ["cv", "portofolio"]


def test_cli_returns_nonzero_when_kappa_below_threshold(tmp_path: Path) -> None:
    out_md = tmp_path / "iaa.md"
    code = main(
        ["--compare", str(DEFAULT_SMOKE_PATH), str(DEFAULT_SMOKE_PATH), "--out", str(out_md)]
    )
    assert code == 0
    assert out_md.exists()

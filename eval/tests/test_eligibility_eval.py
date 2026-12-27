"""Tests for eligibility_eval.py (deterministic engine vs 2 human experts)."""

from __future__ import annotations

from pathlib import Path

from eligibility_eval import (
    evaluate_against_experts,
    load_expert_pairs,
    render_eligibility_eval_markdown,
)

TEMPLATE_PATH = (
    Path(__file__).resolve().parents[1] / "templates" / "eligibility_expert_template.jsonl"
)


def test_eligibility_template_evaluates_with_full_agreement() -> None:
    pairs = load_expert_pairs(TEMPLATE_PATH)
    assert len(pairs) == 3

    report = evaluate_against_experts(pairs)
    assert report.pair_count == 3
    assert report.inter_expert_kappa == 1.0
    assert report.accuracy == 1.0
    assert report.system_vs_expert_kappa == 1.0
    assert report.belum_layak_precision == 1.0
    assert report.belum_layak_recall == 1.0
    assert report.mismatches == []

    md = render_eligibility_eval_markdown(report)
    assert "Precision `belum_layak`" in md
    assert "Matriks Kebingungan" in md


def test_eligibility_eval_tracks_false_rejection_precision() -> None:
    pairs = load_expert_pairs(TEMPLATE_PATH)
    # Pretend experts marked el-002 as layak while system predicts belum_layak -> false rejection
    pairs[1].consensus = "layak"
    report = evaluate_against_experts(pairs)
    assert report.accuracy < 1.0
    assert report.belum_layak_precision == 0.0
    assert len(report.mismatches) == 1
    assert report.mismatches[0].id == "el-002"

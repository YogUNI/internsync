"""Tests for eval/harness.py CLI, ablation modes, report generation, and CI gating (Fase 7.2)."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from internsync_ai.llm import FakeLLMClient, LLMResult

from harness import main, parse_tiers, run_evaluation
from loader import DEFAULT_SMOKE_PATH, load_golden_set


def test_parse_tiers_accepts_canonical_and_short_aliases() -> None:
    assert parse_tiers("rules") == ["rules"]
    assert parse_tiers("t1") == ["rules"]
    assert parse_tiers("rules,llm") == ["rules", "llm"]
    assert parse_tiers("t1,t2,t3") == ["rules", "ner", "llm"]
    assert parse_tiers("all") == ["rules", "ner", "llm"]
    with pytest.raises(ValueError, match="tier tidak dikenal"):
        parse_tiers("rules,magic")


async def test_run_evaluation_rules_on_smoke_set_produces_real_metrics() -> None:
    examples = load_golden_set(DEFAULT_SMOKE_PATH)
    report = await run_evaluation(
        examples,
        tiers=["rules"],
        dataset_name="smoke",
        pipeline_version="0.1.0-rules-smoke-test",
        seed=42,
    )

    assert report.example_count == 20
    assert report.total_cost_usd == 0.0
    assert report.hallucination_rate == 0.0
    assert report.latency_p95_ms >= report.latency_p50_ms >= 0.0
    # Tier 1 rules must already extract core deterministic fields on the 20 smoke postings
    assert report.per_field["min_semester"].f1 >= 0.70
    assert report.per_field["min_gpa"].f1 >= 0.70
    assert report.per_field["required_documents"].f1 >= 0.70


async def test_run_evaluation_with_fake_llm_cascade_tracks_cost_and_merges() -> None:
    examples = load_golden_set(DEFAULT_SMOKE_PATH)[:2]
    fake_payload_1 = json.dumps(
        {
            "position": {
                "value": "Public Relations Intern",
                "status": "ditemukan",
                "confidence": 0.9,
                "evidence": [{"quote": "Public Relations Intern"}],
            },
            "company": {
                "value": "PT Aksara Media Nusantara",
                "status": "ditemukan",
                "confidence": 0.9,
                "evidence": [{"quote": "PT Aksara Media Nusantara"}],
            },
        }
    )
    fake_payload_2 = json.dumps(
        {
            "position": {
                "value": "Supply Chain Analyst Intern",
                "status": "ditemukan",
                "confidence": 0.9,
                "evidence": [{"quote": "Supply Chain Analyst Intern"}],
            },
        }
    )
    client = FakeLLMClient(
        responses=[
            LLMResult(
                text=fake_payload_1,
                model="gpt-4o-mini",
                input_tokens=400,
                output_tokens=120,
            ),
            LLMResult(
                text=fake_payload_2,
                model="gpt-4o-mini",
                input_tokens=420,
                output_tokens=110,
            ),
        ]
    )

    report = await run_evaluation(
        examples,
        tiers=["rules", "llm"],
        dataset_name="smoke-mini",
        pipeline_version="0.1.0-cascade-fake",
        seed=42,
        client=client,
        model="gpt-4o-mini",
    )

    assert report.example_count == 2
    assert report.total_cost_usd > 0.0
    assert report.hallucination_rate == 0.0
    assert report.per_field["position"].tp == 2


async def test_run_evaluation_llm_only_ablation_works() -> None:
    examples = load_golden_set(DEFAULT_SMOKE_PATH)[:1]
    fake_payload = json.dumps(
        {
            "position": {
                "value": "Public Relations Intern",
                "status": "ditemukan",
                "confidence": 0.9,
                "evidence": [{"quote": "Public Relations Intern"}],
            },
            "min_gpa": {
                "value": 3.0,
                "status": "ditemukan",
                "confidence": 0.9,
                "evidence": [{"quote": "IPK minimal 3,00"}],
            },
        }
    )
    client = FakeLLMClient(
        responses=[
            LLMResult(
                text=fake_payload,
                model="gpt-4o-mini",
                input_tokens=300,
                output_tokens=90,
            )
        ]
    )
    report = await run_evaluation(
        examples,
        tiers=["llm"],
        dataset_name="ablation-llm",
        pipeline_version="0.1.0-llm-only",
        seed=42,
        client=client,
        model="gpt-4o-mini",
    )
    assert report.tiers == ["llm"]
    assert report.per_field["position"].tp == 1
    assert report.per_field["min_gpa"].tp == 1
    assert report.hallucination_rate == 0.0


def test_cli_writes_json_and_markdown_reports_and_enforces_baseline(tmp_path: Path) -> None:
    out_dir = tmp_path / "reports"
    exit_code = main(
        [
            "--set",
            "smoke",
            "--tiers",
            "rules",
            "--seed",
            "42",
            "--pipeline-version",
            "ci-test",
            "--out-dir",
            str(out_dir),
        ]
    )
    assert exit_code == 0

    json_path = out_dir / "ci-test.json"
    md_path = out_dir / "ci-test.md"
    assert json_path.exists()
    assert md_path.exists()

    payload = json.loads(json_path.read_text(encoding="utf-8"))
    assert payload["example_count"] == 20
    assert payload["pipeline_version"] == "ci-test"
    assert "per_field" in payload

    # Now create an impossibly high baseline -> regression gate must exit non-zero
    strict_baseline = tmp_path / "impossible-baseline.json"
    payload["core_f1_macro"] = 1.0
    payload["overall_f1_macro"] = 1.0
    strict_baseline.write_text(json.dumps(payload), encoding="utf-8", newline="\n")

    fail_code = main(
        [
            "--set",
            "smoke",
            "--tiers",
            "rules",
            "--pipeline-version",
            "ci-regressed",
            "--out-dir",
            str(out_dir),
            "--baseline",
            str(strict_baseline),
            "--max-f1-drop",
            "0.01",
        ]
    )
    assert fail_code == 2

    cmp_out = tmp_path / "comparison.md"
    cmp_code = main(
        [
            "--compare",
            str(json_path),
            str(strict_baseline),
            "--compare-out",
            str(cmp_out),
        ]
    )
    assert cmp_code == 0
    assert cmp_out.exists()
    assert "ci-test" in cmp_out.read_text(encoding="utf-8")


async def test_cascade_records_llm_error_and_falls_back_to_rules() -> None:
    from internsync_ai.pipeline import needs_tier3
    from internsync_ai.tier1_rules.rules import tier1_requirements

    # Pick the first example that still has Tier 1 gaps so Tier 3 is actually invoked.
    candidates = [
        ex
        for ex in load_golden_set(DEFAULT_SMOKE_PATH)
        if needs_tier3(tier1_requirements(ex.text))
    ]
    assert candidates, "expected at least one smoke example requiring Tier 3"
    examples = candidates[:1]
    # Empty FakeLLMClient raises LLMUnavailable -> must fall back to Tier 1 rules & count 1 error
    client = FakeLLMClient(responses=[])
    report = await run_evaluation(
        examples,
        tiers=["rules", "llm"],
        dataset_name="smoke-err",
        pipeline_version="0.1.0-err",
        seed=42,
        client=client,
        model="gemini-2.5-flash-lite",
    )
    assert report.error_count == 1
    assert report.hallucination_rate == 0.0
    assert report.per_field["min_semester"].tp == 1

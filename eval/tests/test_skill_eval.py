"""Tests for skill matching tuning evaluator and 100 labeled skill pairs (Fase 7.6)."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from loader import GoldenLockError, GoldenValidationError, compute_sha256, verify_lockfile
from skill_eval import (
    DEFAULT_SKILL_LOCK_PATH,
    DEFAULT_SKILL_PAIRS_PATH,
    SkillPair,
    evaluate_alias_only,
    load_skill_pairs,
    main,
    render_skill_tuning_markdown,
    sweep_thresholds,
)


def test_real_skill_pairs_dataset_passes_lockfile_and_balance_checks() -> None:
    verify_lockfile(DEFAULT_SKILL_LOCK_PATH)
    pairs = load_skill_pairs(DEFAULT_SKILL_PAIRS_PATH, lockfile=DEFAULT_SKILL_LOCK_PATH)

    assert len(pairs) == 100
    assert len({p.id for p in pairs}) == 100
    positives = [p for p in pairs if p.match]
    negatives = [p for p in pairs if not p.match]
    assert len(positives) == 50
    assert len(negatives) == 50
    assert {p.category for p in pairs} == {
        "exact_alias",
        "semantic_close",
        "hard_negative",
        "unrelated",
    }
    assert sum(1 for p in pairs if p.category == "hard_negative") >= 25


def test_load_skill_pairs_rejects_tampering_and_duplicate_ids(tmp_path: Path) -> None:
    pairs_path = tmp_path / "skill_pairs.jsonl"
    lock_path = tmp_path / "SKILL_PAIRS.sha256"
    row = {
        "id": "sp-001",
        "profile_skill": "Ms. Excel",
        "requirement_skill": "Microsoft Excel",
        "match": True,
        "category": "exact_alias",
    }
    pairs_path.write_text(json.dumps(row) + "\n", encoding="utf-8", newline="\n")
    digest = compute_sha256(pairs_path)
    lock_path.write_text(f"{digest}  skill_pairs.jsonl\n", encoding="utf-8", newline="\n")

    assert len(load_skill_pairs(pairs_path, lockfile=lock_path)) == 1

    # Tamper 1 byte -> lock error
    pairs_path.write_text(json.dumps(row) + " \n", encoding="utf-8", newline="\n")
    with pytest.raises(GoldenLockError, match="hash tidak cocok"):
        load_skill_pairs(pairs_path, lockfile=lock_path)

    # Duplicate ID -> validation error
    dup_path = tmp_path / "dup.jsonl"
    dup_path.write_text(
        json.dumps(row) + "\n" + json.dumps(row) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    with pytest.raises(GoldenValidationError, match="duplikat"):
        load_skill_pairs(dup_path, verify_hash=False)


def test_alias_baseline_has_high_precision_and_zero_hard_negative_leaks() -> None:
    pairs = load_skill_pairs(DEFAULT_SKILL_PAIRS_PATH, lockfile=DEFAULT_SKILL_LOCK_PATH)
    result = evaluate_alias_only(pairs)

    assert result.total == 100
    assert result.precision >= 0.95
    assert result.hard_negative_fp == 0
    assert result.tp >= 24  # At least 24 of 25 exact_alias pairs matched deterministically


def test_threshold_sweep_picks_optimal_threshold_with_dummy_vectors() -> None:
    pairs = [
        SkillPair(
            id="s1",
            profile_skill="Ms. Excel",
            requirement_skill="Microsoft Excel",
            match=True,
            category="exact_alias",
        ),
        SkillPair(
            id="s2",
            profile_skill="Google Sheets",
            requirement_skill="Excel",
            match=True,
            category="semantic_close",
        ),
        SkillPair(
            id="s3",
            profile_skill="Java",
            requirement_skill="JavaScript",
            match=False,
            category="hard_negative",
        ),
        SkillPair(
            id="s4",
            profile_skill="SolidWorks",
            requirement_skill="Copywriting",
            match=False,
            category="unrelated",
        ),
    ]
    # Exact/alias handles s1; embeddings score s2=0.90, s3=0.72, s4=0.10
    vectors = {
        "ms. excel": [1.0, 0.0],
        "microsoft excel": [1.0, 0.0],
        "google sheets": [0.9, 0.43589],
        "excel": [1.0, 0.0],
        "java": [0.72, 0.69397],
        "javascript": [1.0, 0.0],
        "solidworks": [0.1, 0.99499],
        "copywriting": [1.0, 0.0],
    }

    sweep = sweep_thresholds(
        pairs,
        model_name="dummy-model",
        vectors=vectors,
        thresholds=[0.60, 0.70, 0.80, 0.85, 0.95],
    )
    assert sweep.best.threshold in {0.80, 0.85}
    assert sweep.best.f1 == pytest.approx(1.0)
    assert sweep.best.hard_negative_fp == 0

    alias_res = evaluate_alias_only(pairs)
    md = render_skill_tuning_markdown(alias_res, [sweep], pair_count=len(pairs))
    assert "dummy-model" in md
    assert "Hard-Negative FP" in md


def test_cli_check_passes_on_locked_skill_pairs(capsys: pytest.CaptureFixture[str]) -> None:
    code = main(["--check"])
    out = capsys.readouterr().out
    assert code == 0
    assert "100 pasangan" in out

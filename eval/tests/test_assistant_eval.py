"""Unit tests for Assistant NLP grouped-split validator and eval harness (MAT-17)."""

from __future__ import annotations

import pytest

from assistant_eval import (
    AssistantDatasetError,
    AssistantExample,
    evaluate_tier_a,
    load_assistant_corpus,
    render_markdown,
    validate_grouped_split,
)


def _ex(
    idx: str,
    text: str,
    intent: str,
    group: str,
    author: str,
    split: str,
) -> AssistantExample:
    return AssistantExample(
        id=idx,
        text=text,
        intent=intent,  # type: ignore[arg-type]
        slots={},
        template_group_id=group,
        author_id=author,
        style_register="slang",
        split=split,  # type: ignore[arg-type]
    )


def test_validate_grouped_split_rejects_template_and_author_leakage() -> None:
    leaked_group = [
        _ex("1", "buka papan", "navigate", "g1", "a1", "train"),
        _ex("2", "harga bitcoin hari ini", "out_of_scope", "g2", "a1", "train"),
        _ex("3", "buka papan dong", "navigate", "g1", "a2", "test"),
        _ex("4", "resep nasi goreng", "out_of_scope", "g3", "a2", "test"),
    ]
    with pytest.raises(AssistantDatasetError, match="template_group_id"):
        validate_grouped_split(leaked_group)

    leaked_author = [
        _ex("1", "buka papan", "navigate", "g1", "a1", "train"),
        _ex("2", "harga bitcoin hari ini", "out_of_scope", "g2", "a1", "train"),
        _ex("3", "buka akun", "navigate", "g3", "a1", "test"),
        _ex("4", "resep nasi goreng", "out_of_scope", "g4", "a2", "test"),
    ]
    with pytest.raises(AssistantDatasetError, match="author_id"):
        validate_grouped_split(leaked_author)


def test_locked_assistant_corpus_passes_anti_leakage_and_tier_a_baseline() -> None:
    corpus = load_assistant_corpus(verify_hash=True)
    assert len(corpus) >= 1500

    test_split = [ex for ex in corpus if ex.split == "test"]
    assert len(test_split) >= 150
    assert len({ex.intent for ex in test_split}) == 14

    report = evaluate_tier_a(test_split, split_name="test")
    assert report.intent_macro_f1 >= 0.85
    assert report.oos_false_trigger_rate <= 0.05
    assert report.latency_p95_ms <= 80.0
    md = render_markdown(report)
    assert "14 kelas" in md
    assert "OOS False-Trigger Rate" in md
    assert "Intent Macro-F1" in md

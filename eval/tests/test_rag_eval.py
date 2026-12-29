"""Tests for the INTERNSYNC Assistant local BM25 RAG evaluation harness (MAT-23)."""

from __future__ import annotations

import pytest

from rag_eval import (
    MIN_KB_CHUNKS,
    TARGET_MRR_AT_3,
    TARGET_RECALL_AT_3,
    RagEvalError,
    RagQueryCase,
    evaluate_rag,
    load_rag_queries,
    render_markdown,
)


def test_rag_queries_lockfile_and_quality_gates_pass() -> None:
    cases = load_rag_queries()
    assert len(cases) >= 30
    report = evaluate_rag(cases)
    assert report.kb_chunk_count >= MIN_KB_CHUNKS
    assert report.recall_at_3 >= TARGET_RECALL_AT_3
    assert report.mrr_at_3 >= TARGET_MRR_AT_3
    md = render_markdown(report)
    assert "Recall@3" in md
    assert "MRR@3" in md


def test_rag_eval_rejects_unknown_chunk_id() -> None:
    bad = [
        RagQueryCase(
            id="bad-1",
            query="apa itu internsync?",
            expected_chunk_ids=["01_internsync_product#tidak_ada_di_kb"],
        )
    ]
    with pytest.raises(RagEvalError):
        evaluate_rag(bad)

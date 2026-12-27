"""Tests for poster_eval.py with FakeLLMClient and temporary PNG bytes."""

from __future__ import annotations

import json
from pathlib import Path

from internsync_ai.llm import FakeLLMClient, LLMResult
from internsync_ai.models import JOB_REQUIREMENT_FIELDS

from poster_eval import evaluate_posters, load_poster_manifest


def _full_labels(overrides: dict[str, dict[str, object]]) -> dict[str, dict[str, object]]:
    base: dict[str, dict[str, object]] = {
        field: {"value": None, "status": "tidak_disebutkan"}
        for field in JOB_REQUIREMENT_FIELDS
    }
    base.update(overrides)
    return base


async def test_poster_eval_runs_multimodal_pipeline_and_scores_f1(tmp_path: Path) -> None:
    img_path = tmp_path / "p1.png"
    img_path.write_bytes(b"\x89PNG\r\n\x1a\nfake-poster-bytes")

    labels = _full_labels(
        {
            "position": {"value": "PR Intern", "status": "ditemukan"},
            "company": {"value": "PT Contoh", "status": "ditemukan"},
            "min_semester": {"value": 5, "status": "ditemukan"},
            "min_gpa": {"value": 3.25, "status": "ditemukan"},
            "deadline": {"value": "2026-11-15", "status": "ditemukan"},
            "accepted_majors": {"value": ["ilmu komunikasi"], "status": "ditemukan"},
            "required_documents": {"value": ["cv", "portofolio"], "status": "ditemukan"},
        }
    )
    manifest = tmp_path / "posters.jsonl"
    manifest.write_text(
        json.dumps(
            {
                "id": "p-001",
                "source_ref": "test:poster-1",
                "org": "PT Contoh",
                "lang": "id",
                "image_path": "p1.png",
                "mime_type": "image/png",
                "labels": labels,
            }
        )
        + "\n",
        encoding="utf-8",
    )

    llm_payload = {
        k: {**v, "confidence": 0.95, "evidence": [{"quote": str(v["value"])}] if v["value"] else []}
        for k, v in labels.items()
    }
    client = FakeLLMClient(
        [
            LLMResult(
                text=json.dumps(llm_payload),
                model="gemini-3.5-flash-lite",
                input_tokens=500,
                output_tokens=200,
            )
        ]
    )

    examples = load_poster_manifest(manifest)
    report = await evaluate_posters(
        examples, base_dir=tmp_path, client=client, model="gemini-3.5-flash-lite"
    )
    assert report.example_count == 1
    assert report.core_f1_macro == 1.0
    assert report.false_fill_rate == 0.0
    assert report.error_count == 0
    assert report.total_cost_usd > 0.0

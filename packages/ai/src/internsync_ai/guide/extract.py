"""Tier 3-only extraction of a pasted campus guide (docs/10 5.2)."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any

from pydantic import ValidationError

from internsync_ai.llm import LLMClient, LLMResponseError, LLMResult
from internsync_ai.normalize.documents import normalize_document
from internsync_ai.preprocess.pii import redact_pii
from internsync_ai.taxonomy import schema_dir
from internsync_ai.tier3_llm.extract import _load_json_object
from internsync_ai.tier3_llm.verify import _quote_is_supported

from .models import MAX_STEPS, Guide, GuideStep
from .prompt import render_guide_prompt

MAX_ATTEMPTS = 2


@dataclass
class GuideExtractionResult:
    guide: Guide
    results: list[LLMResult]


def guide_schema() -> dict[str, Any]:
    path = schema_dir() / "guide.schema.json"
    loaded: object = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(loaded, dict):
        raise ValueError("guide.schema.json bukan objek")
    return {str(key): value for key, value in loaded.items()}


def _fold(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


def _documents(values: list[str]) -> list[str]:
    documents: list[str] = []
    for value in values:
        canonical = normalize_document(value) or value.strip().lower()
        if canonical and canonical not in documents:
            documents.append(canonical)
    return documents


def verify_steps(guide: Guide, text: str) -> Guide:
    """Keep only steps whose quotes really exist in the pasted text."""
    kept: list[GuideStep] = []
    seen: set[str] = set()
    for step in guide.steps:
        title = step.title.strip()
        if not title:
            continue
        supported = [
            evidence for evidence in step.evidence if _quote_is_supported(evidence, text)
        ]
        if not supported:
            continue
        key = _fold(title)
        if key in seen:
            continue
        seen.add(key)
        kept.append(
            step.model_copy(
                update={
                    "title": title,
                    "documents": _documents(step.documents),
                    "evidence": supported,
                }
            )
        )
        if len(kept) >= MAX_STEPS:
            break
    return Guide(title=guide.title, steps=kept)


async def extract_guide(
    client: LLMClient,
    text: str,
    *,
    model: str | None = None,
) -> GuideExtractionResult:
    """One LLM call plus one retry; unsupported steps are dropped, never invented."""
    redacted = redact_pii(text)
    schema = guide_schema()
    prompt = render_guide_prompt(schema=json.dumps(schema, ensure_ascii=False), text=redacted)

    results: list[LLMResult] = []
    last_error = ""

    for _attempt in range(MAX_ATTEMPTS):
        result = await client.extract(schema, prompt, model)
        results.append(result)
        try:
            payload = _load_json_object(result.text)
            guide = verify_steps(Guide.model_validate(payload), redacted)
            if not guide.steps:
                raise ValueError("tidak ada langkah dengan kutipan yang cocok")
            return GuideExtractionResult(guide=guide, results=results)
        except (ValueError, ValidationError) as exc:
            last_error = str(exc).splitlines()[0]
            prompt = {
                **prompt,
                "user": (
                    prompt["user"]
                    + "\n\nKesalahan validasi: "
                    + last_error
                    + "\nJawab ulang hanya dengan JSON valid sesuai skema."
                ),
            }

    raise LLMResponseError(
        f"Ekstraksi panduan gagal setelah {MAX_ATTEMPTS} percobaan: {last_error}"
    )
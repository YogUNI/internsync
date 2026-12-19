"""Tier 3: ask the LLM for the missing fields and validate the JSON."""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any

from pydantic import ValidationError

from internsync_ai.llm import LLMClient, LLMResponseError, LLMResult
from internsync_ai.models import Field, JobRequirements
from internsync_ai.taxonomy import schema_dir

from .prompt import render_prompt

MAX_ATTEMPTS = 2


@dataclass
class Tier3Result:
    fields: dict[str, Field[Any]]
    results: list[LLMResult]


def extraction_schema() -> dict[str, Any]:
    path = schema_dir() / "extraction.schema.json"
    loaded: object = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(loaded, dict):
        raise ValueError("extraction.schema.json bukan objek")
    return {str(key): value for key, value in loaded.items()}


def _load_json_object(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.split("\n", 1)[1] if "\n" in cleaned else cleaned
        if cleaned.rstrip().endswith("```"):
            cleaned = cleaned.rstrip()[:-3]
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("tidak ada objek JSON")
    payload: object = json.loads(cleaned[start : end + 1])
    if not isinstance(payload, dict):
        raise ValueError("JSON bukan objek")
    return {str(key): value for key, value in dict(payload).items()}


async def extract_fields(
    client: LLMClient,
    text: str,
    missing: list[str],
    *,
    model: str | None = None,
) -> Tier3Result:
    """Call the LLM once; on invalid JSON/schema retry once with the error."""
    if not missing:
        return Tier3Result(fields={}, results=[])

    schema = extraction_schema()
    prompt = render_prompt(
        missing_fields=missing,
        schema=json.dumps(schema, ensure_ascii=False),
        text=text,
    )

    results: list[LLMResult] = []
    last_error = ""

    for _attempt in range(MAX_ATTEMPTS):
        result = await client.extract(schema, prompt, model)
        results.append(result)
        try:
            payload = _load_json_object(result.text)
            requirements = JobRequirements.model_validate(payload)
            fields = {
                name: getattr(requirements, name) for name in missing
            }
            return Tier3Result(fields=fields, results=results)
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
        f"Tier 3 gagal setelah {MAX_ATTEMPTS} percobaan: {last_error}"
    )
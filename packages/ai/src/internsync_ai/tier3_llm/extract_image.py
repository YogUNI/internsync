"""Multimodal poster extraction via vision-capable LLM (docs/03 §3.6, docs/15 Batch 5)."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any

from pydantic import ValidationError

from internsync_ai.llm import LLMClient, LLMResponseError, LLMResult
from internsync_ai.models import JOB_REQUIREMENT_FIELDS, JobRequirements
from internsync_ai.pipeline import build_pipeline_version, normalize_requirements
from internsync_ai.tier3_llm.extract import _load_json_object, extraction_schema
from internsync_ai.tier3_llm.prompt import render_prompt
from internsync_ai.tier3_llm.verify import verify_image_evidence

MAX_ATTEMPTS = 2


@dataclass
class ImageExtractionResult:
    requirements: JobRequirements
    results: list[LLMResult] = field(default_factory=list)
    pipeline_version: str = "r1+ner:none+llm:vision"


async def extract_from_image(
    client: LLMClient,
    image_base64: str,
    mime_type: str,
    *,
    model: str | None = None,
) -> ImageExtractionResult:
    """Extract all 17 requirement fields from an internship poster image.

    Poster bytes are sent directly over HTTPS to the configured multimodal LLM
    and are never written to disk; no user profile data is ever included.
    """
    extract_fn = getattr(client, "extract_image", None)
    if not callable(extract_fn):
        raise LLMResponseError("klien LLM tidak mendukung ekstraksi gambar")

    schema = extraction_schema()
    prompt = render_prompt(
        text=(
            "(Lihat gambar poster lowongan magang terlampir. Baca seluruh syarat dari poster. "
            "Setiap bidang berstatus 'ditemukan' atau 'ambigu' WAJIB menyertakan kutipan teks "
            "persis yang terbaca pada poster di evidence[].quote; bila tidak tertulis jelas di "
            "poster, isi status 'tidak_disebutkan' dan jangan menebak.)"
        ),
        missing_fields=list(JOB_REQUIREMENT_FIELDS),
        schema=json.dumps(schema, ensure_ascii=False),
    )

    results: list[LLMResult] = []
    last_error = ""

    for _attempt in range(MAX_ATTEMPTS):
        result: LLMResult = await extract_fn(image_base64, mime_type, schema, prompt, model)
        results.append(result)
        try:
            raw_obj: Any = _load_json_object(result.text)
            validated = JobRequirements.model_validate(raw_obj)
            normalized = normalize_requirements(validated)
            verified = verify_image_evidence(normalized)
            return ImageExtractionResult(
                requirements=verified,
                results=results,
                pipeline_version=build_pipeline_version(model=f"{result.model}:vision"),
            )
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

    raise LLMResponseError(f"ekstraksi poster gagal validasi: {last_error}")


__all__ = ["ImageExtractionResult", "extract_from_image", "verify_image_evidence"]

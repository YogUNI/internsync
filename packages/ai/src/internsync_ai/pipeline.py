"""Tier router and merge rules (docs/03 §3.5, docs/15 Batch 3)."""

from __future__ import annotations

import hashlib
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from internsync_ai.llm import LLMClient, LLMResult
from internsync_ai.models import (
    JOB_REQUIREMENT_FIELDS,
    Field,
    JobRequirements,
)
from internsync_ai.normalize.documents import normalize_document
from internsync_ai.normalize.duration import parse_duration
from internsync_ai.normalize.ipk import parse_min_gpa
from internsync_ai.normalize.majors import normalize_major
from internsync_ai.normalize.semester import parse_min_semester
from internsync_ai.normalize.skills import normalize_skill
from internsync_ai.preprocess.clean import clean
from internsync_ai.preprocess.pii import redact_pii
from internsync_ai.preprocess.segment import segment
from internsync_ai.tier1_rules.rules import tier1_requirements
from internsync_ai.tier3_llm.extract import extract_fields
from internsync_ai.tier3_llm.prompt import prompts_dir
from internsync_ai.tier3_llm.verify import verify_evidence

PIPELINE_VERSION = "0.1.0"
CONFIDENCE_THRESHOLD = 0.75
SEGMENT_MAX_TOKENS = 1500
SEGMENT_OVERLAP = 150

CORE_FIELDS: tuple[str, ...] = (
    "position",
    "company",
    "deadline",
    "min_semester",
    "accepted_majors",
    "min_gpa",
    "required_documents",
    "required_skills",
)

# `contact` is extracted locally by Tier 1 and redacted before LLM calls (docs/08 §3).
LLM_EXCLUDED_FIELDS: frozenset[str] = frozenset({"contact"})

NUMERIC_FIELDS = {"min_semester", "min_gpa", "duration_months", "deadline", "start_date"}

Tier2Fn = Callable[[str], dict[str, Field[Any]]]


def build_pipeline_version(*, model: str | None = None, ner: str = "none") -> str:
    """Composite pipeline version per docs/03 §8: r1+ner:<id>+llm:<model>+p:<hash8>."""
    prompt_path = prompts_dir() / "extract_lowongan.md"
    prompt_hash = (
        hashlib.sha256(prompt_path.read_bytes()).hexdigest()[:8]
        if prompt_path.is_file()
        else "00000000"
    )
    llm_tag = model or "none"
    return f"r1+ner:{ner}+llm:{llm_tag}+p:{prompt_hash}"


@dataclass
class PipelineResult:
    requirements: JobRequirements
    tiers: list[str] = field(default_factory=list)
    llm_results: list[LLMResult] = field(default_factory=list)
    pipeline_version: str = PIPELINE_VERSION


def merge_field(name: str, base: Field[Any], extra: Field[Any]) -> Field[Any]:
    if extra.status == "tidak_disebutkan" or extra.value is None:
        return base
    if base.status == "tidak_disebutkan" or base.value is None:
        return extra
    if base.value == extra.value:
        evidence = list(base.evidence)
        evidence.extend(item for item in extra.evidence if item not in evidence)
        return base.model_copy(update={"evidence": evidence})
    if name in NUMERIC_FIELDS:
        # High-confidence deterministic Tier 1 numbers stay authoritative; low-confidence
        # or ambiguous Tier 1 numbers conflicting with a grounded Tier 3 value surface as `ambigu`.
        if base.status == "ditemukan" and base.confidence >= 0.85:
            return base
        return Field(
            value=base.value,
            status="ambigu",
            confidence=0.4,
            evidence=list(base.evidence) + list(extra.evidence),
        )
    return Field(
        value=base.value,
        status="ambigu",
        confidence=0.4,
        evidence=list(base.evidence) + list(extra.evidence),
    )


def merge_requirements(
    base: JobRequirements, extra: dict[str, Field[Any]]
) -> JobRequirements:
    updates = {
        name: merge_field(name, getattr(base, name), extra[name])
        for name in JOB_REQUIREMENT_FIELDS
        if name in extra
    }
    return base.model_copy(update=updates)


def _normalize_list(
    values: list[str],
    normalizer: Callable[[str], str | None],
    *,
    drop_unknown: bool = False,
) -> list[str]:
    normalized: list[str] = []
    for value in values:
        canonical = normalizer(value)
        if canonical is None and drop_unknown:
            continue
        candidate = canonical or value.strip().lower()
        if candidate and candidate not in normalized:
            normalized.append(candidate)
    return normalized


def normalize_field(name: str, field_value: Field[Any]) -> Field[Any]:
    """Canonicalise a Tier 3 value with the same normalizers Tier 1 uses."""
    value: Any = field_value.value
    if value is None:
        return field_value

    if name == "min_semester" and isinstance(value, str):
        # Preserve canonical "akhir" directly (docs/15 P0-08).
        if value.strip().casefold() == "akhir":
            return field_value.model_copy(update={"value": "akhir", "status": "ditemukan"})
        semester: Field[Any] = parse_min_semester(value)
        return field_value.model_copy(
            update={"value": semester.value, "status": semester.status}
        )

    if name == "min_gpa" and isinstance(value, str):
        gpa: Field[Any] = parse_min_gpa(value)
        return field_value.model_copy(
            update={"value": gpa.value, "status": gpa.status}
        )

    if name == "duration_months" and isinstance(value, str):
        duration = parse_duration(value)
        if duration is not None:
            return field_value.model_copy(
                update={
                    "value": duration.months,
                    "status": "ambigu" if duration.ambiguous else "ditemukan",
                }
            )

    if name == "accepted_majors" and isinstance(value, list):
        return field_value.model_copy(
            update={"value": _normalize_list(value, normalize_major)}
        )

    if name == "required_documents" and isinstance(value, list):
        docs = _normalize_list(value, normalize_document, drop_unknown=True)
        if not docs:
            return Field(value=None, status="tidak_disebutkan", confidence=0.2, evidence=[])
        return field_value.model_copy(update={"value": docs})

    if name in {"required_skills", "preferred_skills"} and isinstance(value, list):
        return field_value.model_copy(
            update={"value": _normalize_list(value, normalize_skill)}
        )

    return field_value


def normalize_requirements(requirements: JobRequirements) -> JobRequirements:
    return requirements.model_copy(
        update={
            name: normalize_field(name, getattr(requirements, name))
            for name in JOB_REQUIREMENT_FIELDS
        }
    )


def needs_tier3(requirements: JobRequirements) -> list[str]:
    """Core fields that are missing or below confidence threshold."""
    return [
        name
        for name in CORE_FIELDS
        if getattr(requirements, name).status != "ditemukan"
        or getattr(requirements, name).confidence < CONFIDENCE_THRESHOLD
    ]


def tier3_target_fields(requirements: JobRequirements) -> list[str]:
    """All fields (except local-only `contact`) still needing extraction when Tier 3 runs."""
    return [
        name
        for name in JOB_REQUIREMENT_FIELDS
        if name not in LLM_EXCLUDED_FIELDS
        and (
            getattr(requirements, name).status != "ditemukan"
            or getattr(requirements, name).confidence < CONFIDENCE_THRESHOLD
        )
    ]


async def run(
    text: str,
    *,
    client: LLMClient | None = None,
    budget_ok: bool = True,
    model: str | None = None,
    ner: Tier2Fn | None = None,
) -> PipelineResult:
    """Tier 1 → optional Tier 2 → PII-redacted Tier 3 for gaps → verify evidence → normalise."""
    cleaned = clean(text)
    requirements = verify_evidence(tier1_requirements(cleaned), cleaned)
    tiers = ["tier1"]

    ner_id = "none"
    if ner is not None:
        ner_id = str(getattr(ner, "model_id", "local"))
        ner_verified = verify_evidence(
            merge_requirements(JobRequirements(), ner(cleaned)), cleaned
        )
        requirements = merge_requirements(
            requirements, {name: getattr(ner_verified, name) for name in JOB_REQUIREMENT_FIELDS}
        )
        tiers.append("tier2")

    core_missing = needs_tier3(requirements)
    llm_results: list[LLMResult] = []
    used_model: str | None = None

    if core_missing and budget_ok and client is not None:
        redacted = redact_pii(cleaned)
        windows = segment(redacted, max_tokens=SEGMENT_MAX_TOKENS, overlap=SEGMENT_OVERLAP)
        if not windows:
            windows = [redacted]

        for window in windows:
            targets = tier3_target_fields(requirements)
            if not targets:
                break
            tier3 = await extract_fields(client, window, targets, model=model)
            llm_results.extend(tier3.results)
            if tier3.results and used_model is None:
                used_model = tier3.results[0].model

            # Verify Tier 3 evidence directly against the redacted window before merging.
            raw_tier3 = JobRequirements().model_copy(
                update={
                    name: normalize_field(name, value)
                    for name, value in tier3.fields.items()
                    if name in JOB_REQUIREMENT_FIELDS
                }
            )
            verified_tier3 = verify_evidence(raw_tier3, window)
            requirements = merge_requirements(
                requirements,
                {
                    name: getattr(verified_tier3, name)
                    for name in tier3.fields
                    if name in JOB_REQUIREMENT_FIELDS
                },
            )
        tiers.append("tier3")

    return PipelineResult(
        requirements=normalize_requirements(requirements),
        tiers=tiers,
        llm_results=llm_results,
        pipeline_version=build_pipeline_version(model=used_model, ner=ner_id),
    )

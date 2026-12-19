"""Tier router and merge rules (docs/03 §3.5)."""

from __future__ import annotations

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
from internsync_ai.tier1_rules.rules import tier1_requirements
from internsync_ai.tier3_llm.extract import extract_fields
from internsync_ai.tier3_llm.verify import verify_evidence

PIPELINE_VERSION = "0.1.0"
CONFIDENCE_THRESHOLD = 0.75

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

NUMERIC_FIELDS = {"min_semester", "min_gpa", "duration_months", "deadline", "start_date"}

Tier2Fn = Callable[[str], dict[str, Field[Any]]]


@dataclass
class PipelineResult:
    requirements: JobRequirements
    tiers: list[str] = field(default_factory=list)
    llm_results: list[LLMResult] = field(default_factory=list)


def merge_field(name: str, base: Field[Any], extra: Field[Any]) -> Field[Any]:
    if extra.status == "tidak_disebutkan" or extra.value is None:
        return base
    if base.status == "tidak_disebutkan" or base.value is None:
        return extra
    if name in NUMERIC_FIELDS:
        return base
    if base.value == extra.value:
        evidence = list(base.evidence)
        evidence.extend(item for item in extra.evidence if item not in evidence)
        return base.model_copy(update={"evidence": evidence})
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


def _normalize_list(values: list[str], normalizer: Callable[[str], str | None]) -> list[str]:
    normalized: list[str] = []
    for value in values:
        canonical = normalizer(value)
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
        return field_value.model_copy(
            update={"value": _normalize_list(value, normalize_document)}
        )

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
    return [
        name
        for name in CORE_FIELDS
        if getattr(requirements, name).status != "ditemukan"
        or getattr(requirements, name).confidence < CONFIDENCE_THRESHOLD
    ]


async def run(
    text: str,
    *,
    client: LLMClient | None = None,
    budget_ok: bool = True,
    model: str | None = None,
    ner: Tier2Fn | None = None,
) -> PipelineResult:
    """Tier 1 → optional Tier 2 → Tier 3 for gaps → verify evidence → normalise."""
    cleaned = clean(text)
    requirements = tier1_requirements(cleaned)
    tiers = ["tier1"]

    if ner is not None:
        requirements = merge_requirements(requirements, ner(cleaned))
        tiers.append("tier2")

    missing = needs_tier3(requirements)
    llm_results: list[LLMResult] = []

    if missing and budget_ok and client is not None:
        tier3 = await extract_fields(client, cleaned, missing, model=model)
        normalized = {
            name: normalize_field(name, value)
            for name, value in tier3.fields.items()
        }
        requirements = merge_requirements(requirements, normalized)
        llm_results = tier3.results
        tiers.append("tier3")

    verified = verify_evidence(requirements, cleaned)
    return PipelineResult(
        requirements=normalize_requirements(verified),
        tiers=tiers,
        llm_results=llm_results,
    )
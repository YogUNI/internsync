"""Drop fields whose quotes cannot be found in the source text (docs/03 §3.4)."""

from __future__ import annotations

from rapidfuzz import fuzz

from internsync_ai.models import (
    JOB_REQUIREMENT_FIELDS,
    Evidence,
    Field,
    JobRequirements,
)

FUZZY_THRESHOLD = 90


def _quote_is_supported(quote: Evidence, text: str) -> bool:
    if not quote.quote.strip():
        return False
    if quote.start is not None and quote.end is not None and (
        text[quote.start : quote.end] == quote.quote
    ):
        return True
    if quote.quote in text:
        return True
    return fuzz.partial_ratio(quote.quote, text) >= FUZZY_THRESHOLD


def _verified_field(field: Field[object], text: str) -> Field[object]:
    if field.status == "tidak_disebutkan":
        return field

    supported = [
        evidence
        for evidence in field.evidence
        if _quote_is_supported(evidence, text)
    ]
    if not supported:
        return Field(
            value=None,
            status="tidak_disebutkan",
            confidence=min(field.confidence, 0.2),
            evidence=[],
        )

    confidence = field.confidence
    if len(supported) < len(field.evidence):
        confidence = min(confidence, 0.5)
    return field.model_copy(
        update={"evidence": supported, "confidence": confidence}
    )


def verify_evidence(
    requirements: JobRequirements, text: str
) -> JobRequirements:
    """Every `ditemukan`/`ambigu` field must keep at least one real quote."""
    updates = {
        name: _verified_field(getattr(requirements, name), text)
        for name in JOB_REQUIREMENT_FIELDS
    }
    return requirements.model_copy(update=updates)
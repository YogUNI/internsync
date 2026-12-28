"""Drop fields whose quotes cannot be found in the source text (docs/03 §3.4)."""

from __future__ import annotations

from typing import Any

from rapidfuzz import fuzz

from internsync_ai.models import (
    JOB_REQUIREMENT_FIELDS,
    Evidence,
    Field,
    JobRequirements,
)
from internsync_ai.normalize.text import fold

FUZZY_THRESHOLD = 90

_PLACEHOLDER_QUOTES: frozenset[str] = frozenset(
    {
        "",
        "na",
        "n/a",
        "none",
        "null",
        "nil",
        "kosong",
        "tidak ada",
        "tidak disebutkan",
        "tidak_disebutkan",
        "tidak terlihat",
        "tidak jelas",
        "belum disebutkan",
        "not specified",
        "not stated",
        "not mentioned",
        "unknown",
        "lihat poster",
        "lihat gambar",
        "poster",
        "gambar",
    }
)


def quote_is_supported(quote: Evidence, text: str) -> bool:
    """Return True iff `quote` is verifiably grounded in `text`."""
    cleaned_quote = quote.quote.strip()
    if not cleaned_quote:
        return False
    if (
        quote.start is not None
        and quote.end is not None
        and 0 <= quote.start < quote.end <= len(text)
        and text[quote.start : quote.end] == quote.quote
    ):
        return True
    if quote.quote in text:
        return True
    # Guard against symmetric partial_ratio scoring 100 on long fabricated quotes.
    if len(cleaned_quote) > len(text) + 10:
        return False
    return fuzz.partial_ratio(cleaned_quote, text) >= FUZZY_THRESHOLD


_quote_is_supported = quote_is_supported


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


def _has_substantive_quote(evidence: Evidence) -> bool:
    """Return True iff `evidence.quote` contains real poster text, not a placeholder."""
    cleaned = evidence.quote.strip()
    if not cleaned or not any(ch.isalnum() for ch in cleaned):
        return False
    normalized = fold(cleaned).strip(" .,:;!?()[]{}\"'/-")
    return normalized not in _PLACEHOLDER_QUOTES


def _is_empty_value(value: object) -> bool:
    if value is None:
        return True
    if isinstance(value, str):
        return not value.strip()
    if isinstance(value, list):
        return len(value) == 0
    return False


def _verified_image_field(item: Field[Any]) -> Field[Any]:
    if item.status == "tidak_disebutkan":
        if item.value is None and not item.evidence:
            return item
        return Field(
            value=None,
            status="tidak_disebutkan",
            confidence=item.confidence,
            evidence=[],
        )

    if _is_empty_value(item.value):
        return Field(
            value=None,
            status="tidak_disebutkan",
            confidence=min(item.confidence, 0.2),
            evidence=[],
        )

    supported = [ev for ev in item.evidence if _has_substantive_quote(ev)]
    if not supported:
        return Field(
            value=None,
            status="tidak_disebutkan",
            confidence=min(item.confidence, 0.2),
            evidence=[],
        )

    confidence = item.confidence
    if len(supported) < len(item.evidence):
        confidence = min(confidence, 0.5)
    return item.model_copy(update={"evidence": supported, "confidence": confidence})


def verify_image_evidence(requirements: JobRequirements) -> JobRequirements:
    """Enforce Golden Rule #2 on vision output: every stated field needs a real quote.

    Unlike text extraction (`verify_evidence`), poster images have no plain source
    buffer for substring matching, so this guard verifies that every
    `ditemukan`/`ambigu` field carries a non-empty value and at least one
    substantive, non-placeholder quote read from the poster.
    """
    updates = {
        name: _verified_image_field(getattr(requirements, name))
        for name in JOB_REQUIREMENT_FIELDS
    }
    return requirements.model_copy(update=updates)
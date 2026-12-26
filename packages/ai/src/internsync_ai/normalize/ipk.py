"""Normalise the minimum GPA requirement (docs/03 §3.2)."""

from __future__ import annotations

import re

from internsync_ai.models import Evidence, Field

from .text import number

_NEGATION = re.compile(
    r"(tanpa\s+batas\s+(?:ipk|gpa)|(?:ipk|gpa)\s+tidak\s+dipersyaratkan|"
    r"tidak\s+ada\s+(?:syarat\s+)?(?:ipk|gpa)|(?:ipk|gpa)\s+tidak\s+menjadi\s+syarat|"
    r"no\s+gpa\s+requirement|gpa\s+(?:is\s+)?not\s+required)",
    re.IGNORECASE,
)
_IPK = re.compile(
    r"(?:(?:minimal|minimum|min\.?)\s+)?\b(?:ipk|gpa)\b\s*"
    r"(?:(minimal|minimum|min\.?|di\s*atas|di\s*atasnya|≥|>=|>|:|of)\s*)?"
    r"(\d{1,2}(?:[.,]\d{1,2})?)",
    re.IGNORECASE,
)
_SCALE = re.compile(
    r"(?:/\s*|dari\s+|skala\s+)(\d{1,3}(?:[.,]\d{1,2})?)", re.IGNORECASE
)


def _evidence(text: str, match: re.Match[str]) -> list[Evidence]:
    return [
        Evidence(
            quote=text[match.start() : match.end()],
            start=match.start(),
            end=match.end(),
        )
    ]


def parse_min_gpa(text: str) -> Field[float]:
    """Return the minimum GPA mentioned in `text`, leaving invalid scales ambiguous."""
    if match := _NEGATION.search(text):
        return Field(
            value=None,
            status="tidak_disebutkan",
            confidence=1.0,
            evidence=_evidence(text, match),
        )

    match = _IPK.search(text)
    if match is None:
        return Field(
            value=None, status="tidak_disebutkan", confidence=1.0, evidence=[]
        )

    raw = number(match.group(2))
    tail = text[match.end() : match.end() + 24]
    scale_match = _SCALE.search(tail)
    scale = number(scale_match.group(1)) if scale_match else 4.0

    if raw > 4 or scale != 4.0:
        return Field(
            value=raw,
            status="ambigu",
            confidence=0.5,
            evidence=_evidence(text, match),
        )

    return Field(
        value=raw,
        status="ditemukan",
        confidence=0.95,
        evidence=_evidence(text, match),
    )
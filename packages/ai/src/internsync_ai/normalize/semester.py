"""Normalise the minimum-semester requirement (docs/03 §3.2)."""

from __future__ import annotations

import re

from internsync_ai.models import Evidence, Field, SemesterValue

_ROMAN = {
    "I": 1,
    "II": 2,
    "III": 3,
    "IV": 4,
    "V": 5,
    "VI": 6,
    "VII": 7,
    "VIII": 8,
    "IX": 9,
    "X": 10,
    "XI": 11,
    "XII": 12,
    "XIII": 13,
    "XIV": 14,
}

_NEGATION = re.compile(
    r"(tanpa\s+batas\s+semester|semester\s+tidak\s+dipersyaratkan)", re.IGNORECASE
)
_AKHIR = re.compile(
    r"(?:mahasiswa\s+)?(?:tingkat|semester)\s+akhir|\bfinal[- ]year\b", re.IGNORECASE
)
_RANGE = re.compile(r"(?:semester|sem\.?|smt\.?)\s*(\d{1,2})\s*[-–—]\s*(\d{1,2})", re.IGNORECASE)
_KE_ATAS = re.compile(
    r"(?:semester|sem\.?|smt\.?)\s*(\d{1,2})\s*(ke\s*atas|keatas|\+)", re.IGNORECASE
)
_MINIMAL = re.compile(
    r"(minimal|minimum|min\.?)\s*(semester|sem\.?|smt\.?)\s*(\d{1,2}|[IVX]{1,4})\b",
    re.IGNORECASE,
)
_SEMESTER_MIN = re.compile(
    r"(?:semester|sem\.?|smt\.?)\s*(minimal|minimum|min\.?)\s*(\d{1,2}|[IVX]{1,4})\b",
    re.IGNORECASE,
)
_BARE = re.compile(r"(?:semester|sem\.?|smt\.?)\s*(\d{1,2}|[IVX]{1,4})\b", re.IGNORECASE)


def _value(token: str) -> int | None:
    if token.isdigit():
        return int(token)
    return _ROMAN.get(token.upper())


def _found(
    value: SemesterValue, text: str, match: re.Match[str], confidence: float
) -> Field[SemesterValue]:
    return Field(
        value=value,
        status="ditemukan",
        confidence=confidence,
        evidence=[
            Evidence(
                quote=text[match.start() : match.end()],
                start=match.start(),
                end=match.end(),
            )
        ],
    )


def _missing(text: str, match: re.Match[str]) -> Field[SemesterValue]:
    return Field(
        value=None,
        status="tidak_disebutkan",
        confidence=1.0,
        evidence=[
            Evidence(
                quote=text[match.start() : match.end()],
                start=match.start(),
                end=match.end(),
            )
        ],
    )


def parse_min_semester(text: str) -> Field[SemesterValue]:
    """Return the minimum semester mentioned in `text` (never guessed)."""
    folded = text

    if folded.strip().casefold() == "akhir":
        return Field(
            value="akhir",
            status="ditemukan",
            confidence=0.95,
            evidence=[Evidence(quote=text.strip(), start=0, end=len(text.strip()))],
        )

    if match := _NEGATION.search(folded):
        return _missing(text, match)

    if match := _AKHIR.search(folded):
        return _found("akhir", text, match, 0.95)

    if match := _RANGE.search(folded):
        first = int(match.group(1))
        second = int(match.group(2))
        if 1 <= first <= 14 and first <= second <= 14:
            return _found(first, text, match, 0.9)
        return _missing(text, match)

    if match := _KE_ATAS.search(folded):
        value = _value(match.group(1))
        if value is not None and 1 <= value <= 14:
            return _found(value, text, match, 0.95)

    for pattern in (_MINIMAL, _SEMESTER_MIN):
        if match := pattern.search(folded):
            value = _value(match.group(3) if pattern is _MINIMAL else match.group(2))
            if value is not None and 1 <= value <= 14:
                return _found(value, text, match, 0.95)

    if match := _BARE.search(folded):
        value = _value(match.group(1))
        if value is not None and 1 <= value <= 14:
            return _found(value, text, match, 0.7)

    return Field(
        value=None,
        status="tidak_disebutkan",
        confidence=1.0,
        evidence=[],
        )
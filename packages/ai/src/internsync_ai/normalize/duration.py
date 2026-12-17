"""Normalise internship duration to months (docs/03 §3.2)."""

from __future__ import annotations

import re
from dataclasses import dataclass

from .text import number

_DAYS_PER_MONTH = 30.44

_RANGE = re.compile(
    r"(\d{1,2}(?:[.,]\d{1,2})?)\s*"
    r"(?:bulan|months?|minggu|weeks?|tahun|years?)?\s*[-–—]\s*"
    r"(\d{1,2}(?:[.,]\d{1,2})?)\s*"
    r"(bulan|months?|minggu|weeks?|tahun|years?)",
    re.IGNORECASE,
)
_UNIT = re.compile(
    r"(\d{1,2}(?:[.,]\d{1,2})?)\s*"
    r"(bulan|months?|minggu|weeks?|hari|days?|tahun|years?|semester)",
    re.IGNORECASE,
)
_WORD = re.compile(r"\b(satu|one)\s+semester\b", re.IGNORECASE)


@dataclass(frozen=True)
class ParsedDuration:
    months: float
    ambiguous: bool


def _to_months(value: float, unit: str) -> float:
    unit = unit.casefold()
    if unit.startswith("bulan") or unit.startswith("month"):
        return value
    if unit.startswith("minggu") or unit.startswith("week"):
        return value * 7 / _DAYS_PER_MONTH
    if unit.startswith("hari") or unit.startswith("day"):
        return value / _DAYS_PER_MONTH
    if unit.startswith("tahun") or unit.startswith("year"):
        return value * 12
    return value * 6  # semester


def parse_duration(text: str) -> ParsedDuration | None:
    """Return the duration in months; ranges use the lower bound and are ambiguous."""
    if match := _RANGE.search(text):
        months = _to_months(number(match.group(1)), match.group(3))
        return ParsedDuration(months=round(months, 1), ambiguous=True)

    if match := _UNIT.search(text):
        months = _to_months(number(match.group(1)), match.group(2))
        ambiguous = match.group(2).casefold() == "semester"
        return ParsedDuration(months=round(months, 1), ambiguous=ambiguous)

    if _WORD.search(text):
        return ParsedDuration(months=6.0, ambiguous=True)

    return None
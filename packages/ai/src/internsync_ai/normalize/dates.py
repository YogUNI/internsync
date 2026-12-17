"""Normalise Indonesian/English dates (docs/03 §3.2)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, datetime, time

import dateparser  # type: ignore[import-untyped]

_YEAR = re.compile(r"\b(?:19|20)\d{2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b")
_LEADING_DAY = re.compile(r"^\s*(\d{1,2})\b")
_NUMERIC = re.compile(r"\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b")


@dataclass(frozen=True)
class ParsedDate:
    value: date
    ambiguous: bool


def parse_date(text: str, *, today: date | None = None) -> ParsedDate | None:
    """Parse one date; dates without a year are ambiguous and pushed forward."""
    cleaned = text.strip()
    if not cleaned:
        return None

    numeric = _NUMERIC.search(cleaned)
    if numeric:
        day, month = int(numeric.group(1)), int(numeric.group(2))
        year_text = numeric.group(3)
        year = int(year_text) if len(year_text) == 4 else 2000 + int(year_text)
        try:
            return ParsedDate(value=date(year, month, day), ambiguous=False)
        except ValueError:
            return None

    base_day = today or date.today()
    settings = {
        "DATE_ORDER": "DMY",
        "PREFER_DATES_FROM": "future",
        "RELATIVE_BASE": datetime.combine(base_day, time.min),
        "RETURN_AS_TIMEZONE_AWARE": False,
    }

    try:
        parsed = dateparser.parse(cleaned, languages=["id", "en"], settings=settings)
    except (ValueError, TypeError, OverflowError):
        return None

    if parsed is None:
        return None

    has_year = bool(_YEAR.search(cleaned))

    leading = _LEADING_DAY.match(cleaned)
    if leading and parsed.day != int(leading.group(1)):
        return None

    if not has_year and parsed.date() < base_day:
        try:
            parsed = parsed.replace(year=parsed.year + 1)
        except ValueError:  # 29 February
            parsed = parsed.replace(year=parsed.year + 1, day=28)

    return ParsedDate(value=parsed.date(), ambiguous=not has_year)
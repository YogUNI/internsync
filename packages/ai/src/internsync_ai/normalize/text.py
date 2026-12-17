"""Small text helpers shared by the normalizers."""

from __future__ import annotations

import re
import unicodedata

_WHITESPACE = re.compile(r"\s+")
_DASHES = str.maketrans({"\u2013": "-", "\u2014": "-", "\u2212": "-"})


def fold(text: str) -> str:
    """Casefold, normalise dashes, and collapse whitespace."""
    normalised = unicodedata.normalize("NFKC", text).translate(_DASHES)
    return _WHITESPACE.sub(" ", normalised).strip().casefold()


def number(value: str) -> float:
    """Parse an Indonesian/English decimal number (`3,25` or `3.25`)."""
    return float(value.replace(",", "."))

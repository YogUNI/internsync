"""Clean pasted job text before extraction (docs/03 §3.1)."""

from __future__ import annotations

import re
import unicodedata

from bs4 import BeautifulSoup

_ZERO_WIDTH = re.compile("[\u200b-\u200d\ufeff]")
_SPACES = re.compile(r"[ \t\f\v]+")
_MANY_NEWLINES = re.compile(r"\n{3,}")
_HTML_TAG = re.compile(r"</?[a-zA-Z][^>]*>")
_BLOCK_TAG = re.compile(
    r"</?(?:p|div|br|li|ul|ol|tr|td|th|h[1-6]|table|section|article|header|footer)"
    r"[^>]*>",
    re.IGNORECASE,
)


def clean(text: str) -> str:
    """Normalise whitespace/Unicode and strip HTML if the text contains tags."""
    if not text:
        return ""

    normalised = (
        unicodedata.normalize("NFKC", text)
        .replace("\r\n", "\n")
        .replace("\r", "\n")
    )
    normalised = _ZERO_WIDTH.sub("", normalised)

    if _HTML_TAG.search(normalised):
        normalised = _BLOCK_TAG.sub("\n", normalised)
        normalised = BeautifulSoup(normalised, "html.parser").get_text("")

    normalised = normalised.replace("\xa0", " ")
    normalised = _SPACES.sub(" ", normalised)
    normalised = "\n".join(line.strip() for line in normalised.split("\n"))
    normalised = _MANY_NEWLINES.sub("\n\n", normalised)
    return normalised.strip()
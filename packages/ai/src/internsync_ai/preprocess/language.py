"""Detect whether a posting is Indonesian, English, mixed, or unknown."""

from __future__ import annotations

import re
from functools import lru_cache

from lingua import Language, LanguageDetector, LanguageDetectorBuilder

from .clean import clean

_SENTENCE = re.compile(r"(?<=[.!?])\s+|\n+")


@lru_cache(maxsize=1)
def _detector() -> LanguageDetector:
    return LanguageDetectorBuilder.from_languages(
        Language.INDONESIAN, Language.ENGLISH
    ).build()


def detect_language(text: str) -> str:
    """Return `id`, `en`, `mixed`, or `unknown` (docs/03 §3.1)."""
    cleaned = clean(text)
    if len(cleaned.split()) < 3:
        return "unknown"

    sentences = [
        sentence for sentence in _SENTENCE.split(cleaned) if len(sentence.split()) >= 4
    ]
    if len(sentences) >= 2:
        seen = {_detector().detect_language_of(sentence) for sentence in sentences}
        if Language.INDONESIAN in seen and Language.ENGLISH in seen:
            return "mixed"

    confidences = _detector().compute_language_confidence_values(cleaned)
    scores = {item.language.name: item.value for item in confidences}
    indonesian = scores.get("INDONESIAN", 0.0)
    english = scores.get("ENGLISH", 0.0)

    if indonesian >= 0.2 and english >= 0.2:
        return "mixed"
    if indonesian >= 0.5 and indonesian > english:
        return "id"
    if english >= 0.5 and english > indonesian:
        return "en"
    return "unknown"
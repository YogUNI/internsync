"""Match skills against the taxonomy aliases (docs/03 §3.2)."""

from __future__ import annotations

import re
from functools import lru_cache

from rapidfuzz import fuzz

from internsync_ai.taxonomy import load_taxonomy

from .text import fold


@lru_cache(maxsize=1)
def _alias_map() -> dict[str, str]:
    mapping: dict[str, str] = {}
    for item in load_taxonomy()["skills"]:
        key = str(item["key"]).casefold()
        mapping[key] = key
        for alias in item.get("aliases", []):
            mapping[str(alias).casefold()] = key
    return mapping


@lru_cache(maxsize=1)
def _alias_pattern() -> re.Pattern[str]:
    aliases = sorted(_alias_map(), key=len, reverse=True)
    return re.compile(
        "|".join(
            rf"(?<![a-z0-9]){_flexible(alias)}(?![a-z0-9])" for alias in aliases
        ),
        re.IGNORECASE,
    )


def _flexible(alias: str) -> str:
    return re.escape(alias).replace(r"\ ", r"\s+")


def normalize_skill(text: str, *, threshold: int = 90) -> str | None:
    """Return the canonical skill key, using exact aliases then fuzzy matching."""
    folded = fold(text).strip(" .,;:()[]")
    mapping = _alias_map()
    if folded in mapping:
        return mapping[folded]

    best_key: str | None = None
    best_score = 0.0
    for alias, key in mapping.items():
        score = fuzz.token_set_ratio(folded, alias)
        if score > best_score:
            best_key, best_score = key, score

    return best_key if best_score >= threshold else None


def extract_skills(text: str) -> list[str]:
    """Scan free text for skill aliases, preserving first-mention order."""
    found: list[str] = []
    mapping = _alias_map()
    for match in _alias_pattern().finditer(text):
        key = mapping[fold(match.group(0))]
        if key not in found:
            found.append(key)
    return found
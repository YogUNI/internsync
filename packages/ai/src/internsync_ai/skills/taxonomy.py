"""Canonical skill/major matching for the eligibility engine (docs/10 4.1).

Deterministic and I/O-free after the taxonomy loads: no LLM, no network.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache

from rapidfuzz import fuzz

from internsync_ai.normalize.text import fold
from internsync_ai.taxonomy import load_taxonomy

SKILL_THRESHOLD = 90
MAJOR_THRESHOLD = 88


@dataclass(frozen=True)
class Match:
    """How a text matched: exact key, alias, or fuzzy (score 0–100)."""

    key: str
    via: str  # "exact" | "alias" | "fuzzy"
    score: int

    @property
    def is_exact(self) -> bool:
        return self.via in {"exact", "alias"}


def _rows(kind: str) -> list[dict[str, object]]:
    rows = load_taxonomy().get(kind)
    if not isinstance(rows, list):
        raise ValueError(f"taksonomi tidak punya bagian {kind}")
    return [row for row in rows if isinstance(row, dict)]


def _strings(value: object) -> list[str]:
    if not isinstance(value, list):
        return []
    return [str(item) for item in value]


@lru_cache(maxsize=1)
def _skill_index() -> tuple[dict[str, str], dict[str, str], dict[str, str]]:
    keys: dict[str, str] = {}
    aliases: dict[str, str] = {}
    categories: dict[str, str] = {}
    for row in _rows("skills"):
        key = fold(str(row["key"]))
        keys[key] = key
        category = row.get("category")
        if category:
            categories[key] = str(category)
        for alias in _strings(row.get("aliases")):
            folded = fold(str(alias))
            if folded in aliases and aliases[folded] != key:
                raise ValueError(f"alias keterampilan ganda: {alias}")
            aliases[folded] = key
    return keys, aliases, categories


@lru_cache(maxsize=1)
def _major_index() -> tuple[dict[str, str], dict[str, str], dict[str, str]]:
    keys: dict[str, str] = {}
    aliases: dict[str, str] = {}
    groups: dict[str, str] = {}
    for row in _rows("majors"):
        key = fold(str(row["key"]))
        keys[key] = key
        group = row.get("group")
        if group:
            groups[key] = str(group)
        for alias in _strings(row.get("aliases")):
            folded = fold(str(alias))
            if folded in aliases and aliases[folded] != key:
                raise ValueError(f"alias jurusan ganda: {alias}")
            aliases[folded] = key
    return keys, aliases, groups


def _match(
    text: str,
    *,
    keys: dict[str, str],
    aliases: dict[str, str],
    threshold: int,
) -> Match | None:
    folded = fold(text).strip(" .,;:()[]")
    if not folded:
        return None
    if folded in keys:
        return Match(key=keys[folded], via="exact", score=100)
    if folded in aliases:
        return Match(key=aliases[folded], via="alias", score=100)

    best_key: str | None = None
    best_score = 0.0
    candidates = {**keys, **aliases}
    for candidate, key in candidates.items():
        score = fuzz.token_set_ratio(folded, candidate)
        if score > best_score:
            best_key, best_score = key, score
    if best_key is not None and best_score >= threshold:
        return Match(key=best_key, via="fuzzy", score=int(round(best_score)))
    return None


def match_skill(text: str) -> Match | None:
    keys, aliases, _ = _skill_index()
    return _match(text, keys=keys, aliases=aliases, threshold=SKILL_THRESHOLD)


def match_major(text: str) -> Match | None:
    keys, aliases, _ = _major_index()
    return _match(text, keys=keys, aliases=aliases, threshold=MAJOR_THRESHOLD)


def canonical_skill(text: str) -> str | None:
    match = match_skill(text)
    return match.key if match else None


def canonical_major(text: str) -> str | None:
    match = match_major(text)
    return match.key if match else None


def canonical_skills(values: list[str]) -> list[str]:
    """Canonicalise and de-duplicate while keeping first-mention order."""
    found: list[str] = []
    for value in values:
        key = canonical_skill(value)
        if key and key not in found:
            found.append(key)
    return found


def skill_category(skill: str) -> str | None:
    key = canonical_skill(skill)
    if key is None:
        return None
    return _skill_index()[2].get(key)


def major_group(major: str) -> str | None:
    key = canonical_major(major)
    if key is None:
        return None
    return _major_index()[2].get(key)


def same_group(a: str, b: str) -> bool:
    """True when both majors resolve to the same rumpun (docs/03 §4)."""
    group_a = major_group(a)
    group_b = major_group(b)
    return group_a is not None and group_a == group_b


def reset_cache() -> None:
    """Test helper after swapping schema/skills_taxonomy.yaml."""
    _skill_index.cache_clear()
    _major_index.cache_clear()
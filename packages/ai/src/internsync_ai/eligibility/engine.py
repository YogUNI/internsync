"""Eligibility engine: hard criteria + deterministic soft skill score (docs/03 §4).

No I/O beyond reading `schema/weights.yaml` (cached) and the optional
`USE_EMBEDDINGS` flag; never imports the LLM client.
"""

from __future__ import annotations

import math
import os
from collections.abc import Callable, Sequence
from typing import Any

from rapidfuzz import fuzz

from internsync_ai.models import Field, JobRequirements
from internsync_ai.normalize.text import fold
from internsync_ai.skills.taxonomy import (
    canonical_major,
    canonical_skill,
    match_skill,
    same_group,
)

from .hard import hard_checks
from .types import (
    CriterionResult,
    EligibilityResult,
    Overall,
    Profile,
    SkillBreakdown,
)
from .weights import Weights, load_weights

ENGINE_VERSION = "e1"
MATCH_FULL = 1.0
MATCH_SEMANTIC = 0.5
INTEREST_FUZZY = 90

EmbeddingFn = Callable[[str], Sequence[float]]


def _cosine(a: Sequence[float], b: Sequence[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)


def _stated_list(field: Field[Any]) -> list[str]:
    if field.status != "ditemukan" or not isinstance(field.value, list):
        return []
    return [str(item) for item in field.value if str(item).strip()]


def _embeddings_enabled(weights: Weights) -> bool:
    flag = os.environ.get("USE_EMBEDDINGS", "").strip().lower()
    return weights.embedding_enabled or flag in {"1", "true", "yes"}


class _SkillScorer:
    def __init__(self, profile: Profile, weights: Weights, embed_fn: EmbeddingFn | None) -> None:
        self._weights = weights
        self._embed_fn = embed_fn
        self._use_embeddings = _embeddings_enabled(weights) and embed_fn is not None
        self._cache: dict[str, list[float]] = {}

        self._profile_keys: dict[str, str] = {}
        self._profile_texts: list[str] = []
        for raw in profile.skills:
            text = str(raw).strip()
            if not text:
                continue
            self._profile_texts.append(text)
            key = canonical_skill(text) or fold(text)
            self._profile_keys.setdefault(key, text)

    def _vector(self, text: str) -> list[float]:
        key = fold(text)
        if key not in self._cache:
            self._cache[key] = (
                [float(v) for v in self._embed_fn(text)] if self._embed_fn else []
            )
        return self._cache[key]

    def score_skill(self, skill: str) -> tuple[float, str]:
        match = match_skill(skill)
        key = match.key if match else fold(skill)

        if key in self._profile_keys:
            raw = fold(self._profile_keys[key])
            via = "exact" if raw == key else "alias"
            return MATCH_FULL, via

        if self._use_embeddings:
            best = 0.0
            requirement_vector = self._vector(skill)
            for raw in self._profile_texts:
                similarity = _cosine(requirement_vector, self._vector(raw))
                best = max(best, similarity)
            if best >= self._weights.embedding_threshold:
                return MATCH_SEMANTIC, "embedding"
        return 0.0, "none"


def _interest_matches(interest: str, field_area: str) -> bool:
    left = fold(interest).strip()
    right = fold(field_area).strip()
    if not left or not right:
        return False
    if left == right:
        return True

    skill_left, skill_right = canonical_skill(left), canonical_skill(right)
    if skill_left is not None and skill_left == skill_right:
        return True
    major_left, major_right = canonical_major(left), canonical_major(right)
    if major_left is not None and major_left == major_right:
        return True
    if major_left is not None and same_group(left, right):
        return True
    return fuzz.token_set_ratio(left, right) >= INTEREST_FUZZY


def skill_breakdown(
    profile: Profile,
    req: JobRequirements,
    weights: Weights,
    embed_fn: EmbeddingFn | None = None,
) -> list[SkillBreakdown]:
    scorer = _SkillScorer(profile, weights, embed_fn)
    items: list[SkillBreakdown] = []

    required = _stated_list(req.required_skills)
    required_keys: set[str] = set()
    for skill in required:
        match = match_skill(skill)
        required_keys.add(match.key if match else fold(skill))
        score, via = scorer.score_skill(skill)
        items.append(
            SkillBreakdown(skill=skill, weight=weights.required_skill, match=score, via=via)
        )

    for skill in _stated_list(req.preferred_skills):
        match = match_skill(skill)
        key = match.key if match else fold(skill)
        if key in required_keys:
            continue
        score, via = scorer.score_skill(skill)
        items.append(
            SkillBreakdown(skill=skill, weight=weights.preferred_skill, match=score, via=via)
        )

    if req.field_area.status == "ditemukan" and isinstance(req.field_area.value, str):
        field_area = req.field_area.value.strip()
        if field_area:
            matched = any(
                _interest_matches(interest, field_area) for interest in profile.interests
            )
            items.append(
                SkillBreakdown(
                    skill=field_area,
                    weight=weights.interest,
                    match=MATCH_FULL if matched else 0.0,
                    via="interest" if matched else "none",
                )
            )
    return items


def skill_score(breakdown: list[SkillBreakdown]) -> float:
    total_weight = sum(item.weight for item in breakdown)
    if total_weight <= 0:
        return 0.0
    weighted = sum(item.weight * item.match for item in breakdown)
    return round(weighted / total_weight, 4)


def overall_from(criteria: list[CriterionResult]) -> Overall:
    statuses = [criterion.status for criterion in criteria]
    if "fail" in statuses:
        return "belum_layak"
    if "unknown" in statuses:
        return "perlu_verifikasi"
    return "layak"


def evaluate(
    profile: Profile,
    req: JobRequirements,
    weights: Weights | None = None,
    *,
    embed_fn: EmbeddingFn | None = None,
) -> EligibilityResult:
    active = weights if weights is not None else load_weights()
    criteria = hard_checks(profile, req)
    breakdown = skill_breakdown(profile, req, active, embed_fn)
    return EligibilityResult(
        overall=overall_from(criteria),
        skill_score=skill_score(breakdown),
        criteria=criteria,
        skill_breakdown=breakdown,
        engine_version=ENGINE_VERSION,
    )
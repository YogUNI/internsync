"""Skill and major matching (docs/10 4.1)."""

from .taxonomy import (
    MAJOR_THRESHOLD,
    SKILL_THRESHOLD,
    Match,
    canonical_major,
    canonical_skill,
    canonical_skills,
    major_group,
    match_major,
    match_skill,
    same_group,
    skill_category,
)

__all__ = [
    "MAJOR_THRESHOLD",
    "SKILL_THRESHOLD",
    "Match",
    "canonical_major",
    "canonical_skill",
    "canonical_skills",
    "major_group",
    "match_major",
    "match_skill",
    "same_group",
    "skill_category",
]
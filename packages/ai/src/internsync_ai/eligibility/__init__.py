"""Deterministic eligibility engine (docs/03 §4)."""

from .copy import (
    action_text,
    copy_dir,
    criterion_label,
    explain,
    known_codes,
    load_copy,
    overall_text,
    overall_title,
    reason_text,
    via_text,
)
from .engine import (
    ENGINE_VERSION,
    EmbeddingFn,
    evaluate,
    overall_from,
    skill_breakdown,
    skill_score,
)
from .hard import (
    DOCUMENT_ACTIONS,
    check_documents,
    check_gpa,
    check_major,
    check_semester,
    hard_checks,
)
from .types import (
    CriterionKind,
    CriterionResult,
    EligibilityResult,
    Overall,
    Profile,
    SkillBreakdown,
    Status,
)
from .weights import Weights, load_weights

__all__ = [
    "DOCUMENT_ACTIONS",
    "ENGINE_VERSION",
    "action_text",
    "copy_dir",
    "criterion_label",
    "explain",
    "known_codes",
    "load_copy",
    "overall_text",
    "overall_title",
    "reason_text",
    "via_text",
    "CriterionKind",
    "CriterionResult",
    "EligibilityResult",
    "EmbeddingFn",
    "Overall",
    "Profile",
    "SkillBreakdown",
    "Status",
    "Weights",
    "check_documents",
    "check_gpa",
    "check_major",
    "check_semester",
    "evaluate",
    "hard_checks",
    "load_weights",
    "overall_from",
    "skill_breakdown",
    "skill_score",
]
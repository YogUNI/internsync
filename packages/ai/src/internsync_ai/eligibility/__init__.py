"""Deterministic eligibility engine (docs/03 §4)."""

from .hard import (
    DOCUMENT_ACTIONS,
    check_documents,
    check_gpa,
    check_major,
    check_semester,
    hard_checks,
)
from .types import CriterionKind, CriterionResult, Profile, Status

__all__ = [
    "DOCUMENT_ACTIONS",
    "CriterionKind",
    "CriterionResult",
    "Profile",
    "Status",
    "check_documents",
    "check_gpa",
    "check_major",
    "check_semester",
    "hard_checks",
]
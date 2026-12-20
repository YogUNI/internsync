"""Types for the deterministic eligibility engine (docs/03 §4)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

Status = Literal["pass", "fail", "unknown", "not_applicable"]
CriterionKind = Literal["hard", "soft"]


@dataclass(frozen=True)
class Profile:
    """The subset of the student profile the engine reads (no name/university)."""

    semester: int | None = None
    # Program length; "akhir" passes at this semester or via `final_year`.
    semester_akhir: int = 8
    final_year: bool = False
    gpa: float | None = None
    program_name: str | None = None
    # None = the user has not filled documents; () = explicitly none owned.
    documents_owned: tuple[str, ...] | None = None
    skills: tuple[str, ...] = ()
    interests: tuple[str, ...] = ()


@dataclass(frozen=True)
class CriterionResult:
    criterion: str
    status: Status
    reason_code: str
    requirement: str = ""
    profile_value: str = ""
    action_code: str | None = None
    kind: CriterionKind = "hard"


Overall = Literal["layak", "perlu_verifikasi", "belum_layak"]


@dataclass(frozen=True)
class SkillBreakdown:
    """One scored item: a required/preferred skill or the field interest."""

    skill: str
    weight: float
    match: float
    via: str  # exact | alias | embedding | interest | none


@dataclass(frozen=True)
class EligibilityResult:
    overall: Overall
    skill_score: float
    criteria: list[CriterionResult]
    skill_breakdown: list[SkillBreakdown]
    engine_version: str = "e1"
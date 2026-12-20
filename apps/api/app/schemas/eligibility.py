"""Request/response models for eligibility (docs/05 §3)."""

from __future__ import annotations

from typing import Literal
from uuid import UUID

from pydantic import BaseModel

Status = Literal["pass", "fail", "unknown", "not_applicable"]
Overall = Literal["layak", "perlu_verifikasi", "belum_layak"]


class CriterionOut(BaseModel):
    criterion: str
    kind: Literal["hard", "soft"] = "hard"
    status: Status
    requirement: str = ""
    profile_value: str = ""
    reason_code: str
    action_code: str | None = None


class SkillBreakdownOut(BaseModel):
    skill: str
    weight: float
    match: float
    via: str


class EligibilityOut(BaseModel):
    overall: Overall
    skill_score: float
    engine_version: str
    criteria: list[CriterionOut]
    skill_breakdown: list[SkillBreakdownOut]


class EligibilityRunOut(EligibilityOut):
    run_id: UUID
    posting_id: UUID
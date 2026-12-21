"""Models for a campus guide the student pasted (docs/03 §6, docs/10 5.2)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from internsync_ai.models import Evidence

GuideStepKind = Literal["dokumen", "persetujuan", "pelaporan", "lainnya"]

MAX_STEPS = 20


class GuideStep(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str
    description: str | None = None
    kind: GuideStepKind = "lainnya"
    lead_time_days: int | None = Field(default=None, ge=0)
    documents: list[str] = Field(default_factory=list)
    evidence: list[Evidence] = Field(default_factory=list)


class Guide(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str | None = None
    steps: list[GuideStep] = Field(default_factory=list)
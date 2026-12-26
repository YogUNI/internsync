"""Pydantic schemas for Practice Room endpoints (docs/05 §5, Fase 8.1)."""

from __future__ import annotations

import uuid

from internsync_ai.practice import PersonaInfo, PracticeSummary, Scenario, Style, TurnMetrics
from pydantic import BaseModel, ConfigDict, Field


class CreatePracticeSessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scenario: Scenario = "wawancara"
    style: Style = "standar"
    posting_id: uuid.UUID | None = None
    store_transcript: bool = False


class CreatePracticeSessionOut(BaseModel):
    model_config = ConfigDict(extra="forbid")

    session_id: uuid.UUID
    scenario: Scenario
    style: Style
    persona: PersonaInfo
    first_question: str
    store_transcript: bool


class PracticeTurnRequest(BaseModel):
    """Spoken/typed transcript + client metrics only; audio is never accepted."""

    model_config = ConfigDict(extra="forbid")

    transcript: str = Field(min_length=1, max_length=4000)
    metrics: TurnMetrics = Field(default_factory=TurnMetrics)


class PracticeTurnDoneEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str
    turn: int
    finished: bool


class FinishPracticeSessionOut(BaseModel):
    model_config = ConfigDict(extra="forbid")

    session_id: uuid.UUID
    summary: PracticeSummary

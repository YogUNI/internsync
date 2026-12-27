"""Domain types for the Practice Room (Ruang Latihan, docs/07 & docs/05 §5)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

Scenario = Literal["wawancara", "sidang", "presentasi"]
Style = Literal["ramah", "standar", "tegas"]
TurnRole = Literal["interviewer", "user"]


class PersonaInfo(BaseModel):
    """Metadata returned to the client when starting a practice session."""

    model_config = ConfigDict(extra="forbid")

    name: str
    voice: str = "id-ID"


class TurnMetrics(BaseModel):
    """Client-computed speech delivery metrics for a single user answer (no audio)."""

    model_config = ConfigDict(extra="forbid")

    wpm: float = Field(default=0.0, ge=0.0, le=500.0)
    pauses: int = Field(default=0, ge=0, le=500)
    fillers: int = Field(default=0, ge=0, le=500)
    duration_s: float = Field(default=0.0, ge=0.0, le=3600.0)


class PracticeTurnRecord(BaseModel):
    """One dialog turn (interviewer question or user spoken/typed transcript)."""

    model_config = ConfigDict(extra="forbid")

    turn_index: int = Field(ge=0)
    role: TurnRole
    text: str
    metrics: TurnMetrics | None = None


class RubricPart(BaseModel):
    """One structural criterion evaluated at session finish."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1)
    present: Literal[0, 1]
    note: str = Field(default="", max_length=240)


class RubricResult(BaseModel):
    """Structured rubric JSON returned by the LLM (schema/rubric.schema.json)."""

    model_config = ConfigDict(extra="forbid")

    parts: list[RubricPart] = Field(min_length=1, max_length=6)
    advice: str = Field(min_length=1, max_length=300)


class PracticeSummary(BaseModel):
    """End-of-session summary persisted in practice_sessions.summary (docs/05 §5)."""

    model_config = ConfigDict(extra="forbid")

    tempo: dict[str, Any]
    fillers: dict[str, Any]
    pauses: dict[str, Any]
    duration_total_s: float
    turns_answered: int
    structure: dict[str, Any]
    advice: str

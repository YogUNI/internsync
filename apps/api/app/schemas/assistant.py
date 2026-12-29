"""Request/response schemas for POST /v1/assistant/chat (MAT-23)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class AssistantHistoryTurn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1200)


class AssistantChatRequest(BaseModel):
    """PII-safe consultation request. Never accepts or reads user profile DB records."""

    model_config = ConfigDict(extra="forbid")

    message: str = Field(min_length=1, max_length=2000)
    history: list[AssistantHistoryTurn] = Field(default_factory=list, max_length=6)
    active_route: str | None = Field(default=None, max_length=120)

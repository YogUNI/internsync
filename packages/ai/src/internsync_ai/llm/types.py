"""Provider-agnostic LLM response and protocol (docs/10 3.6)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol


@dataclass(frozen=True)
class LLMResult:
    text: str
    model: str
    input_tokens: int = 0
    output_tokens: int = 0


class LLMClient(Protocol):
    """Minimal interface used by the extraction pipeline and practice room."""

    async def extract(
        self,
        schema: dict[str, Any],
        prompt_vars: dict[str, str],
        model: str | None = None,
    ) -> LLMResult:
        """Ask for one JSON object that should satisfy `schema`."""
        ...

    async def chat(
        self,
        messages: list[dict[str, str]],
        *,
        model: str | None = None,
        temperature: float | None = None,
    ) -> LLMResult:
        """One non-streaming completion."""
        ...
"""Deterministic fake client for tests (docs/10 3.6)."""

from __future__ import annotations

from collections.abc import AsyncIterator, Iterable
from typing import Any

from .errors import LLMUnavailable
from .types import LLMResult


class FakeLLMClient:
    """Returns queued results and records every call."""

    def __init__(self, responses: Iterable[LLMResult] | None = None) -> None:
        self._responses = list(responses or [])
        self.calls: list[dict[str, Any]] = []

    def queue(self, *results: LLMResult) -> None:
        self._responses.extend(results)

    async def extract(
        self,
        schema: dict[str, Any],
        prompt_vars: dict[str, str],
        model: str | None = None,
    ) -> LLMResult:
        self.calls.append(
            {
                "kind": "extract",
                "schema": schema,
                "prompt_vars": prompt_vars,
                "model": model,
            }
        )
        return self._next()

    async def extract_image(
        self,
        image_base64: str,
        mime_type: str,
        schema: dict[str, Any],
        prompt_vars: dict[str, str],
        model: str | None = None,
    ) -> LLMResult:
        self.calls.append(
            {
                "kind": "extract_image",
                "mime_type": mime_type,
                "image_bytes_len": len(image_base64),
                "schema": schema,
                "prompt_vars": prompt_vars,
                "model": model,
            }
        )
        return self._next()

    async def chat(
        self,
        messages: list[dict[str, str]],
        *,
        model: str | None = None,
        temperature: float | None = None,
    ) -> LLMResult:
        self.calls.append(
            {
                "kind": "chat",
                "messages": messages,
                "model": model,
                "temperature": temperature,
            }
        )
        return self._next()

    async def stream_chat(
        self,
        messages: list[dict[str, str]],
        *,
        model: str | None = None,
        temperature: float | None = None,
    ) -> AsyncIterator[str]:
        self.calls.append(
            {
                "kind": "stream_chat",
                "messages": messages,
                "model": model,
                "temperature": temperature,
            }
        )
        result = self._next()
        words = result.text.split(" ")
        for idx, word in enumerate(words):
            yield word if idx == 0 else f" {word}"

    def _next(self) -> LLMResult:
        if not self._responses:
            raise LLMUnavailable("FakeLLMClient kehabisan respons")
        return self._responses.pop(0)
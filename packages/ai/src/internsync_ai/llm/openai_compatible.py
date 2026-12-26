"""OpenAI-compatible chat client with retries and streaming (docs/10 3.6)."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator
from typing import Any

import httpx
from tenacity import (
    AsyncRetrying,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

from .errors import LLMResponseError, LLMUnavailable
from .types import LLMResult

RETRYABLE_STATUS = {429, 500, 502, 503, 504}


class _RetryableError(Exception):
    """Internal signal for tenacity; never escapes this module."""


class OpenAICompatibleClient:
    """Works with any provider exposing `/chat/completions` (OpenAI-style).

    Temperature is always 0 and the model name comes from configuration, so no
    provider/model is hard-coded into the pipeline (docs/03 §3.4).
    """

    def __init__(
        self,
        *,
        api_key: str,
        model: str,
        base_url: str = "https://api.openai.com/v1",
        timeout: float = 20.0,
        max_attempts: int = 3,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        if not api_key:
            raise ValueError("LLM_API_KEY kosong")
        self._model = model
        self._max_attempts = max_attempts
        self._client = httpx.AsyncClient(
            base_url=base_url.rstrip("/"),
            timeout=timeout,
            transport=transport,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def __aenter__(self) -> OpenAICompatibleClient:
        return self

    async def __aexit__(self, *_: object) -> None:
        await self.aclose()

    async def extract(
        self,
        schema: dict[str, Any],
        prompt_vars: dict[str, str],
        model: str | None = None,
    ) -> LLMResult:
        system = prompt_vars.get("system")
        user = prompt_vars.get("user")
        if not system or not user:
            raise ValueError("prompt_vars harus berisi 'system' dan 'user'")

        payload = self._payload(
            [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            model,
        )
        payload["response_format"] = {"type": "json_object"}
        response = await self._post("/chat/completions", payload)
        return self._parse(response)

    async def extract_image(
        self,
        image_base64: str,
        mime_type: str,
        schema: dict[str, Any],
        prompt_vars: dict[str, str],
        model: str | None = None,
    ) -> LLMResult:
        """Multimodal JSON extraction for internship posters (OpenAI-compatible image_url)."""
        system = prompt_vars.get("system")
        user = prompt_vars.get("user")
        if not system or not user:
            raise ValueError("prompt_vars harus berisi 'system' dan 'user'")

        payload: dict[str, Any] = {
            "model": model or self._model,
            "temperature": 0,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": user},
                        {
                            "type": "image_url",
                            "image_url": {
                                "url": f"data:{mime_type};base64,{image_base64}"
                            },
                        },
                    ],
                },
            ],
        }
        response = await self._post("/chat/completions", payload)
        return self._parse(response)

    async def chat(
        self,
        messages: list[dict[str, str]],
        *,
        model: str | None = None,
    ) -> LLMResult:
        response = await self._post(
            "/chat/completions", self._payload(messages, model)
        )
        return self._parse(response)

    async def stream_chat(
        self,
        messages: list[dict[str, str]],
        *,
        model: str | None = None,
    ) -> AsyncIterator[str]:
        payload = self._payload(messages, model)
        payload["stream"] = True

        try:
            async with self._client.stream(
                "POST", "/chat/completions", json=payload
            ) as response:
                if response.status_code >= 400:
                    raise LLMResponseError(f"status {response.status_code}")
                async for line in response.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        break
                    try:
                        chunk = json.loads(data)
                        delta = chunk["choices"][0]["delta"].get("content")
                    except (ValueError, KeyError, IndexError, TypeError):
                        raise LLMResponseError("potongan stream tidak dikenal") from None
                    if delta:
                        yield delta
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            raise LLMUnavailable(f"streaming LLM gagal: {exc}") from exc

    def _payload(
        self, messages: list[dict[str, str]], model: str | None
    ) -> dict[str, Any]:
        return {
            "model": model or self._model,
            "messages": messages,
            "temperature": 0,
        }

    async def _post(self, path: str, payload: dict[str, Any]) -> httpx.Response:
        try:
            async for attempt in AsyncRetrying(
                stop=stop_after_attempt(self._max_attempts),
                wait=wait_exponential(multiplier=0.01, max=0.2),
                retry=retry_if_exception_type(_RetryableError),
                reraise=True,
            ):
                with attempt:
                    try:
                        response = await self._client.post(path, json=payload)
                    except (httpx.TransportError, httpx.TimeoutException) as exc:
                        raise _RetryableError(str(exc)) from exc

                    if response.status_code in RETRYABLE_STATUS:
                        raise _RetryableError(f"status {response.status_code}")
                    if response.status_code >= 400:
                        raise LLMResponseError(f"status {response.status_code}")
                    return response
        except _RetryableError as exc:
            raise LLMUnavailable(str(exc)) from exc

        raise LLMUnavailable("permintaan tidak selesai")

    def _parse(self, response: httpx.Response) -> LLMResult:
        try:
            data = response.json()
        except ValueError as exc:
            raise LLMResponseError("respons bukan JSON") from exc

        try:
            content = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as exc:
            raise LLMResponseError("bentuk respons tidak dikenal") from exc
        if not isinstance(content, str):
            raise LLMResponseError("konten bukan teks")

        usage = data.get("usage") or {}
        return LLMResult(
            text=content,
            model=str(data.get("model") or self._model),
            input_tokens=int(usage.get("prompt_tokens") or 0),
            output_tokens=int(usage.get("completion_tokens") or 0),
        )
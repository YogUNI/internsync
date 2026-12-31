"""OpenAI-compatible chat client with multi-key failover, retries and streaming (docs/10 3.6)."""

from __future__ import annotations

import json
import math
from collections.abc import AsyncIterator, Sequence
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
AUTH_FAILOVER_STATUS = {401, 403}


class _RetryableError(Exception):
    """Internal signal for tenacity; never escapes this module."""


class _AuthFailoverError(Exception):
    """Internal signal to rotate to the next key on 401/403."""

    def __init__(self, status_code: int) -> None:
        super().__init__(f"status {status_code}")
        self.status_code = status_code


def _normalize_keys(api_key: str, api_keys: Sequence[str] | None) -> tuple[str, ...]:
    ordered: list[str] = []
    if api_keys is not None:
        for raw in api_keys:
            cleaned = raw.strip()
            if cleaned and cleaned not in ordered:
                ordered.append(cleaned)
    cleaned_single = api_key.strip()
    if cleaned_single and cleaned_single not in ordered:
        ordered.append(cleaned_single)
    return tuple(ordered)


def _resolve_temperature(temperature: float | None) -> float | int:
    if temperature is None:
        return 0
    if (
        isinstance(temperature, bool)
        or not isinstance(temperature, (int, float))
        or math.isnan(temperature)
        or math.isinf(temperature)
        or not (0.0 <= float(temperature) <= 2.0)
    ):
        raise ValueError("temperature harus berada dalam rentang 0.0 sampai 2.0")
    return float(temperature)


class OpenAICompatibleClient:
    """Works with any provider exposing `/chat/completions` (OpenAI-style).

    Default temperature is 0 and `extract()`/`extract_image()` are always locked
    to 0 for deterministic extraction (docs/03 §3.4). `chat()` and `stream_chat()`
    accept an optional `temperature` override (0.0..2.0) for conversational flows.
    Supports automatic multi-key failover on 429/5xx/timeouts/auth errors
    without ever exposing API key material in logs or error messages.
    """

    def __init__(
        self,
        *,
        api_key: str = "",
        api_keys: Sequence[str] | None = None,
        model: str,
        base_url: str = "https://api.openai.com/v1",
        timeout: float = 20.0,
        max_attempts: int = 3,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        keys = _normalize_keys(api_key, api_keys)
        if not keys:
            raise ValueError("LLM_API_KEY kosong")
        self._api_keys: tuple[str, ...] = keys
        self._key_index: int = 0
        self._model = model
        self._max_attempts = max_attempts
        self._client = httpx.AsyncClient(
            base_url=base_url.rstrip("/"),
            timeout=timeout,
            transport=transport,
            headers={"Content-Type": "application/json"},
        )

    @property
    def key_count(self) -> int:
        return len(self._api_keys)

    def _current_headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self._api_keys[self._key_index]}"}

    def _rotate_key(self) -> None:
        if len(self._api_keys) > 1:
            self._key_index = (self._key_index + 1) % len(self._api_keys)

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
        temperature: float | None = None,
    ) -> LLMResult:
        response = await self._post(
            "/chat/completions",
            self._payload(messages, model, temperature=temperature),
        )
        return self._parse(response)

    async def stream_chat(
        self,
        messages: list[dict[str, str]],
        *,
        model: str | None = None,
        temperature: float | None = None,
    ) -> AsyncIterator[str]:
        payload = self._payload(messages, model, temperature=temperature)
        payload["stream"] = True

        attempts = len(self._api_keys)
        for attempt_idx in range(attempts):
            yielded_any = False
            has_more_keys = attempt_idx + 1 < attempts
            try:
                async with self._client.stream(
                    "POST",
                    "/chat/completions",
                    json=payload,
                    headers=self._current_headers(),
                ) as response:
                    status = response.status_code
                    if (
                        status in RETRYABLE_STATUS or status in AUTH_FAILOVER_STATUS
                    ) and has_more_keys:
                        self._rotate_key()
                        continue
                    if status in RETRYABLE_STATUS:
                        raise LLMUnavailable(f"status {status}")
                    if status >= 400:
                        raise LLMResponseError(f"status {status}")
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
                            raise LLMResponseError(
                                "potongan stream tidak dikenal"
                            ) from None
                        if delta:
                            yielded_any = True
                            yield delta
                    return
            except (httpx.TimeoutException, httpx.TransportError) as exc:
                if not yielded_any and has_more_keys:
                    self._rotate_key()
                    continue
                raise LLMUnavailable(
                    f"streaming LLM gagal: {type(exc).__name__}"
                ) from exc

    def _payload(
        self,
        messages: list[dict[str, str]],
        model: str | None,
        *,
        temperature: float | None = None,
    ) -> dict[str, Any]:
        return {
            "model": model or self._model,
            "messages": messages,
            "temperature": _resolve_temperature(temperature),
        }

    async def _post(self, path: str, payload: dict[str, Any]) -> httpx.Response:
        total_attempts = max(self._max_attempts, len(self._api_keys))
        tried_auth_indices: set[int] = set()
        try:
            async for attempt in AsyncRetrying(
                stop=stop_after_attempt(total_attempts),
                wait=wait_exponential(multiplier=0.01, max=0.2),
                retry=retry_if_exception_type((_RetryableError, _AuthFailoverError)),
                reraise=True,
            ):
                with attempt:
                    active_idx = self._key_index
                    try:
                        response = await self._client.post(
                            path,
                            json=payload,
                            headers=self._current_headers(),
                        )
                    except (httpx.TransportError, httpx.TimeoutException) as exc:
                        self._rotate_key()
                        raise _RetryableError(type(exc).__name__) from exc

                    if response.status_code in RETRYABLE_STATUS:
                        self._rotate_key()
                        raise _RetryableError(f"status {response.status_code}")
                    if response.status_code in AUTH_FAILOVER_STATUS:
                        tried_auth_indices.add(active_idx)
                        if len(tried_auth_indices) < len(self._api_keys):
                            self._rotate_key()
                            raise _AuthFailoverError(response.status_code)
                        raise LLMResponseError(f"status {response.status_code}")
                    if response.status_code >= 400:
                        raise LLMResponseError(f"status {response.status_code}")
                    return response
        except _AuthFailoverError as exc:
            raise LLMResponseError(f"status {exc.status_code}") from exc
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

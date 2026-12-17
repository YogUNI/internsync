"""Tests for the OpenAI-compatible client using MockTransport (docs/10 3.6)."""

from __future__ import annotations

import json

import httpx
import pytest

from internsync_ai.llm import (
    LLMResponseError,
    LLMUnavailable,
    OpenAICompatibleClient,
)

PAYLOAD = {
    "model": "test-model",
    "choices": [{"message": {"content": '{"position": "PR Intern"}'}}],
    "usage": {"prompt_tokens": 120, "completion_tokens": 30},
}


def make_client(handler, **kwargs) -> OpenAICompatibleClient:
    return OpenAICompatibleClient(
        api_key="test-key",
        model="test-model",
        base_url="https://llm.test/v1",
        transport=httpx.MockTransport(handler),
        **kwargs,
    )


async def test_extract_sends_schema_request() -> None:
    captured: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured.append(request)
        return httpx.Response(200, json=PAYLOAD)

    client = make_client(handler)
    result = await client.extract(
        {"type": "object"}, {"system": "Sistem", "user": "Lowongan"}, model="override"
    )
    await client.aclose()

    body = json.loads(captured[0].content)
    assert captured[0].headers["authorization"] == "Bearer test-key"
    assert captured[0].url.path == "/v1/chat/completions"
    assert body["model"] == "override"
    assert body["temperature"] == 0
    assert body["response_format"] == {"type": "json_object"}
    assert body["messages"][0] == {"role": "system", "content": "Sistem"}
    assert result.text == '{"position": "PR Intern"}'
    assert result.input_tokens == 120
    assert result.output_tokens == 30


async def test_retries_server_errors_then_succeeds() -> None:
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            return httpx.Response(500, json={"error": "boom"})
        return httpx.Response(200, json=PAYLOAD)

    client = make_client(handler, max_attempts=3)
    result = await client.chat([{"role": "user", "content": "halo"}])
    await client.aclose()

    assert calls == 2
    assert result.model == "test-model"


async def test_gives_up_after_retries() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503)

    client = make_client(handler, max_attempts=2)
    with pytest.raises(LLMUnavailable) as excinfo:
        await client.chat([{"role": "user", "content": "halo"}])
    await client.aclose()
    assert excinfo.value.code == "llm_unavailable"


async def test_client_errors_are_not_retried() -> None:
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        return httpx.Response(400, json={"error": "bad"})

    client = make_client(handler)
    with pytest.raises(LLMResponseError):
        await client.chat([{"role": "user", "content": "halo"}])
    await client.aclose()
    assert calls == 1


async def test_malformed_body_raises() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=b"bukan json")

    client = make_client(handler)
    with pytest.raises(LLMResponseError):
        await client.chat([{"role": "user", "content": "halo"}])
    await client.aclose()


async def test_stream_chat_yields_deltas() -> None:
    body = (
        'data: {"choices": [{"delta": {"content": "Halo"}}]}\n\n'
        'data: {"choices": [{"delta": {"content": " dunia"}}]}\n\n'
        "data: [DONE]\n\n"
    )

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200, content=body.encode(), headers={"content-type": "text/event-stream"}
        )

    client = make_client(handler)
    chunks = [chunk async for chunk in client.stream_chat([{"role": "user", "content": "hai"}])]
    await client.aclose()

    assert chunks == ["Halo", " dunia"]


def test_api_key_is_required() -> None:
    with pytest.raises(ValueError):
        OpenAICompatibleClient(api_key="", model="m")
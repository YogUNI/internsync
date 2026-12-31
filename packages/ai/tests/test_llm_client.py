"""Tests for the OpenAI-compatible client using MockTransport (docs/10 3.6)."""

from __future__ import annotations

import json

import httpx
import pytest

from internsync_ai.llm import (
    FakeLLMClient,
    LLMResponseError,
    LLMResult,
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


async def test_multi_key_rotates_on_429_and_sticks_to_healthy_key() -> None:
    seen_auth: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        auth = request.headers["authorization"]
        seen_auth.append(auth)
        if auth == "Bearer secret-key-1":
            return httpx.Response(429, json={"error": "rate_limit"})
        return httpx.Response(200, json=PAYLOAD)

    async with OpenAICompatibleClient(
        api_keys=["secret-key-1", "secret-key-2", "secret-key-1"],
        model="test-model",
        base_url="https://llm.test/v1",
        transport=httpx.MockTransport(handler),
        max_attempts=3,
    ) as client:
        assert client.key_count == 2
        first = await client.chat([{"role": "user", "content": "halo"}])
        second = await client.chat([{"role": "user", "content": "lagi"}])

    assert first.model == "test-model"
    assert second.model == "test-model"
    # First call tried key-1 (429) -> rotated to key-2 (200); second call stayed on key-2.
    assert seen_auth == [
        "Bearer secret-key-1",
        "Bearer secret-key-2",
        "Bearer secret-key-2",
    ]


async def test_multi_key_rotates_on_timeout_and_never_leaks_key_in_error() -> None:
    seen_auth: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        auth = request.headers["authorization"]
        seen_auth.append(auth)
        if auth == "Bearer sk-alpha-999":
            raise httpx.ReadTimeout("timed out")
        return httpx.Response(200, json=PAYLOAD)

    async with OpenAICompatibleClient(
        api_keys=["sk-alpha-999", "sk-beta-888"],
        model="test-model",
        base_url="https://llm.test/v1",
        transport=httpx.MockTransport(handler),
        max_attempts=2,
    ) as client:
        result = await client.chat([{"role": "user", "content": "uji"}])

    assert result.text == '{"position": "PR Intern"}'
    assert seen_auth == ["Bearer sk-alpha-999", "Bearer sk-beta-888"]

    # When every key fails, no key material ever appears in the raised exception.
    def always_fail(request: httpx.Request) -> httpx.Response:
        return httpx.Response(429, json={"error": "quota"})

    async with OpenAICompatibleClient(
        api_keys=["sk-secret-one", "sk-secret-two"],
        model="test-model",
        base_url="https://llm.test/v1",
        transport=httpx.MockTransport(always_fail),
        max_attempts=2,
    ) as client:
        with pytest.raises(LLMUnavailable) as excinfo:
            await client.chat([{"role": "user", "content": "uji"}])

    msg = str(excinfo.value)
    assert "sk-secret-one" not in msg
    assert "sk-secret-two" not in msg


async def test_multi_key_rotates_on_401_to_backup_key() -> None:
    seen_auth: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        auth = request.headers["authorization"]
        seen_auth.append(auth)
        if auth == "Bearer revoked-key":
            return httpx.Response(401, json={"error": "invalid_api_key"})
        return httpx.Response(200, json=PAYLOAD)

    async with OpenAICompatibleClient(
        api_keys=["revoked-key", "good-key"],
        model="test-model",
        base_url="https://llm.test/v1",
        transport=httpx.MockTransport(handler),
        max_attempts=3,
    ) as client:
        result = await client.chat([{"role": "user", "content": "halo"}])

    assert result.model == "test-model"
    assert seen_auth == ["Bearer revoked-key", "Bearer good-key"]

    # All keys revoked -> raises LLMResponseError (not LLMUnavailable).
    def all_401(request: httpx.Request) -> httpx.Response:
        return httpx.Response(401)

    async with OpenAICompatibleClient(
        api_keys=["bad-1", "bad-2"],
        model="test-model",
        base_url="https://llm.test/v1",
        transport=httpx.MockTransport(all_401),
    ) as client:
        with pytest.raises(LLMResponseError):
            await client.chat([{"role": "user", "content": "halo"}])


async def test_stream_chat_rotates_on_429_before_first_byte() -> None:
    seen_auth: list[str] = []
    sse_body = (
        'data: {"choices": [{"delta": {"content": "Siap"}}]}\n\n'
        'data: {"choices": [{"delta": {"content": " magang"}}]}\n\n'
        "data: [DONE]\n\n"
    )

    def handler(request: httpx.Request) -> httpx.Response:
        auth = request.headers["authorization"]
        seen_auth.append(auth)
        if auth == "Bearer stream-k1":
            return httpx.Response(429)
        return httpx.Response(
            200,
            content=sse_body.encode(),
            headers={"content-type": "text/event-stream"},
        )

    async with OpenAICompatibleClient(
        api_keys=["stream-k1", "stream-k2"],
        model="test-model",
        base_url="https://llm.test/v1",
        transport=httpx.MockTransport(handler),
    ) as client:
        chunks = [
            chunk async for chunk in client.stream_chat([{"role": "user", "content": "hai"}])
        ]

    assert chunks == ["Siap", " magang"]
    assert seen_auth == ["Bearer stream-k1", "Bearer stream-k2"]


async def test_temperature_defaults_to_zero_and_supports_optional_chat_override() -> None:
    captured_bodies: list[dict[str, object]] = []
    sse_body = (
        'data: {"choices": [{"delta": {"content": "Halo"}}]}\n\n'
        "data: [DONE]\n\n"
    )

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        captured_bodies.append(body)
        if body.get("stream"):
            return httpx.Response(
                200,
                content=sse_body.encode(),
                headers={"content-type": "text/event-stream"},
            )
        return httpx.Response(200, json=PAYLOAD)

    async with make_client(handler) as client:
        # Extraction methods stay strictly locked to temperature=0
        await client.extract({"type": "object"}, {"system": "S", "user": "U"})
        await client.extract_image(
            "AAAA", "image/png", {"type": "object"}, {"system": "S", "user": "U"}
        )
        # chat & stream_chat default to 0 when omitted
        await client.chat([{"role": "user", "content": "halo"}])
        _ = [c async for c in client.stream_chat([{"role": "user", "content": "halo"}])]
        # chat & stream_chat forward explicit conversational temperature
        await client.chat([{"role": "user", "content": "halo"}], temperature=0.45)
        _ = [
            c
            async for c in client.stream_chat(
                [{"role": "user", "content": "halo"}], temperature=0.45
            )
        ]

        # Out-of-range temperatures are rejected safely before hitting network
        for bad_temp in (-0.1, 2.1, float("nan"), float("inf")):
            with pytest.raises(ValueError, match="temperature"):
                await client.chat([{"role": "user", "content": "halo"}], temperature=bad_temp)
            with pytest.raises(ValueError, match="temperature"):
                async for _ in client.stream_chat(
                    [{"role": "user", "content": "halo"}], temperature=bad_temp
                ):
                    pass

    assert [b["temperature"] for b in captured_bodies] == [0, 0, 0, 0, 0.45, 0.45]


async def test_fake_llm_client_records_optional_temperature() -> None:
    fake = FakeLLMClient(
        [
            LLMResult(text="satu", model="fake"),
            LLMResult(text="dua tiga", model="fake"),
        ]
    )
    await fake.chat([{"role": "user", "content": "a"}], temperature=0.45)
    chunks = [
        c
        async for c in fake.stream_chat(
            [{"role": "user", "content": "b"}], temperature=0.45
        )
    ]
    assert chunks == ["dua", " tiga"]
    assert fake.calls[0]["temperature"] == 0.45
    assert fake.calls[1]["temperature"] == 0.45

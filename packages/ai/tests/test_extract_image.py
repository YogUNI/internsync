"""Tests for multimodal poster extraction (Batch 5)."""

from __future__ import annotations

import json

import httpx
import pytest

from internsync_ai.llm import FakeLLMClient, LLMResult, OpenAICompatibleClient
from internsync_ai.tier3_llm.extract_image import extract_from_image


@pytest.mark.asyncio
async def test_openai_compatible_extract_image_sends_multimodal_payload() -> None:
    captured: list[dict[str, object]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured.append(json.loads(request.content.decode("utf-8")))
        return httpx.Response(
            200,
            json={
                "model": "gemini-3.5-flash-lite",
                "choices": [{"message": {"content": "{}"}}],
                "usage": {"prompt_tokens": 120, "completion_tokens": 30},
            },
        )

    async with OpenAICompatibleClient(
        base_url="https://api.example.test/v1",
        api_key="test-key",
        model="gemini-3.5-flash-lite",
        transport=httpx.MockTransport(handler),
    ) as client:
        res = await client.extract_image(
            "aGVsbG8=",
            "image/png",
            {"type": "object"},
            {"system": "Sistem", "user": "Baca poster"},
        )

    assert res.model == "gemini-3.5-flash-lite"
    assert len(captured) == 1
    messages = captured[0]["messages"]
    assert isinstance(messages, list)
    user_content = messages[1]["content"]
    assert user_content[1]["type"] == "image_url"
    assert user_content[1]["image_url"]["url"] == "data:image/png;base64,aGVsbG8="


@pytest.mark.asyncio
async def test_extract_from_image_validates_and_normalizes_requirements() -> None:
    fake = FakeLLMClient(
        [
            LLMResult(
                text=json.dumps(
                    {
                        "position": {
                            "value": "Social Media Intern",
                            "status": "ditemukan",
                            "confidence": 0.95,
                            "evidence": [{"quote": "Social Media Intern"}],
                        },
                        "min_semester": {
                            "value": "akhir",
                            "status": "ditemukan",
                            "confidence": 0.9,
                            "evidence": [{"quote": "Mahasiswa tingkat akhir"}],
                        },
                        "required_documents": {
                            "value": ["CV terbaru", "Portofolio"],
                            "status": "ditemukan",
                            "confidence": 0.9,
                            "evidence": [{"quote": "CV & Portofolio"}],
                        },
                    }
                ),
                model="gemini-3.5-flash-lite",
                input_tokens=200,
                output_tokens=60,
            )
        ]
    )
    out = await extract_from_image(fake, "aGVsbG8=", "image/png")
    assert out.requirements.position.value == "Social Media Intern"
    assert out.requirements.min_semester.value == "akhir"
    assert out.requirements.required_documents.value == ["cv", "portofolio"]
    assert "vision" in out.pipeline_version
    assert len(fake.calls) == 1
    assert fake.calls[0]["kind"] == "extract_image"

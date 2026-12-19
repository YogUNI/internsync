"""Tests for Tier 3 extraction and retry (docs/03 §3.4)."""

from __future__ import annotations

import json

import pytest

from internsync_ai.llm import FakeLLMClient, LLMResponseError, LLMResult
from internsync_ai.tier3_llm.extract import extract_fields

TEXT = "Posisi: PR Intern di PT Contoh Komunikasi."


def response(payload: dict) -> LLMResult:
    return LLMResult(text=json.dumps(payload), model="fake", input_tokens=10, output_tokens=5)


def position_payload(quote: str = "PR Intern") -> dict:
    return {
        "position": {
            "value": "PR Intern",
            "status": "ditemukan",
            "confidence": 0.9,
            "evidence": [{"quote": quote}],
        }
    }


async def test_extracts_only_requested_fields() -> None:
    fake = FakeLLMClient([response(position_payload())])
    result = await extract_fields(fake, TEXT, ["position"])

    assert result.fields["position"].value == "PR Intern"
    assert len(result.results) == 1
    assert fake.calls[0]["kind"] == "extract"
    assert "position" in fake.calls[0]["prompt_vars"]["user"]


async def test_retries_once_with_validation_error() -> None:
    fake = FakeLLMClient(
        [
            LLMResult(text="bukan json", model="fake"),
            response(position_payload()),
        ]
    )
    result = await extract_fields(fake, TEXT, ["position"])

    assert result.fields["position"].value == "PR Intern"
    assert len(fake.calls) == 2
    assert "Kesalahan validasi" in fake.calls[1]["prompt_vars"]["user"]


async def test_gives_up_after_two_invalid_answers() -> None:
    fake = FakeLLMClient(
        [
            LLMResult(text="bukan json", model="fake"),
            LLMResult(text="masih bukan json", model="fake"),
        ]
    )
    with pytest.raises(LLMResponseError):
        await extract_fields(fake, TEXT, ["position"])
    assert len(fake.calls) == 2


async def test_no_missing_fields_makes_no_call() -> None:
    fake = FakeLLMClient()
    result = await extract_fields(fake, TEXT, [])
    assert result.fields == {}
    assert fake.calls == []


async def test_schema_errors_trigger_retry() -> None:
    fake = FakeLLMClient(
        [
            response({"tidak_ada": {"value": 1}}),
            response(position_payload()),
        ]
    )
    result = await extract_fields(fake, TEXT, ["position"])
    assert result.fields["position"].value == "PR Intern"
    assert len(fake.calls) == 2
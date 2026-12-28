"""Tests for multi-key LLM wiring, fail-safe Tier 2 NER loading, and client shutdown."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient
from internsync_ai.llm import OpenAICompatibleClient
from internsync_ai.models import Evidence, Field

from app.config import Settings
from app.extraction_service import ExtractionService
from app.providers import build_llm_client, build_ner_model
from app.schemas.extraction import ExtractionRequest


def test_settings_llm_api_keys_list_merges_and_deduplicates() -> None:
    settings = Settings(
        llm_api_key="key-primary",
        llm_api_keys=" key-1, key-2 , key-primary \n key-3 ",
    )
    assert settings.llm_api_keys_list == ["key-1", "key-2", "key-primary", "key-3"]


def test_build_llm_client_wires_multi_key_failover() -> None:
    settings = Settings(
        llm_api_keys="k1, k2",
        llm_api_key="k3",
        llm_model_extract="gemini-3.5-flash-lite",
        llm_base_url="https://api.example.test/v1",
    )
    client = build_llm_client(settings)
    assert isinstance(client, OpenAICompatibleClient)
    assert client.key_count == 3


def test_build_ner_model_empty_and_missing_path_are_fail_safe(
    caplog: pytest.LogCaptureFixture,
) -> None:
    assert build_ner_model(Settings(ner_model_path="")) is None

    with caplog.at_level("WARNING", logger="internsync.providers"):
        loaded = build_ner_model(Settings(ner_model_path="/path/tidak-ada/ner-onnx"))
    assert loaded is None
    assert any("ner_model_load_failed" in rec.message for rec in caplog.records)


def test_build_ner_model_loads_valid_runner(monkeypatch: pytest.MonkeyPatch) -> None:
    sentinel = object()
    monkeypatch.setattr("app.providers.load_ner_model", lambda path: sentinel)
    assert build_ner_model(Settings(ner_model_path="/tmp/fake-ner")) is sentinel


@pytest.mark.asyncio
async def test_extraction_service_passes_ner_model_into_pipeline() -> None:
    class _StubNer:
        model_id = "indobert-stub-v1"

        def __call__(self, text: str) -> dict[str, Field[Any]]:
            return {
                "company": Field(
                    value="PT Nusantara Cerdas",
                    status="ditemukan",
                    confidence=0.92,
                    evidence=[Evidence(quote="PT Nusantara Cerdas")],
                )
            }

    service = ExtractionService(
        settings=Settings(),
        admin=None,
        client=None,
        usage=None,
        ner=_StubNer(),
        cache=False,
    )
    outcome = await service.create(
        ExtractionRequest(
            source_type="text",
            text="Lowongan Magang di PT Nusantara Cerdas untuk mahasiswa semester 5.",
            save=False,
        ),
        user_id=None,
    )
    assert "ner:indobert-stub-v1" in outcome.pipeline_version
    assert outcome.result["company"]["value"] == "PT Nusantara Cerdas"
    assert outcome.result["company"]["status"] == "ditemukan"


def test_lifespan_closes_llm_client_on_shutdown(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.main import create_app

    closed = False

    class _ClosableClient:
        async def aclose(self) -> None:
            nonlocal closed
            closed = True

    monkeypatch.setattr("app.main.build_llm_client", lambda _s: _ClosableClient())
    monkeypatch.setattr("app.main.build_ner_model", lambda _s: None)

    app = create_app()
    with TestClient(app) as live:
        assert live.get("/healthz").status_code == 200
        assert closed is False
    assert closed is True

"""Tests for multimodal poster extraction (Batch 5)."""

from __future__ import annotations

import json

import httpx
import pytest

from internsync_ai.llm import FakeLLMClient, LLMResult, OpenAICompatibleClient
from internsync_ai.models import Evidence, Field, JobRequirements
from internsync_ai.tier3_llm.extract_image import (
    extract_from_image,
    verify_image_evidence,
)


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


def test_verify_image_evidence_drops_fields_without_real_quotes() -> None:
    req = JobRequirements(
        position=Field(
            value="UI/UX Intern",
            status="ditemukan",
            confidence=0.95,
            evidence=[Evidence(quote="Open Recruitment UI/UX Intern")],
        ),
        company=Field(
            value="PT Tebakan",
            status="ditemukan",
            confidence=0.9,
            evidence=[],
        ),
        min_gpa=Field(
            value=3.0,
            status="ditemukan",
            confidence=0.85,
            evidence=[Evidence(quote="N/A"), Evidence(quote="---")],
        ),
        deadline=Field(
            value="2027-01-20",
            status="ambigu",
            confidence=0.6,
            evidence=[Evidence(quote="lihat poster")],
        ),
        location=Field(
            value="Jakarta",
            status="ambigu",
            confidence=0.65,
            evidence=[Evidence(quote="Jakarta (hybrid/onsite)")],
        ),
        required_skills=Field(
            value=["figma"],
            status="ditemukan",
            confidence=0.9,
            evidence=[Evidence(quote="tidak ada"), Evidence(quote="Menguasai Figma")],
        ),
        benefits=Field(
            value=[],
            status="ditemukan",
            confidence=0.8,
            evidence=[Evidence(quote="Fasilitas menarik")],
        ),
        contact=Field(
            value="stray@example.com",
            status="tidak_disebutkan",
            confidence=0.4,
            evidence=[Evidence(quote="kontak")],
        ),
    )

    verified = verify_image_evidence(req)

    # Valid field stays intact
    assert verified.position.status == "ditemukan"
    assert verified.position.value == "UI/UX Intern"
    assert verified.position.confidence == 0.95

    # Missing or placeholder quotes -> demoted to tidak_disebutkan
    assert verified.company.status == "tidak_disebutkan"
    assert verified.company.value is None
    assert verified.company.evidence == []
    assert verified.company.confidence <= 0.2

    assert verified.min_gpa.status == "tidak_disebutkan"
    assert verified.min_gpa.value is None
    assert verified.min_gpa.evidence == []

    # Ambiguous without real quote -> demoted; with real quote -> preserved
    assert verified.deadline.status == "tidak_disebutkan"
    assert verified.deadline.value is None
    assert verified.location.status == "ambigu"
    assert verified.location.value == "Jakarta"

    # Mixed evidence keeps only valid quote and caps confidence
    assert verified.required_skills.status == "ditemukan"
    assert [e.quote for e in verified.required_skills.evidence] == ["Menguasai Figma"]
    assert verified.required_skills.confidence <= 0.5

    # Empty list value on ditemukan -> demoted
    assert verified.benefits.status == "tidak_disebutkan"
    assert verified.benefits.value is None

    # Stray value/evidence on tidak_disebutkan -> cleaned
    assert verified.contact.status == "tidak_disebutkan"
    assert verified.contact.value is None
    assert verified.contact.evidence == []


@pytest.mark.parametrize(
    "placeholder",
    [
        "-",
        "...",
        "???",
        "N/A",
        "none",
        "tidak ada",
        "tidak disebutkan",
        "tidak_disebutkan",
        "lihat poster",
        "poster",
    ],
)
def test_verify_image_evidence_rejects_placeholder_quotes(placeholder: str) -> None:
    req = JobRequirements(
        company=Field(
            value="PT Contoh",
            status="ditemukan",
            confidence=0.9,
            evidence=[Evidence(quote=placeholder)],
        )
    )
    verified = verify_image_evidence(req)
    assert verified.company.status == "tidak_disebutkan"
    assert verified.company.value is None
    assert verified.company.evidence == []


@pytest.mark.asyncio
async def test_extract_from_image_demotes_ungrounded_fields_end_to_end() -> None:
    fake = FakeLLMClient(
        [
            LLMResult(
                text=json.dumps(
                    {
                        "position": {
                            "value": "Data Analyst Intern",
                            "status": "ditemukan",
                            "confidence": 0.95,
                            "evidence": [{"quote": "Data Analyst Intern"}],
                        },
                        "min_gpa": {
                            "value": 3.25,
                            "status": "ditemukan",
                            "confidence": 0.88,
                            "evidence": [],
                        },
                        "min_semester": {
                            "value": 5,
                            "status": "ditemukan",
                            "confidence": 0.9,
                            "evidence": [{"quote": "5"}],
                        },
                        "location": {
                            "value": "Bandung",
                            "status": "ditemukan",
                            "confidence": 0.8,
                            "evidence": [{"quote": "tidak disebutkan"}],
                        },
                    }
                ),
                model="gemini-3.5-flash-lite",
                input_tokens=180,
                output_tokens=70,
            )
        ]
    )

    out = await extract_from_image(fake, "aGVsbG8=", "image/png")

    assert out.requirements.position.status == "ditemukan"
    assert out.requirements.position.value == "Data Analyst Intern"
    # Single numeric token from a table cell is still valid alphanumeric evidence
    assert out.requirements.min_semester.status == "ditemukan"
    assert out.requirements.min_semester.value == 5
    # Ungrounded guesses are demoted to tidak_disebutkan (Golden Rule #2)
    assert out.requirements.min_gpa.status == "tidak_disebutkan"
    assert out.requirements.min_gpa.value is None
    assert out.requirements.location.status == "tidak_disebutkan"
    assert out.requirements.location.value is None

"""Guide extraction through the API service (docs/10 5.2)."""

from __future__ import annotations

import json
import uuid
from typing import Any

import pytest
from internsync_ai.llm import FakeLLMClient, LLMResult

from app.config import Settings
from app.errors import ProblemError
from app.extraction_service import GUIDE_PIPELINE_VERSION, ExtractionService, normalize_source_text
from app.schemas.extraction import ExtractionRequest

USER_ID = uuid.UUID("11111111-2222-3333-4444-555555555555")
EXTRACTION_ID = uuid.UUID("33333333-4444-5555-6666-777777777777")

TEXT = """Panduan Magang UMB 2026
1. Mahasiswa wajib mengisi formulir permohonan magang di SIAKAD.
2. Minta surat pengantar ke bagian akademik minimal dua minggu sebelum mulai.
"""

STEPS = {
    "title": "Panduan Magang UMB 2026",
    "steps": [
        {
            "title": "Isi formulir permohonan magang di SIAKAD",
            "description": None,
            "kind": "pelaporan",
            "lead_time_days": None,
            "documents": [],
            "evidence": [{"quote": "mengisi formulir permohonan magang di SIAKAD"}],
        },
        {
            "title": "Minta surat pengantar ke bagian akademik",
            "description": None,
            "kind": "persetujuan",
            "lead_time_days": 14,
            "documents": ["surat_pengantar"],
            "evidence": [
                {"quote": "surat pengantar ke bagian akademik minimal dua minggu"}
            ],
        },
    ],
}


def llm(payload: object) -> LLMResult:
    return LLMResult(
        text=json.dumps(payload), model="test", input_tokens=10, output_tokens=10
    )


class FakeAdmin:
    def __init__(self) -> None:
        self.inserted: list[tuple[str, list[dict[str, Any]]]] = []
        self.selects: list[tuple[str, dict[str, str]]] = []

    async def select(
        self, table: str, *, params: dict[str, str], limit: int = 100
    ) -> list[dict[str, Any]]:
        self.selects.append((table, params))
        return []

    async def insert(
        self, table: str, rows: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        self.inserted.append((table, rows))
        return [{**rows[0], "id": str(EXTRACTION_ID)}]


def service(
    *, client: FakeLLMClient | None, admin: FakeAdmin | None = None
) -> ExtractionService:
    return ExtractionService(
        settings=Settings(llm_model_extract="model-uji"),
        admin=admin,  # type: ignore[arg-type]
        client=client,
        usage=None,
    )


def guide_request() -> ExtractionRequest:
    return ExtractionRequest(doc_kind="panduan", source_type="text", text=TEXT)


def test_normalize_source_text_accepts_guides() -> None:
    assert normalize_source_text(guide_request()) == TEXT.strip()


async def test_guide_extraction_is_stored_with_its_own_pipeline_version() -> None:
    admin = FakeAdmin()
    outcome = await service(
        client=FakeLLMClient([llm(STEPS)]), admin=admin
    ).create(guide_request(), user_id=USER_ID)

    assert outcome.pipeline_version == GUIDE_PIPELINE_VERSION
    assert [step["title"] for step in outcome.result["steps"]] == [
        "Isi formulir permohonan magang di SIAKAD",
        "Minta surat pengantar ke bagian akademik",
    ]
    assert outcome.result["steps"][1]["documents"] == ["surat_pengantar"]
    assert outcome.id == EXTRACTION_ID

    table, rows = admin.inserted[0]
    assert table == "extractions"
    assert rows[0]["doc_kind"] == "panduan"
    assert rows[0]["pipeline_version"] == GUIDE_PIPELINE_VERSION
    assert rows[0]["result"]["steps"][0]["kind"] == "pelaporan"


async def test_guide_cache_is_scoped_to_the_document_kind() -> None:
    admin = FakeAdmin()
    await service(client=FakeLLMClient([llm(STEPS)]), admin=admin).create(
        guide_request(), user_id=USER_ID
    )
    _, params = admin.selects[0]
    assert params["doc_kind"] == "eq.panduan"
    assert params["user_id"] == f"eq.{USER_ID}"


async def test_guide_without_an_llm_is_502() -> None:
    with pytest.raises(ProblemError) as excinfo:
        await service(client=None).create(guide_request(), user_id=USER_ID)
    assert excinfo.value.status == 502
    assert excinfo.value.code == "llm_unavailable"


async def test_guide_with_fabricated_steps_fails_cleanly() -> None:
    fabricated = {
        "steps": [
            {
                "title": "Bayar biaya administrasi 500 ribu",
                "kind": "lainnya",
                "evidence": [{"quote": "biaya administrasi 500 ribu"}],
            }
        ]
    }
    client = FakeLLMClient([llm(fabricated), llm(fabricated)])
    with pytest.raises(ProblemError) as excinfo:
        await service(client=client).create(guide_request(), user_id=USER_ID)
    assert excinfo.value.status >= 500
    assert client.calls and len(client.calls) == 2


async def test_posting_extraction_still_works() -> None:
    posting = {
        "position": {
            "value": "PR Intern",
            "status": "ditemukan",
            "confidence": 0.9,
            "evidence": [{"quote": "Posisi: PR Intern"}],
        }
    }
    outcome = await service(
        client=FakeLLMClient([llm(posting)])
    ).create(
        ExtractionRequest(source_type="text", text="Posisi: PR Intern\nPerusahaan: PT A"),
        user_id=USER_ID,
    )
    assert outcome.pipeline_version != GUIDE_PIPELINE_VERSION
    assert outcome.result["position"]["value"] == "PR Intern"
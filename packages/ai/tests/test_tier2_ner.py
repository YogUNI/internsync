"""Unit tests for Tier 2 NER BIO decoder, span-to-Field normalization, and pipeline integration."""

from __future__ import annotations

from datetime import date
from typing import Any

import pytest

from internsync_ai.llm import FakeLLMClient, LLMResult
from internsync_ai.models import Field
from internsync_ai.pipeline import run
from internsync_ai.tier2_ner import (
    BIO_LABELS,
    ENTITY_LABELS,
    ID2LABEL,
    LABEL2ID,
    decode_bio_tags,
    load_ner_model,
    spans_to_fields,
)


def test_bio_label_table_matches_docs_03_entities() -> None:
    assert len(ENTITY_LABELS) == 14
    assert len(BIO_LABELS) == 1 + 2 * 14
    assert LABEL2ID["O"] == 0
    assert ID2LABEL[LABEL2ID["B-MIN_GPA"]] == "B-MIN_GPA"


def test_decode_bio_tags_and_spans_to_fields_normalizes_all_types() -> None:
    text = (
        "Data Analyst Intern di PT Karya Analitik · Min semester 5 · IPK 3,25 · "
        "Durasi 4 bulan · Deadline 20 November 2026 · CV dan Portofolio · Figma"
    )
    tokens_spec = [
        ("Data", "B-POSITION", 0.95),
        ("Analyst", "I-POSITION", 0.94),
        ("Intern", "I-POSITION", 0.96),
        ("PT", "B-COMPANY", 0.92),
        ("Karya", "I-COMPANY", 0.91),
        ("Analitik", "I-COMPANY", 0.93),
        ("semester 5", "B-MIN_SEMESTER", 0.90),
        ("IPK 3,25", "B-MIN_GPA", 0.95),
        ("4 bulan", "B-DURATION", 0.91),
        ("20 November 2026", "B-DEADLINE", 0.92),
        ("CV", "B-DOCUMENT", 0.95),
        ("Portofolio", "B-DOCUMENT", 0.93),
        ("Figma", "B-SKILL_REQUIRED", 0.90),
    ]
    offsets: list[tuple[int, int]] = [(0, 0)]  # [CLS]
    tags: list[str] = ["O"]
    scores: list[float] = [1.0]
    cursor = 0
    for tok, tag, sc in tokens_spec:
        idx = text.index(tok, cursor)
        offsets.append((idx, idx + len(tok)))
        tags.append(tag)
        scores.append(sc)
        cursor = idx + len(tok)

    spans = decode_bio_tags(text, offsets, tags, scores)
    assert len(spans) == 9

    fields = spans_to_fields(spans, min_confidence=0.70, today=date(2026, 10, 1))
    assert fields["position"].value == "Data Analyst Intern"
    assert fields["company"].value == "PT Karya Analitik"
    assert fields["min_semester"].value == 5
    assert fields["min_gpa"].value == pytest.approx(3.25)
    assert fields["duration_months"].value == pytest.approx(4.0)
    assert fields["deadline"].value == "2026-11-20"
    assert fields["required_documents"].value == ["cv", "portofolio"]
    assert fields["required_skills"].value == ["figma"]
    assert fields["position"].evidence[0].quote == "Data Analyst Intern"


async def test_pipeline_uses_tier2_ner_and_stamps_version() -> None:
    text = "Lowongan Product Intern di Nusantara Tech. Minimal semester 6."

    class _FakeNer:
        model_id = "indobert-v1"

        def __call__(self, cleaned: str) -> dict[str, Field[Any]]:
            pos_start = cleaned.index("Product Intern")
            comp_start = cleaned.index("Nusantara Tech")
            from internsync_ai.models import Evidence

            return {
                "position": Field(
                    value="Product Intern",
                    status="ditemukan",
                    confidence=0.92,
                    evidence=[
                        Evidence(
                            quote="Product Intern",
                            start=pos_start,
                            end=pos_start + len("Product Intern"),
                        )
                    ],
                ),
                "company": Field(
                    value="Nusantara Tech",
                    status="ditemukan",
                    confidence=0.90,
                    evidence=[
                        Evidence(
                            quote="Nusantara Tech",
                            start=comp_start,
                            end=comp_start + len("Nusantara Tech"),
                        )
                    ],
                ),
            }

    client = FakeLLMClient([LLMResult(text="{}", model="gemini-3.5-flash-lite")])
    result = await run(text, client=client, budget_ok=False, ner=_FakeNer())
    assert "tier2" in result.tiers
    assert "ner:indobert-v1" in result.pipeline_version
    assert result.requirements.position.value == "Product Intern"
    assert result.requirements.company.value == "Nusantara Tech"
    assert result.requirements.min_semester.value == 6  # Tier 1 numeric preserved


def test_load_ner_model_returns_none_when_unset() -> None:
    assert load_ner_model(None) is None
    assert load_ner_model("") is None


def test_align_tokens_to_text_and_v1_sliding_windows() -> None:
    from internsync_ai.tier2_ner.onnx_runner import _align_tokens_to_text, _encode_windows

    text = "Lowongan Magang UI/UX Designer di PT Nusantara Digital (Jakarta)."
    tokens = [
        "[CLS]",
        "lowongan",
        "magang",
        "ui",
        "/",
        "u",
        "##x",
        "designer",
        "di",
        "pt",
        "nusantara",
        "digital",
        "(",
        "jakarta",
        ")",
        ".",
        "[SEP]",
    ]
    offsets = _align_tokens_to_text(text, tokens)
    assert offsets[0] == (0, 0)
    assert offsets[-1] == (0, 0)
    assert text[offsets[3][0] : offsets[6][1]] == "UI/UX"
    assert text[offsets[9][0] : offsets[11][1]] == "PT Nusantara Digital"
    assert text[offsets[13][0] : offsets[13][1]] == "Jakarta"

    class _FakeEnc:
        def __init__(self, ids: list[int]) -> None:
            self.ids = ids

    class _FakeV1Tok:
        _vocab = [
            "lowongan",
            "magang",
            "ui",
            "/",
            "u",
            "##x",
            "designer",
            "di",
            "pt",
            "nusantara",
            "digital",
            "(",
            "jakarta",
            ")",
            ".",
        ]

        def encode(self, _text: str, add_special_tokens: bool = True) -> _FakeEnc:
            assert add_special_tokens is False
            return _FakeEnc(list(range(10, 10 + len(self._vocab))))

        def id_to_token(self, idx: int) -> str:
            return self._vocab[idx - 10]

        def token_to_id(self, tok: str) -> int | None:
            return {"[CLS]": 2, "[SEP]": 3}.get(tok)

    windows = _encode_windows(_FakeV1Tok(), text, is_v0=False, max_length=10, stride=2)
    assert len(windows) >= 2
    assert windows[0].ids[0] == 2 and windows[0].ids[-1] == 3
    assert windows[0].offsets[0] == (0, 0) and windows[0].offsets[-1] == (0, 0)
    assert text[windows[-1].offsets[-4][0] : windows[-1].offsets[-4][1]] == "Jakarta"

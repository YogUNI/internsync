"""Tests for document alias normalisation (docs/03 §3.2, docs/09 §2)."""

from __future__ import annotations

import pytest

from internsync_ai.normalize.documents import extract_documents, normalize_document


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("CV", "cv"),
        ("Curriculum Vitae", "cv"),
        ("daftar riwayat hidup", "cv"),
        ("Portofolio", "portofolio"),
        ("portfolio", "portofolio"),
        ("Transkrip Nilai", "transkrip"),
        ("transcript of records", "transkrip"),
        ("KHS", "transkrip"),
        ("transkrip akademik", "transkrip"),
        ("Surat Pengantar", "surat_pengantar"),
        ("surat rekomendasi", "surat_rekomendasi"),
        ("Recommendation Letter", "surat_rekomendasi"),
        ("Motivation Letter", "motivation_letter"),
        ("KTM", "ktm"),
        ("kartu tanda mahasiswa", "ktm"),
        ("Sertifikat", "sertifikat"),
        ("certificate", "sertifikat"),
    ],
)
def test_normalize_document(text: str, expected: str) -> None:
    assert normalize_document(text) == expected


@pytest.mark.parametrize(
    "text",
    ["surat lamaran", "cover letter", "pas foto", ""],
)
def test_unknown_documents_are_not_guessed(text: str) -> None:
    assert normalize_document(text) is None


def test_extract_documents_preserves_order_and_dedupes() -> None:
    text = "Kirim CV, portofolio, dan transkrip nilai. CV boleh PDF."
    assert extract_documents(text) == ["cv", "portofolio", "transkrip"]


def test_extract_documents_handles_multiword_aliases() -> None:
    text = "Lampirkan Surat Pengantar dan surat rekomendasi."
    assert extract_documents(text) == ["surat_pengantar", "surat_rekomendasi"]


def test_extract_documents_ignores_partial_words() -> None:
    assert extract_documents("Hanya perlu rcv dan ktms.") == []
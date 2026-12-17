"""Tests for taxonomy-based major and skill matching (docs/03 §3.2)."""

from __future__ import annotations

import pytest

from internsync_ai.normalize.majors import extract_majors, normalize_major
from internsync_ai.normalize.skills import extract_skills, normalize_skill


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Ilmu Komunikasi", "ilmu komunikasi"),
        ("komunikasi", "ilmu komunikasi"),
        ("Sistem Informasi", "teknik informatika"),
        ("ilmu komputer", "teknik informatika"),
        ("DKV", "desain komunikasi visual"),
        ("Manajemen Bisnis", "manajemen"),
        ("akuntansi", "akuntansi"),
    ],
)
def test_normalize_major_exact_aliases(text: str, expected: str) -> None:
    assert normalize_major(text) == expected


def test_normalize_major_tolerates_typos() -> None:
    assert normalize_major("ilmu komunikasii") == "ilmu komunikasi"


@pytest.mark.parametrize("text", ["Teknik Mesin", "Kedokteran", ""])
def test_unknown_majors_are_not_guessed(text: str) -> None:
    assert normalize_major(text) is None


def test_extract_majors_preserves_order_and_dedupes() -> None:
    text = "Jurusan Ilmu Komunikasi, DKV, atau komunikasi."
    assert extract_majors(text) == ["ilmu komunikasi", "desain komunikasi visual"]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Ms Excel", "excel"),
        ("Microsoft Word", "word"),
        ("PowerPoint", "powerpoint"),
        ("content writing", "copywriting"),
        ("Social Media", "social media management"),
        ("public speaking", "public speaking"),
        ("PostgreSQL", "sql"),
        ("teamwork", "kerja tim"),
    ],
)
def test_normalize_skill_aliases(text: str, expected: str) -> None:
    assert normalize_skill(text) == expected


@pytest.mark.parametrize("text", ["Fotografi", "mengemudi", ""])
def test_unknown_skills_are_not_guessed(text: str) -> None:
    assert normalize_skill(text) is None


def test_extract_skills_preserves_order_and_dedupes() -> None:
    text = "Menguasai Excel, Canva, dan copywriting. Excel nilai plus."
    assert extract_skills(text) == ["excel", "canva", "copywriting"]


def test_extract_skills_ignores_partial_words() -> None:
    assert extract_skills("Nilai excellent dan teamworknya baik") == []

def test_taxonomy_contract_is_loaded() -> None:
    from internsync_ai.taxonomy import load_taxonomy

    data = load_taxonomy()
    assert len(data["skills"]) == 20
    assert len(data["majors"]) == 5

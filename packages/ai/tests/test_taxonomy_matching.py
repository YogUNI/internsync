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


@pytest.mark.parametrize("text", ["Sihir Terapan", "Ilmu Naga", ""])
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


@pytest.mark.parametrize("text", ["sulap kartu", "menunggang kuda", ""])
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
    assert data["version"] >= 2
    assert len(data["skills"]) >= 100
    assert len(data["majors"]) >= 40


def test_taxonomy_has_no_duplicate_keys_or_aliases() -> None:
    from internsync_ai.normalize.text import fold
    from internsync_ai.taxonomy import load_taxonomy

    data = load_taxonomy()
    for section in ("skills", "majors"):
        seen_keys: set[str] = set()
        seen_aliases: dict[str, str] = {}
        for row in data[section]:
            key = fold(str(row["key"]))
            assert key not in seen_keys, f"kunci {section} ganda: {key}"
            seen_keys.add(key)
            for alias in row.get("aliases", []):
                folded = fold(str(alias))
                assert folded != key, f"alias sama dengan kunci di {section}: {alias}"
                assert folded not in seen_aliases, (
                    f"alias {section} ganda: {alias} ({seen_aliases[folded]} vs {key})"
                )
                seen_aliases[folded] = key
        # Pastikan tidak ada alias yang bertabrakan dengan kunci kanonik lain
        overlap = set(seen_aliases).intersection(seen_keys)
        assert not overlap, f"alias menabrak kunci di {section}: {sorted(overlap)}"

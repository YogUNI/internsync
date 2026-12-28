"""Tests for canonical skill/major matching (docs/10 4.1)."""

from __future__ import annotations

import pytest

from internsync_ai.skills import (
    MAJOR_THRESHOLD,
    SKILL_THRESHOLD,
    canonical_major,
    canonical_skill,
    canonical_skills,
    major_group,
    match_major,
    match_skill,
    same_group,
    skill_category,
)


def test_canonical_key_is_exact() -> None:
    match = match_skill("excel")
    assert match is not None
    assert match.key == "excel"
    assert match.via == "exact"
    assert match.score == 100
    assert match.is_exact


def test_alias_matches_without_fuzzy_noise() -> None:
    match = match_skill("Ms Excel")
    assert match is not None
    assert (match.key, match.via) == ("excel", "alias")
    assert canonical_skill("Microsoft Word") == "word"
    assert canonical_skill("hubungan media") == "media relations"


def test_case_spacing_and_punctuation_are_folded() -> None:
    assert canonical_skill("  TEAMWORK. ") == "kerja tim"
    assert canonical_skill("Content   Writing") == "copywriting"


def test_typo_matches_fuzzily_above_threshold() -> None:
    match = match_skill("microsft excel")
    assert match is not None
    assert match.key == "excel"
    assert match.via == "fuzzy"
    assert match.score >= SKILL_THRESHOLD


def test_unknown_skill_is_none() -> None:
    assert canonical_skill("menunggang kuda") is None
    assert match_skill("") is None


def test_skill_category_comes_from_taxonomy() -> None:
    assert skill_category("Excel") == "tools"
    assert skill_category("Media Relations") == "pr"
    assert skill_category("tidak dikenal") is None


def test_canonical_skills_dedupes_and_keeps_order() -> None:
    assert canonical_skills(["Ms Excel", "excel", "Canva", "asing"]) == [
        "excel",
        "canva",
    ]


def test_major_alias_and_group() -> None:
    assert canonical_major("Sistem Informasi") == "teknik informatika"
    assert canonical_major("Ilmu Komputer") == "teknik informatika"
    assert canonical_major("DKV") == "desain komunikasi visual"
    assert major_group("Sistem Informasi") == "teknologi"


def test_major_fuzzy_above_its_threshold() -> None:
    match = match_major("teknik informtika")
    assert match is not None
    assert match.key == "teknik informatika"
    assert match.via == "fuzzy"
    assert match.score >= MAJOR_THRESHOLD


def test_same_group_only_within_a_rumpun() -> None:
    assert same_group("Sistem Informasi", "Teknik Informatika") is True
    assert same_group("Manajemen", "Akuntansi") is True  # both ekonomi
    assert same_group("Ilmu Komunikasi", "Teknik Informatika") is False
    assert same_group("jurusan asing", "Manajemen") is False


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Public Relations", "ilmu komunikasi"),
        ("broadcasting", "ilmu komunikasi"),
        ("administrasi bisnis", "manajemen"),
        ("Teknik Industri", "teknik industri"),
        ("Teknik Mesin", "teknik mesin"),
        ("Psikologi", "psikologi"),
        ("Ilmu Hukum", "hukum"),
        ("Farmasi", "farmasi"),
        ("PWK", "perencanaan wilayah dan kota"),
        ("Sains Data", "sains data"),
        ("Bisnis Digital", "bisnis digital"),
    ],
)
def test_more_major_aliases(text: str, expected: str) -> None:
    assert canonical_major(text) == expected


def test_expanded_major_groups_and_boundaries() -> None:
    assert same_group("Teknik Mesin", "Teknik Industri") is True
    assert same_group("Sains Data", "Teknik Informatika") is True
    assert same_group("Bisnis Digital", "Manajemen") is True
    assert same_group("Farmasi", "Kesehatan Masyarakat") is True
    assert same_group("Teknik Mesin", "Ilmu Hukum") is False
    assert same_group("Farmasi", "Desain Komunikasi Visual") is False


@pytest.mark.parametrize(
    ("a", "b"),
    [
        ("Java", "JavaScript"),
        ("Bahasa C", "C#"),
        ("SQL", "NoSQL"),
        ("Microsoft Excel", "Microsoft PowerPoint"),
        ("Adobe Photoshop", "Adobe Premiere Pro"),
        ("Public Speaking", "Public Relations"),
        ("Copywriting", "Copyright Law"),
        ("Data Entry", "Machine Learning"),
        ("React", "Laravel"),
        ("Android Kotlin", "iOS Swift"),
        ("Google Docs", "PostgreSQL"),
        ("Riset Pasar", "Riset Laboratorium Kimia"),
    ],
)
def test_hard_negative_skill_pairs_never_collide(a: str, b: str) -> None:
    key_a = canonical_skill(a)
    key_b = canonical_skill(b)
    if key_a is not None and key_b is not None:
        assert key_a != key_b, f"tabrakan hard negative: {a!r} vs {b!r} -> {key_a!r}"
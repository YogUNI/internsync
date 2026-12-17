"""Tests for semester normalisation (docs/03 §3.2, docs/09 §2)."""

from __future__ import annotations

import pytest

from internsync_ai.normalize.semester import parse_min_semester


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Mahasiswa minimal semester 5", 5),
        ("Min. semester V", 5),
        ("minimal sem 7", 7),
        ("Semester 5 ke atas", 5),
        ("semester 6 keatas", 6),
        ("Semester 4+", 4),
        ("Semester 5-7", 5),
        ("semester 6 - 8 diperbolehkan", 6),
        ("Semester 5–7", 5),
        ("Mahasiswa semester akhir", "akhir"),
        ("Diutamakan mahasiswa tingkat akhir", "akhir"),
        ("Semester V", 5),
        ("Semester XII", 12),
        ("Dibuka untuk semester 4", 4),
    ],
)
def test_parses_semester_variants(text: str, expected: int | str) -> None:
    field = parse_min_semester(text)
    assert field.status == "ditemukan"
    assert field.value == expected
    assert field.evidence, "kutipan wajib ada"
    quote = field.evidence[0]
    assert text[quote.start or 0 : quote.end or 0] == quote.quote


def test_range_uses_lower_bound() -> None:
    assert parse_min_semester("semester 3-9").value == 3
    assert parse_min_semester("semester 3-9").confidence == pytest.approx(0.9)


@pytest.mark.parametrize(
    "text",
    [
        "Tanpa batas semester",
        "Semester tidak dipersyaratkan",
        "Lowongan ini terbuka untuk semua jurusan",
        "",
    ],
)
def test_missing_or_negated_semester(text: str) -> None:
    field = parse_min_semester(text)
    assert field.value is None
    assert field.status == "tidak_disebutkan"


def test_invalid_values_are_not_guessed() -> None:
    field = parse_min_semester("semester 15")
    assert field.value is None
    assert field.status == "tidak_disebutkan"
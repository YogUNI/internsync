"""Tests for GPA normalisation (docs/03 §3.2, docs/09 §2)."""

from __future__ import annotations

import pytest

from internsync_ai.normalize.ipk import parse_min_gpa


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("IPK minimal 3,00", 3.0),
        ("IPK min. 3.25", 3.25),
        ("IPK ≥ 3,50", 3.5),
        ("IPK >= 3", 3.0),
        ("IPK di atas 3,2", 3.2),
        ("ipk 3", 3.0),
        ("IPK: 3,75", 3.75),
        ("IPK 3,00/4,00", 3.0),
        ("IPK 3,5 dari 4", 3.5),
        ("IPK minimal 3,00. IPK 3,50 diutamakan.", 3.0),
    ],
)
def test_parses_gpa_variants(text: str, expected: float) -> None:
    field = parse_min_gpa(text)
    assert field.status == "ditemukan"
    assert field.value == pytest.approx(expected)
    quote = field.evidence[0]
    assert text[quote.start or 0 : quote.end or 0] == quote.quote


@pytest.mark.parametrize(
    "text",
    ["Tanpa batas IPK", "IPK tidak dipersyaratkan", "Tidak ada syarat IPK", ""],
)
def test_no_gpa_requirement(text: str) -> None:
    field = parse_min_gpa(text)
    assert field.value is None
    assert field.status == "tidak_disebutkan"


@pytest.mark.parametrize(
    ("text", "raw"),
    [("IPK 85", 85.0), ("IPK 3,5 dari 5", 3.5), ("IPK 4,5", 4.5)],
)
def test_other_scales_are_ambiguous(text: str, raw: float) -> None:
    field = parse_min_gpa(text)
    assert field.status == "ambigu"
    assert field.value == pytest.approx(raw)
    assert field.confidence <= 0.6
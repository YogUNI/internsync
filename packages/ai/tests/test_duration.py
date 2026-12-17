"""Tests for duration normalisation (docs/03 §3.2, docs/09 §2)."""

from __future__ import annotations

import pytest

from internsync_ai.normalize.duration import parse_duration


@pytest.mark.parametrize(
    ("text", "months", "ambiguous"),
    [
        ("Durasi 3 bulan", 3.0, False),
        ("magang 6 bulan", 6.0, False),
        ("selama 1,5 bulan", 1.5, False),
        ("6 minggu", 1.4, False),
        ("12 hari", 0.4, False),
        ("1 tahun", 12.0, False),
        ("3 bulan - 6 bulan", 3.0, True),
        ("3–6 bulan", 3.0, True),
        ("2 semester", 12.0, True),
        ("satu semester", 6.0, True),
    ],
)
def test_parses_duration_variants(text: str, months: float, ambiguous: bool) -> None:
    parsed = parse_duration(text)
    assert parsed is not None
    assert parsed.months == pytest.approx(months)
    assert parsed.ambiguous is ambiguous


@pytest.mark.parametrize("text", ["", "segera", "durasi tidak ditentukan"])
def test_missing_duration(text: str) -> None:
    assert parse_duration(text) is None
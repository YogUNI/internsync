"""Tests for date normalisation (docs/03 §3.2, docs/09 §2)."""

from __future__ import annotations

from datetime import date

import pytest

from internsync_ai.normalize.dates import parse_date

TODAY = date(2026, 12, 16)


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("20 November 2026", date(2026, 11, 20)),
        ("20 Nov 2026", date(2026, 11, 20)),
        ("20/11/26", date(2026, 11, 20)),
        ("20-11-2026", date(2026, 11, 20)),
        ("1 Desember 2026", date(2026, 12, 1)),
    ],
)
def test_parses_dates_with_year(text: str, expected: date) -> None:
    parsed = parse_date(text, today=TODAY)
    assert parsed is not None
    assert parsed.value == expected
    assert parsed.ambiguous is False


@pytest.mark.parametrize("text", ["20 Nov", "20-11", "20 November"])
def test_dates_without_year_are_ambiguous_and_future(text: str) -> None:
    parsed = parse_date(text, today=TODAY)
    assert parsed is not None
    assert parsed.ambiguous is True
    assert parsed.value >= TODAY
    assert parsed.value.year == 2027


@pytest.mark.parametrize(
    "text", ["31 Februari 2026", "32 Januari 2026", "bukan tanggal", ""]
)
def test_invalid_dates_return_none(text: str) -> None:
    assert parse_date(text, today=TODAY) is None
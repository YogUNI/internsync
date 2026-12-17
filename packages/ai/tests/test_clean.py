"""Tests for text cleaning (docs/03 §3.1)."""

from __future__ import annotations

from internsync_ai.preprocess.clean import clean


def test_collapses_spaces_and_tabs() -> None:
    assert clean("Halo   dunia\t\tmagang") == "Halo dunia magang"


def test_normalises_newlines_and_limits_blank_lines() -> None:
    assert clean("Baris 1\r\n\r\n\r\n\r\nBaris 2") == "Baris 1\n\nBaris 2"


def test_removes_zero_width_and_nbsp() -> None:
    assert clean("Semester\u200b 5\u00a0dengan IPK") == "Semester 5 dengan IPK"


def test_strips_html_tags() -> None:
    html = "<p>Posisi: <strong>PR Intern</strong></p><ul><li>CV</li></ul>"
    assert clean(html) == "Posisi: PR Intern\n\nCV"


def test_keeps_comparison_symbols() -> None:
    assert clean("IPK 3 < 4 > 2") == "IPK 3 < 4 > 2"


def test_empty_input() -> None:
    assert clean("") == ""
    assert clean("   \n\t ") == ""
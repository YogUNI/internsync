"""Tests for language detection (docs/03 §3.1)."""

from __future__ import annotations

import pytest

from internsync_ai.preprocess.language import detect_language


def test_detects_indonesian() -> None:
    text = (
        "Mahasiswa minimal semester 5 dengan IPK 3,00 wajib melampirkan CV "
        "dan portofolio. Magang berlangsung selama tiga bulan di Jakarta."
    )
    assert detect_language(text) == "id"


def test_detects_english() -> None:
    text = (
        "We are looking for a motivated intern to join our marketing team. "
        "The candidate must be a current student with strong writing skills."
    )
    assert detect_language(text) == "en"


def test_detects_mixed_language() -> None:
    text = (
        "Kandidat harus mahasiswa aktif semester 5. We are looking for a "
        "motivated intern to join our team and support daily operations."
    )
    assert detect_language(text) == "mixed"


@pytest.mark.parametrize("text", ["Halo", "", "   "])
def test_short_or_empty_is_unknown(text: str) -> None:
    assert detect_language(text) == "unknown"
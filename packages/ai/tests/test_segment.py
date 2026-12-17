"""Tests for window segmentation (docs/03 §3.1)."""

from __future__ import annotations

import pytest

from internsync_ai.preprocess.segment import segment


def test_short_text_is_one_window() -> None:
    text = "Tempel lowongan magang di sini."
    assert segment(text) == [text]


def test_empty_text_returns_no_windows() -> None:
    assert segment("") == []
    assert segment("   ") == []


def test_long_text_windows_overlap() -> None:
    words = [f"kata{i}" for i in range(3000)]
    windows = segment(" ".join(words), max_tokens=1500, overlap=150)

    assert len(windows) == 3
    assert all(len(window.split()) <= 1500 for window in windows)
    first = windows[0].split()
    second = windows[1].split()
    assert first[-150:] == second[:150]
    assert windows[0].split()[0] == "kata0"
    assert windows[-1].split()[-1] == "kata2999"


def test_exact_window_size_has_no_extra_window() -> None:
    text = " ".join(f"kata{i}" for i in range(1500))
    assert len(segment(text, max_tokens=1500, overlap=150)) == 1


@pytest.mark.parametrize(
    ("max_tokens", "overlap"),
    [(0, 0), (100, 100), (100, 120), (100, -1)],
)
def test_invalid_parameters(max_tokens: int, overlap: int) -> None:
    with pytest.raises(ValueError):
        segment("teks", max_tokens=max_tokens, overlap=overlap)
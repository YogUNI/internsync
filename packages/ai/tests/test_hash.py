"""Tests for the extraction cache key (docs/03 §3.1)."""

from __future__ import annotations

import re

from internsync_ai.preprocess.hash import text_hash


def test_hash_is_sha256_hex() -> None:
    digest = text_hash("Lowongan magang")
    assert re.fullmatch(r"[0-9a-f]{64}", digest)


def test_hash_ignores_case_and_whitespace() -> None:
    first = text_hash("Posisi: PR Intern\nSemester 5")
    second = text_hash("  posisi:   pr intern\n\n  SEMESTER 5  ")
    assert first == second


def test_hash_changes_with_content() -> None:
    assert text_hash("Semester 5") != text_hash("Semester 6")


def test_hash_ignores_html_markup() -> None:
    assert text_hash("<p>Posisi: PR Intern</p>") == text_hash("Posisi: PR Intern")
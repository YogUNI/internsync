"""Stable cache key for extraction results (docs/03 §3.1)."""

from __future__ import annotations

import hashlib

from .clean import clean


def normalize_for_hash(text: str) -> str:
    return " ".join(clean(text).casefold().split())


def text_hash(text: str) -> str:
    """SHA-256 of the normalised text; whitespace and case do not change it."""
    return hashlib.sha256(normalize_for_hash(text).encode("utf-8")).hexdigest()
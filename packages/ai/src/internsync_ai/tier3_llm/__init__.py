"""Tier 3 extraction helpers (docs/03 §3.4)."""

from .extract import Tier3Result, extract_fields
from .prompt import render_prompt
from .verify import verify_evidence, verify_image_evidence

__all__ = [
    "Tier3Result",
    "extract_fields",
    "render_prompt",
    "verify_evidence",
    "verify_image_evidence",
]

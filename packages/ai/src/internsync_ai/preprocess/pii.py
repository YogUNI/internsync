"""Redact personal data before any LLM call (docs/08)."""

from __future__ import annotations

import re

_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]{2,}")
_PHONE = re.compile(r"(?<!\d)(?:\+62|62|0)[\s-]?8\d{2,3}[\s-]?\d{3,4}[\s-]?\d{2,5}(?!\d)")
_NIM = re.compile(r"\bNIM\b\s*[:.]?\s*\d{6,12}", re.IGNORECASE)
_NIK = re.compile(r"(?<!\d)\d{16}(?!\d)")


def redact_pii(text: str) -> str:
    """Replace e-mail, phone, NIM, and NIK with placeholders."""
    redacted = _NIM.sub("NIM: [NIM]", text)
    redacted = _EMAIL.sub("[EMAIL]", redacted)
    redacted = _PHONE.sub("[TELEPON]", redacted)
    redacted = _NIK.sub("[NIK]", redacted)
    return redacted
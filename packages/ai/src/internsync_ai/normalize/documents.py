"""Map document aliases to the canonical enum (docs/03 §3.2)."""

from __future__ import annotations

import re

from .text import fold

ALIASES: dict[str, tuple[str, ...]] = {
    "cv": ("cv", "curriculum vitae", "resume", "daftar riwayat hidup"),
    "portofolio": ("portofolio", "portfolio", "contoh karya", "portfolio link", "link portofolio"),
    "transkrip": (
        "transkrip",
        "transkrip nilai",
        "transkrip akademik",
        "transkrip sementara",
        "transcript",
        "academic transcript",
        "transcript of records",
        "khs",
        "kartu hasil studi",
    ),
    "surat_pengantar": (
        "surat_pengantar",
        "surat pengantar",
        "surat pengantar magang",
        "pengantar magang",
    ),
    "surat_rekomendasi": (
        "surat_rekomendasi",
        "surat rekomendasi",
        "recommendation letter",
        "surat referensi",
        "rekomendasi dosen",
    ),
    "motivation_letter": (
        "motivation_letter",
        "motivation letter",
        "surat motivasi",
        "esai motivasi",
    ),
    "ktm": ("ktm", "kartu tanda mahasiswa", "student card", "student id"),
    "sertifikat": ("sertifikat", "certificate", "piagam"),
}

_REVERSE: dict[str, str] = {
    alias: canonical for canonical, aliases in ALIASES.items() for alias in aliases
}
_ALIAS_PATTERN = re.compile(
    "|".join(
        rf"(?<![a-z0-9]){re.escape(alias).replace(r'\ ', r'\s+')}(?![a-z0-9])"
        for alias in sorted(_REVERSE, key=len, reverse=True)
    ),
    re.IGNORECASE,
)


def normalize_document(text: str) -> str | None:
    """Return the canonical document key for one alias or short phrase, or `None`."""
    cleaned = fold(text).strip(" .,;:()[]")
    if not cleaned:
        return None
    direct = _REVERSE.get(cleaned) or _REVERSE.get(cleaned.replace(" ", "_"))
    if direct is not None:
        return direct
    found = extract_documents(cleaned)
    return found[0] if found else None


def extract_documents(text: str) -> list[str]:
    """Scan free text for document aliases, preserving first-mention order."""
    found: list[str] = []
    for match in _ALIAS_PATTERN.finditer(fold(text)):
        canonical = _REVERSE[match.group(0)]
        if canonical not in found:
            found.append(canonical)
    return found
"""Load and render the Tier 3 extraction prompt (prompts/extract_lowongan.md)."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from internsync_ai.taxonomy import schema_dir


def prompts_dir() -> Path:
    override = os.environ.get("INTERNSYNC_PROMPTS_DIR")
    if override:
        return Path(override)
    return schema_dir().parent / "prompts"


@lru_cache(maxsize=1)
def load_template() -> str:
    path = prompts_dir() / "extract_lowongan.md"
    return path.read_text(encoding="utf-8")


def _sections(template: str) -> tuple[str, str]:
    try:
        system_part = template.split("**Sistem**", 1)[1]
        system, user = system_part.split("**Pengguna**", 1)
    except IndexError as exc:  # pragma: no cover - guarded by tests
        raise ValueError("format prompt tidak dikenal") from exc
    return system.strip(), user.strip()


def render_prompt(
    *, missing_fields: list[str], schema: str, text: str
) -> dict[str, str]:
    """Return `{"system", "user"}` with the posting treated strictly as data."""
    system, user = _sections(load_template())
    safe_text = text.replace('"""', '\\"\\"\\"')
    user = (
        user.replace("{{missing_fields}}", ", ".join(missing_fields) or "(semua)")
        .replace("{{json_schema}}", schema)
        .replace("{{text}}", safe_text)
    )
    return {"system": system, "user": user}
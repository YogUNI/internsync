"""Render the guide prompt (`prompts/extract_panduan.md`)."""

from __future__ import annotations

from internsync_ai.tier3_llm.prompt import prompts_dir


def _sections(template: str) -> tuple[str, str]:
    try:
        system_part = template.split("**Sistem**", 1)[1]
        system, user = system_part.split("**Pengguna**", 1)
    except IndexError as exc:  # pragma: no cover - guarded by tests
        raise ValueError("format prompt panduan tidak dikenal") from exc
    return system.strip(), user.strip()


def render_guide_prompt(*, schema: str, text: str) -> dict[str, str]:
    """Return `{"system", "user"}` with the pasted guide treated strictly as data."""
    template = (prompts_dir() / "extract_panduan.md").read_text(encoding="utf-8")
    system, user = _sections(template)
    safe_text = text.replace('"""', '\\"\\"\\"')
    user = user.replace("{{json_schema}}", schema).replace("{{text}}", safe_text)
    return {"system": system, "user": user}
"""Indonesian copy for eligibility reason/action codes (docs/10 4.4).

One source: `copy/eligibility.json` at the repo root, shared with the web app.
"""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import Any

from .types import CriterionResult, Overall


def copy_dir() -> Path:
    override = os.environ.get("INTERNSYNC_COPY_DIR")
    if override:
        return Path(override)
    # <repo>/packages/ai/src/internsync_ai/eligibility/copy.py -> <repo>
    return Path(__file__).resolve().parents[5] / "copy"


@lru_cache(maxsize=1)
def load_copy() -> dict[str, Any]:
    path = copy_dir() / "eligibility.json"
    import json

    data: Any = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"eligibility.json tidak valid: {path}")
    for section in (
        "overall",
        "overall_title",
        "criteria",
        "documents",
        "reasons",
        "actions",
        "via",
    ):
        if not isinstance(data.get(section), dict):
            raise ValueError(f"eligibility.json tidak punya bagian {section}")
    return data


def reset_cache() -> None:
    """Test helper after swapping copy/eligibility.json."""
    load_copy.cache_clear()


def _format(template: str, *, profile: str = "", requirement: str = "") -> str:
    return template.format(p=profile or "—", r=requirement or "—")


def reason_text(code: str, *, profile: str = "", requirement: str = "") -> str:
    template = str(load_copy()["reasons"].get(code, ""))
    return _format(template, profile=profile, requirement=requirement) if template else ""


def action_text(code: str | None) -> str | None:
    if not code:
        return None
    text = load_copy()["actions"].get(code)
    return str(text) if text else None


def overall_text(overall: Overall | str) -> str:
    return str(load_copy()["overall"].get(str(overall), ""))


def overall_title(overall: Overall | str) -> str:
    return str(load_copy()["overall_title"].get(str(overall), ""))


def via_text(via: str) -> str:
    return str(load_copy()["via"].get(via, ""))


def criterion_label(criterion: str) -> str:
    data = load_copy()
    if criterion.startswith("document:"):
        doc = criterion.split(":", 1)[1]
        label = data["documents"].get(doc)
        if label:
            return str(label)
        return doc.replace("_", " ").capitalize()
    label = data["criteria"].get(criterion)
    return str(label) if label else criterion.replace("_", " ").capitalize()


def explain(result: CriterionResult) -> dict[str, str | None]:
    """Human-readable label, reason and action for one criterion result."""
    return {
        "criterion": criterion_label(result.criterion),
        "reason": reason_text(
            result.reason_code,
            profile=result.profile_value,
            requirement=result.requirement,
        ),
        "action": action_text(result.action_code),
    }


def known_codes() -> dict[str, set[str]]:
    """All codes present in the copy file (used by completeness tests)."""
    data = load_copy()
    return {
        "reasons": {str(key) for key in data["reasons"]},
        "actions": {str(key) for key in data["actions"]},
        "overall": {str(key) for key in data["overall"]},
        "overall_title": {str(key) for key in data["overall_title"]},
    }
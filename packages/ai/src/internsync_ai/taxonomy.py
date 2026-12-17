"""Loader for schema/skills_taxonomy.yaml (canonical skills and majors)."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml  # type: ignore[import-untyped]


def schema_dir() -> Path:
    """Directory that holds the JSON Schema/YAML contracts."""
    override = os.environ.get("INTERNSYNC_SCHEMA_DIR")
    if override:
        return Path(override)
    # <repo>/packages/ai/src/internsync_ai/taxonomy.py -> <repo>
    return Path(__file__).resolve().parents[4] / "schema"


@lru_cache(maxsize=1)
def load_taxonomy() -> dict[str, Any]:
    path = schema_dir() / "skills_taxonomy.yaml"
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or "skills" not in data or "majors" not in data:
        raise ValueError(f"taksonomi tidak valid: {path}")
    return data


def reset_cache() -> None:
    """Test helper: forget the cached taxonomy."""
    load_taxonomy.cache_clear()

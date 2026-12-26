"""Load skill weights from schema/weights.yaml (docs/10 4.3)."""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import yaml  # type: ignore[import-untyped]

from internsync_ai.taxonomy import schema_dir


@dataclass(frozen=True)
class Weights:
    required_skill: float = 0.5
    preferred_skill: float = 0.2
    interest: float = 0.2
    embedding_enabled: bool = False
    embedding_threshold: float = 0.74
    embedding_model: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"

    def __post_init__(self) -> None:
        for name in ("required_skill", "preferred_skill", "interest"):
            if getattr(self, name) < 0:
                raise ValueError(f"bobot {name} tidak boleh negatif")
        if not 0.0 <= self.embedding_threshold <= 1.0:
            raise ValueError("embedding_threshold harus di antara 0 dan 1")


@lru_cache(maxsize=1)
def load_weights() -> Weights:
    path = schema_dir() / "weights.yaml"
    data: Any = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("weights"), dict):
        raise ValueError(f"weights.yaml tidak valid: {path}")

    weights = data["weights"]
    embedding = data.get("embedding") or {}
    try:
        return Weights(
            required_skill=float(weights["required_skill"]),
            preferred_skill=float(weights["preferred_skill"]),
            interest=float(weights["interest"]),
            embedding_enabled=bool(embedding.get("enabled", False)),
            embedding_threshold=float(embedding.get("threshold", 0.74)),
            embedding_model=str(
                embedding.get(
                    "model",
                    "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
                )
            ),
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError(f"weights.yaml tidak lengkap: {path}") from exc


def reset_cache() -> None:
    """Test helper after swapping schema/weights.yaml."""
    load_weights.cache_clear()
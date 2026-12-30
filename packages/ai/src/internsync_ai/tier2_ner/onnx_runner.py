"""Optional CPU ONNX runner for fine-tuned Tier 2 NER models (docs/03 §3.3, Fase 7.5).

Production installs do NOT require `onnxruntime` or `tokenizers` unless `NER_MODEL_PATH`
is explicitly configured and evaluated superior to Jalur A (ADR required).
"""

from __future__ import annotations

import json
import math
import os
from pathlib import Path
from typing import Any

from internsync_ai.models import Field

from .decoder import DEFAULT_MIN_CONFIDENCE, decode_bio_tags, spans_to_fields
from .labels import ID2LABEL


def _softmax_max(logits_row: list[float]) -> tuple[int, float]:
    if not logits_row:
        return 0, 0.0
    max_val = max(logits_row)
    exps = [math.exp(v - max_val) for v in logits_row]
    total = sum(exps)
    best_idx = max(range(len(exps)), key=lambda i: exps[i])
    return best_idx, (exps[best_idx] / total) if total > 0 else 0.0


class OnnxNerRunner:
    """Callable Tier 2 NER runner compatible with `pipeline.Tier2Fn`."""

    def __init__(
        self,
        model_dir: Path,
        *,
        min_confidence: float = DEFAULT_MIN_CONFIDENCE,
        max_length: int = 512,
        stride: int = 128,
    ) -> None:
        self.model_dir = Path(model_dir)
        self.min_confidence = min_confidence
        self.max_length = max_length
        self.stride = stride

        model_path = self.model_dir / "model.onnx"
        tokenizer_path = self.model_dir / "tokenizer.json"
        if not model_path.is_file() or not tokenizer_path.is_file():
            raise FileNotFoundError(
                f"model.onnx dan tokenizer.json wajib ada di {self.model_dir}"
            )

        labels_path = self.model_dir / "labels.json"
        if labels_path.is_file():
            raw_labels = json.loads(labels_path.read_text(encoding="utf-8"))
            if isinstance(raw_labels, dict):
                self.id2label: dict[int, str] = {int(k): str(v) for k, v in raw_labels.items()}
            elif isinstance(raw_labels, list):
                self.id2label = {idx: str(v) for idx, v in enumerate(raw_labels)}
            else:
                self.id2label = dict(ID2LABEL)
        else:
            self.id2label = dict(ID2LABEL)

        meta_path = self.model_dir / "metadata.json"
        meta_id = self.model_dir.name
        if meta_path.is_file():
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            if isinstance(meta, dict) and meta.get("model_id"):
                meta_id = str(meta["model_id"])
        self.model_id: str = meta_id

        try:
            import numpy as np  # type: ignore[import-not-found]
            import onnxruntime as ort  # type: ignore[import-not-found]
            from tokenizers import Tokenizer  # type: ignore[import-not-found]
        except ImportError as exc:
            raise RuntimeError(
                "Inferensi Tier 2 ONNX membutuhkan paket opsional `onnxruntime`, `tokenizers`, "
                "dan `numpy`. Pasang di environment riset/eval sebelum mengaktifkan NER_MODEL_PATH."
            ) from exc

        self._np: Any = np
        self._tokenizer: Any = Tokenizer.from_file(str(tokenizer_path))
        self._tokenizer.enable_truncation(max_length=self.max_length, stride=self.stride)
        sess_opts = ort.SessionOptions()
        cpu_count = os.cpu_count() or 2
        sess_opts.intra_op_num_threads = min(4, max(1, cpu_count))
        sess_opts.inter_op_num_threads = 1
        sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        self._session: Any = ort.InferenceSession(
            str(model_path), sess_options=sess_opts, providers=["CPUExecutionProvider"]
        )
        self._input_names: set[str] = {inp.name for inp in self._session.get_inputs()}

    def __call__(self, text: str) -> dict[str, Field[Any]]:
        if not text.strip():
            return {}

        encoding = self._tokenizer.encode(text)
        windows = [encoding, *list(getattr(encoding, "overflowing", []) or [])]

        all_spans = []
        seen_keys: set[tuple[str, int, int]] = set()
        for win in windows:
            input_ids = self._np.array([win.ids], dtype=self._np.int64)
            attention_mask = self._np.array([win.attention_mask], dtype=self._np.int64)
            feed: dict[str, Any] = {
                "input_ids": input_ids,
                "attention_mask": attention_mask,
            }
            if "token_type_ids" in self._input_names:
                feed["token_type_ids"] = self._np.array(
                    [win.type_ids], dtype=self._np.int64
                )

            outputs = self._session.run(None, feed)
            logits = outputs[0][0].tolist()
            tags: list[str] = []
            scores: list[float] = []
            for row in logits:
                idx, prob = _softmax_max(row)
                tags.append(self.id2label.get(idx, "O"))
                scores.append(prob)

            offsets = [(int(s), int(e)) for s, e in win.offsets]
            for span in decode_bio_tags(text, offsets, tags, scores):
                key = (span.label, span.start, span.end)
                if key not in seen_keys:
                    seen_keys.add(key)
                    all_spans.append(span)

        return spans_to_fields(all_spans, min_confidence=self.min_confidence)


def load_ner_model(
    model_path: str | Path | None,
    *,
    min_confidence: float = DEFAULT_MIN_CONFIDENCE,
) -> OnnxNerRunner | None:
    """Return an `OnnxNerRunner` when `model_path` is configured, else `None`."""
    if not model_path or not str(model_path).strip():
        return None
    return OnnxNerRunner(Path(model_path), min_confidence=min_confidence)

"""Optional CPU ONNX runner for fine-tuned Tier 2 NER models (docs/03 §3.3, Fase 7.5).

Production installs do NOT require `onnxruntime` or `tokenizers` unless `NER_MODEL_PATH`
is explicitly configured and evaluated superior to Jalur A (ADR required).
"""

from __future__ import annotations

import json
import math
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from internsync_ai.models import Field

from .decoder import DEFAULT_MIN_CONFIDENCE, decode_bio_tags, spans_to_fields
from .labels import ID2LABEL

_SPECIAL_TOKENS = frozenset({"[CLS]", "[SEP]", "[PAD]", "<s>", "</s>", "<pad>"})
_UNK_TOKENS = frozenset({"[UNK]", "<unk>"})


@dataclass(frozen=True)
class _TokenWindow:
    ids: list[int]
    attention_mask: list[int]
    type_ids: list[int]
    offsets: list[tuple[int, int]]


def _align_tokens_to_text(text: str, tokens: list[str]) -> list[tuple[int, int]]:
    """Reconstruct exact character `(start, end)` offsets for `tokenizers` 1.x outputs."""
    lowered = text.lower()
    text_len = len(lowered)
    offsets: list[tuple[int, int]] = []
    cursor = 0

    for idx, tok in enumerate(tokens):
        if tok in _SPECIAL_TOKENS:
            offsets.append((0, 0))
            continue

        if tok in _UNK_TOKENS:
            while cursor < text_len and lowered[cursor].isspace():
                cursor += 1
            start = cursor
            # Stop before the next non-special token if it appears nearby
            next_anchor = text_len
            for nxt in tokens[idx + 1 :]:
                if nxt in _SPECIAL_TOKENS or nxt in _UNK_TOKENS:
                    continue
                nxt_piece = nxt[2:] if nxt.startswith("##") else nxt
                pos = lowered.find(nxt_piece.lower(), cursor + 1)
                if pos != -1:
                    next_anchor = pos
                break
            end = start
            while end < next_anchor and not lowered[end].isspace():
                end += 1
            cursor = max(end, start + 1) if start < text_len else text_len
            offsets.append((start, end) if end > start else (0, 0))
            continue

        piece = tok[2:] if tok.startswith("##") else tok
        piece_lower = piece.lower()
        pos = lowered.find(piece_lower, cursor)
        if pos != -1:
            end = pos + len(piece_lower)
            offsets.append((pos, end))
            cursor = end
        else:
            offsets.append((0, 0))

    return offsets


def _prepare_ner_tokenizer(raw_tokenizer: Any, max_length: int, stride: int) -> tuple[Any, bool]:
    """Return `(tokenizer, is_v0)` supporting both `tokenizers` 0.x and 1.x."""
    if hasattr(raw_tokenizer, "enable_truncation"):
        raw_tokenizer.enable_truncation(max_length=max_length, stride=stride)
        return raw_tokenizer, True
    if hasattr(raw_tokenizer, "compile") and not hasattr(raw_tokenizer, "encode"):
        return raw_tokenizer.compile(), False
    return raw_tokenizer, False


def _encode_windows(
    tokenizer: Any,
    text: str,
    *,
    is_v0: bool,
    max_length: int,
    stride: int,
) -> list[_TokenWindow]:
    """Encode text into sliding token windows with character offsets."""
    if is_v0:
        encoding = tokenizer.encode(text)
        raw_windows = [encoding, *list(getattr(encoding, "overflowing", []) or [])]
        return [
            _TokenWindow(
                ids=list(win.ids),
                attention_mask=list(win.attention_mask),
                type_ids=list(getattr(win, "type_ids", [0] * len(win.ids))),
                offsets=[(int(s), int(e)) for s, e in win.offsets],
            )
            for win in raw_windows
        ]

    # tokenizers 1.x: encode full sequence without truncation, align tokens once,
    # then build BERT-compatible [CLS] ... [SEP] sliding windows.
    raw_enc = tokenizer.encode(text, add_special_tokens=False)
    full_ids = list(raw_enc.ids)
    full_tokens = [str(tokenizer.id_to_token(i) or "") for i in full_ids]
    full_offsets = _align_tokens_to_text(text, full_tokens)

    cls_id = tokenizer.token_to_id("[CLS]")
    sep_id = tokenizer.token_to_id("[SEP]")
    has_specials = cls_id is not None and sep_id is not None
    content_cap = max(8, max_length - (2 if has_specials else 0))
    step = max(1, content_cap - min(stride, content_cap - 1))

    if not full_ids:
        return []

    windows: list[_TokenWindow] = []
    start = 0
    while start < len(full_ids):
        end = min(len(full_ids), start + content_cap)
        chunk_ids = full_ids[start:end]
        chunk_offsets = full_offsets[start:end]
        if has_specials:
            ids = [int(cls_id), *chunk_ids, int(sep_id)]
            offsets = [(0, 0), *chunk_offsets, (0, 0)]
        else:
            ids = chunk_ids
            offsets = chunk_offsets
        windows.append(
            _TokenWindow(
                ids=ids,
                attention_mask=[1] * len(ids),
                type_ids=[0] * len(ids),
                offsets=offsets,
            )
        )
        if end >= len(full_ids):
            break
        start += step
    return windows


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
        raw_tokenizer: Any = Tokenizer.from_file(str(tokenizer_path))
        self._tokenizer, self._is_v0_tokenizer = _prepare_ner_tokenizer(
            raw_tokenizer, self.max_length, self.stride
        )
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

        windows = _encode_windows(
            self._tokenizer,
            text,
            is_v0=self._is_v0_tokenizer,
            max_length=self.max_length,
            stride=self.stride,
        )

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

            for span in decode_bio_tags(text, win.offsets, tags, scores):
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

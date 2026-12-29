"""Optional self-hosted CPU ONNX INT8 router for Assistant intent classification (MAT-23).

Production installs do NOT require `onnxruntime`, `tokenizers`, or `numpy` unless
`ASSISTANT_MODEL_PATH` is explicitly configured (Golden Rule #6). When absent or
uninstalled, the API cleanly degrades to Tier A deterministic routing.
"""

from __future__ import annotations

import importlib
import json
import math
import os
import time
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

from .intents import ALL_INTENTS, DEFAULT_CONFIDENCE_THRESHOLD, AssistantIntent


@dataclass(frozen=True)
class OnnxRoutePrediction:
    intent: AssistantIntent
    confidence: float
    needs_clarification: bool
    latency_ms: float
    model_id: str


class AssistantRouterFn(Protocol):
    model_id: str

    def __call__(self, text: str) -> OnnxRoutePrediction: ...


def temperature_softmax(logits: Sequence[float], temperature: float = 1.0) -> list[float]:
    """Numerically stable temperature-scaled softmax."""
    if not logits:
        return []
    temp = max(1e-3, float(temperature))
    scaled = [float(v) / temp for v in logits]
    peak = max(scaled)
    exps = [math.exp(v - peak) for v in scaled]
    total = sum(exps)
    if total <= 0.0:
        return [0.0 for _ in logits]
    return [e / total for e in exps]


def resolve_intra_op_threads(
    override: int | None = None,
    *,
    cpu_count: int | None = None,
) -> int:
    """Cap CPU intra-op threads to 1..4 to avoid hybrid P/E-core thread contention."""
    if override is not None:
        return max(1, int(override))
    detected = cpu_count if cpu_count is not None else (os.cpu_count() or 2)
    return max(1, min(4, int(detected)))


def _resolve_model_file(model_dir: Path) -> Path:
    for name in ("model_quantized.onnx", "model.onnx"):
        candidate = model_dir / name
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(
        f"model_quantized.onnx atau model.onnx tidak ditemukan di {model_dir}"
    )


def _load_calibration(model_dir: Path) -> tuple[float, float, str]:
    """Read optional temperature T, threshold tau, and model_id from model_card.json."""
    temperature = 1.0
    tau = DEFAULT_CONFIDENCE_THRESHOLD
    model_id = model_dir.name

    for card_path in (
        model_dir / "model_card.json",
        model_dir.parent / "model_card.json",
    ):
        if not card_path.is_file():
            continue
        try:
            data = json.loads(card_path.read_text(encoding="utf-8"))
        except (ValueError, OSError):
            continue
        if isinstance(data, dict):
            if isinstance(data.get("best_temperature"), (int, float)):
                temperature = float(data["best_temperature"])
            if isinstance(data.get("best_tau"), (int, float)):
                tau = float(data["best_tau"])
            if isinstance(data.get("model_name"), str) and data["model_name"].strip():
                model_id = data["model_name"].strip()
            break

    return max(0.05, temperature), min(0.95, max(0.1, tau)), model_id


def _load_id2label(model_dir: Path) -> dict[int, AssistantIntent]:
    valid_map: dict[str, AssistantIntent] = {intent: intent for intent in ALL_INTENTS}
    config_path = model_dir / "config.json"
    if config_path.is_file():
        data = json.loads(config_path.read_text(encoding="utf-8"))
        raw_map = data.get("id2label") if isinstance(data, dict) else None
        if isinstance(raw_map, dict) and raw_map:
            parsed: dict[int, AssistantIntent] = {}
            for k, v in raw_map.items():
                matched = valid_map.get(str(v))
                if matched is not None:
                    parsed[int(k)] = matched
            if parsed:
                return parsed
    return {idx: intent for idx, intent in enumerate(ALL_INTENTS)}


def _prepare_tokenizer(tok: Any, max_length: int) -> Any:
    """Support both `tokenizers` 0.x (`enable_truncation`) and 1.x (`Truncation` + `compile`)."""
    if hasattr(tok, "enable_truncation"):
        tok.enable_truncation(max_length=max_length)
        return tok
    if hasattr(tok, "truncation"):
        try:
            _tok_mod = importlib.import_module("tokenizers")
            trunc_cls = getattr(_tok_mod, "Truncation", None)
            if trunc_cls is not None:
                tok.truncation = trunc_cls(max_length=max_length)
        except Exception:
            pass
    if hasattr(tok, "compile") and not hasattr(tok, "encode"):
        return tok.compile()
    return tok


class AssistantOnnxRouter:
    """CPU ONNX INT8 intent classifier with calibrated temperature & tau."""

    def __init__(
        self,
        model_dir: str | Path,
        *,
        max_length: int = 128,
        session: Any | None = None,
        tokenizer: Any | None = None,
        temperature: float | None = None,
        tau: float | None = None,
        intra_op_num_threads: int | None = None,
    ) -> None:
        self.model_dir = Path(model_dir)
        self.max_length = max_length
        self.intra_op_num_threads = resolve_intra_op_threads(intra_op_num_threads)
        self.id2label = _load_id2label(self.model_dir)
        card_temp, card_tau, card_model_id = _load_calibration(self.model_dir)
        self.temperature = card_temp if temperature is None else float(temperature)
        self.tau = card_tau if tau is None else float(tau)
        self.model_id = card_model_id

        if session is not None and tokenizer is not None:
            self._session = session
            self._tokenizer = tokenizer
            self._input_names = {inp.name for inp in self._session.get_inputs()}
            self._np: Any = None
            return

        model_file = _resolve_model_file(self.model_dir)
        tokenizer_file = self.model_dir / "tokenizer.json"
        if not tokenizer_file.is_file():
            raise FileNotFoundError(f"tokenizer.json tidak ditemukan di {self.model_dir}")

        try:
            import numpy as np  # type: ignore[import-not-found]
            import onnxruntime as ort  # type: ignore[import-not-found]
            from tokenizers import Tokenizer  # type: ignore[import-not-found]
        except ImportError as exc:
            raise RuntimeError(
                "Router ONNX Asisten membutuhkan paket opsional `onnxruntime`, `tokenizers`, "
                "dan `numpy`. Pasang di environment riset/produksi sebelum mengaktifkan "
                "ASSISTANT_MODEL_PATH."
            ) from exc

        self._np = np
        raw_tokenizer = Tokenizer.from_file(str(tokenizer_file))
        self._tokenizer = _prepare_tokenizer(raw_tokenizer, self.max_length)
        sess_opts = ort.SessionOptions()
        sess_opts.intra_op_num_threads = self.intra_op_num_threads
        sess_opts.inter_op_num_threads = 1
        sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        self._session = ort.InferenceSession(
            str(model_file),
            sess_options=sess_opts,
            providers=["CPUExecutionProvider"],
        )
        self._input_names = {inp.name for inp in self._session.get_inputs()}

    def __call__(self, text: str) -> OnnxRoutePrediction:
        t0 = time.perf_counter()
        if not text.strip():
            return OnnxRoutePrediction(
                intent="out_of_scope",
                confidence=0.95,
                needs_clarification=False,
                latency_ms=round((time.perf_counter() - t0) * 1000.0, 3),
                model_id=self.model_id,
            )

        encoded = self._tokenizer.encode(text)
        ids = list(encoded.ids)[: self.max_length]
        mask = list(encoded.attention_mask)[: self.max_length]
        type_ids = list(getattr(encoded, "type_ids", [0] * len(ids)))[: self.max_length]

        if self._np is not None:
            feed: dict[str, Any] = {
                "input_ids": self._np.array([ids], dtype=self._np.int64),
                "attention_mask": self._np.array([mask], dtype=self._np.int64),
            }
            if "token_type_ids" in self._input_names:
                feed["token_type_ids"] = self._np.array([type_ids], dtype=self._np.int64)
        else:
            feed = {"input_ids": [ids], "attention_mask": [mask]}
            if "token_type_ids" in self._input_names:
                feed["token_type_ids"] = [type_ids]

        outputs = self._session.run(None, feed)
        raw_logits = outputs[0][0]
        logits = raw_logits.tolist() if hasattr(raw_logits, "tolist") else list(raw_logits)
        probs = temperature_softmax(logits, temperature=self.temperature)
        best_idx = max(range(len(probs)), key=lambda i: probs[i]) if probs else 0
        confidence = round(probs[best_idx], 4) if probs else 0.0
        intent = self.id2label.get(best_idx, "out_of_scope")
        needs_clarification = intent != "out_of_scope" and confidence < self.tau

        return OnnxRoutePrediction(
            intent=intent,
            confidence=confidence,
            needs_clarification=needs_clarification,
            latency_ms=round((time.perf_counter() - t0) * 1000.0, 3),
            model_id=self.model_id,
        )


def load_assistant_onnx_router(
    model_dir: str | Path,
    *,
    intra_op_num_threads: int | None = None,
) -> AssistantOnnxRouter:
    """Load an exported ONNX INT8 assistant intent router from disk."""
    return AssistantOnnxRouter(model_dir, intra_op_num_threads=intra_op_num_threads)

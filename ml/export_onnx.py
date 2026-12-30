"""Export a fine-tuned Hugging Face NER checkpoint to CPU ONNX (Fase 7.5).

Produces a directory ready for `packages/ai/src/internsync_ai/tier2_ner/onnx_runner.py`:
- `model.onnx`
- `tokenizer.json`
- `labels.json`
- `metadata.json`
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
import time
from collections.abc import Sequence
from pathlib import Path
from typing import Any

_REPO_ROOT = Path(__file__).resolve().parents[1]
_AI_SRC = _REPO_ROOT / "packages" / "ai" / "src"
if str(_AI_SRC) not in sys.path:
    sys.path.insert(0, str(_AI_SRC))

from internsync_ai.tier2_ner.labels import ID2LABEL  # noqa: E402


def export_checkpoint_to_onnx(
    *,
    checkpoint_dir: Path,
    out_dir: Path,
    model_id: str,
    opset: int = 17,
    quantize_int8: bool = True,
) -> Path:
    """Export PyTorch token-classification checkpoint to CPU ONNX (INT8 dynamic by default)."""
    import torch  # type: ignore[import-not-found]
    from transformers import (  # type: ignore[import-not-found]
        AutoModelForTokenClassification,
        AutoTokenizer,
    )

    out_dir.mkdir(parents=True, exist_ok=True)
    tokenizer = AutoTokenizer.from_pretrained(str(checkpoint_dir), use_fast=True)
    model = AutoModelForTokenClassification.from_pretrained(str(checkpoint_dir))
    model.eval()

    sample = tokenizer(
        "Dicari Public Relations Intern minimal semester 5 IPK 3.00.",
        return_tensors="pt",
    )
    fp32_path = out_dir / "model_fp32.onnx"
    onnx_path = out_dir / "model.onnx"

    input_names = ["input_ids", "attention_mask"]
    inputs: tuple[Any, ...] = (sample["input_ids"], sample["attention_mask"])
    dynamic_axes: dict[str, dict[int, str]] = {
        "input_ids": {0: "batch", 1: "seq"},
        "attention_mask": {0: "batch", 1: "seq"},
        "logits": {0: "batch", 1: "seq"},
    }
    if "token_type_ids" in sample:
        input_names.append("token_type_ids")
        inputs = (*inputs, sample["token_type_ids"])
        dynamic_axes["token_type_ids"] = {0: "batch", 1: "seq"}

    with torch.no_grad():
        torch.onnx.export(
            model,
            inputs,
            str(fp32_path),
            input_names=input_names,
            output_names=["logits"],
            dynamic_axes=dynamic_axes,
            opset_version=opset,
            do_constant_folding=True,
        )

    quantized = False
    if quantize_int8:
        try:
            from onnxruntime.quantization import (  # type: ignore[import-not-found]
                QuantType,
                quantize_dynamic,
            )

            quantize_dynamic(
                model_input=str(fp32_path),
                model_output=str(onnx_path),
                weight_type=QuantType.QInt8,
            )
            fp32_path.unlink(missing_ok=True)
            quantized = True
        except Exception:
            fp32_path.replace(onnx_path)
    else:
        fp32_path.replace(onnx_path)

    tokenizer.save_pretrained(str(out_dir))
    labels_src = checkpoint_dir / "labels.json"
    if labels_src.is_file():
        shutil.copy2(labels_src, out_dir / "labels.json")
    else:
        (out_dir / "labels.json").write_text(
            json.dumps(ID2LABEL, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )

    (out_dir / "metadata.json").write_text(
        json.dumps(
            {"model_id": model_id, "opset": opset, "quantized_int8": quantized},
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )
    return onnx_path


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Ekspor checkpoint NER HF ke ONNX CPU.")
    parser.add_argument("--checkpoint", type=Path, required=True)
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument("--model-id", type=str, default="indobert-ner-v1")
    parser.add_argument("--opset", type=int, default=17)
    parser.add_argument("--no-int8", action="store_true")
    args = parser.parse_args(argv)

    t0 = time.perf_counter()
    onnx_path = export_checkpoint_to_onnx(
        checkpoint_dir=args.checkpoint,
        out_dir=args.out_dir,
        model_id=args.model_id,
        opset=args.opset,
        quantize_int8=not args.no_int8,
    )
    size_mb = onnx_path.stat().st_size / (1024 * 1024)
    print(f"OK ONNX exported: {onnx_path} ({size_mb:.1f} MB) in {time.perf_counter() - t0:.1f}s")
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())

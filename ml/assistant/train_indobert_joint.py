"""Tier C Fine-tuned IndoBERTweet Assistant Classifier for NVIDIA RTX 4060 8 GB (MAT-17).

Implements all 3 Mandatory Scientific Training Rules (docs/16 §3.5):
1. Hardware diagnostics logged into `model_card.json`.
2. `max_epochs = 25` + `EarlyStoppingCallback(patience=4)` + `load_best_model_at_end=True`
   with `bf16=True` (Ada Lovelace RTX 4060), `dataloader_num_workers=0` (Windows safe),
   `label_smoothing_factor=0.05`, `weight_decay=0.01`, cosine LR warmup, 3 seeds (`42, 1337, 2026`),
   and Train Loss vs Val Loss curve export.
3. Temperature scaling + threshold `tau` calibrated strictly on `val`; honest evaluation on
   held-out `test` + ONNX INT8 CPU export & P50/P95 CPU latency check.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import shutil
import sys
import time
from pathlib import Path
from typing import Any

_REPO_ROOT = Path(__file__).resolve().parents[2]
for _p in (_REPO_ROOT / "packages" / "ai" / "src", _REPO_ROOT / "eval", _REPO_ROOT / "ml"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

from hardware_check import collect_hardware_spec  # noqa: E402
from internsync_ai.assistant import (  # noqa: E402
    ALL_INTENTS,
    extract_slots,
    load_assistant_onnx_router,
    normalize_slang,
)

from assistant_eval import (  # noqa: E402
    AssistantExample,
    AssistantPrediction,
    evaluate_predictions,
    render_markdown,
)

DEFAULT_MODEL_NAME = "indolem/indobertweet-base-uncased"
DEFAULT_MAX_EPOCHS = 25
DEFAULT_EARLY_STOPPING_PATIENCE = 4
DEFAULT_SEEDS = (42, 1337, 2026)


def _load_jsonl(path: Path) -> list[dict[str, Any]]:
    return [
        json.loads(line)
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]


def _fit_temperature(logits: Any, labels: Any) -> float:
    """Fit scalar temperature T > 0 on validation logits to minimize NLL (ECE reduction)."""
    import numpy as np
    from scipy.optimize import minimize_scalar

    logits_np = np.asarray(logits, dtype=np.float64)
    labels_np = np.asarray(labels, dtype=np.int64)

    def nll(temp: float) -> float:
        scaled = logits_np / max(temp, 1e-3)
        scaled -= np.max(scaled, axis=1, keepdims=True)
        log_probs = scaled - np.log(np.sum(np.exp(scaled), axis=1, keepdims=True))
        return float(-np.mean(log_probs[np.arange(len(labels_np)), labels_np]))

    res = minimize_scalar(nll, bounds=(0.3, 5.0), method="bounded")
    return round(float(res.x), 4)


def _softmax(logits: Any, temperature: float = 1.0) -> Any:
    import numpy as np

    scaled = np.asarray(logits, dtype=np.float64) / max(temperature, 1e-3)
    scaled -= np.max(scaled, axis=1, keepdims=True)
    exps = np.exp(scaled)
    return exps / np.sum(exps, axis=1, keepdims=True)


def _plot_loss_curves(history_by_seed: dict[str, list[dict[str, Any]]], out_png: Path) -> None:
    try:
        import matplotlib.pyplot as plt
    except ImportError:
        return

    fig, axes = plt.subplots(1, 2, figsize=(12, 4.5))
    for seed_key, logs in history_by_seed.items():
        tr_ep = [x["epoch"] for x in logs if "loss" in x and "epoch" in x]
        tr_loss = [x["loss"] for x in logs if "loss" in x and "epoch" in x]
        ev_ep = [x["epoch"] for x in logs if "eval_loss" in x and "epoch" in x]
        ev_loss = [x["eval_loss"] for x in logs if "eval_loss" in x and "epoch" in x]
        ev_f1 = [x["eval_macro_f1"] for x in logs if "eval_macro_f1" in x and "epoch" in x]
        if tr_ep:
            axes[0].plot(tr_ep, tr_loss, linestyle="--", alpha=0.75, label=f"Train s{seed_key}")
        if ev_ep:
            axes[0].plot(ev_ep, ev_loss, marker="o", label=f"Val s{seed_key}")
        if ev_ep and ev_f1:
            axes[1].plot(ev_ep, ev_f1, marker="o", label=f"Val Macro-F1 s{seed_key}")

    axes[0].set_title("Train Loss vs Validation Loss (Anti-Overfitting Proof)")
    axes[0].set_xlabel("Epoch")
    axes[0].set_ylabel("Loss")
    axes[0].legend()
    axes[0].grid(alpha=0.25)

    axes[1].set_title("Validation Intent Macro-F1 per Epoch")
    axes[1].set_xlabel("Epoch")
    axes[1].set_ylabel("Macro-F1")
    axes[1].set_ylim(0.0, 1.05)
    axes[1].legend()
    axes[1].grid(alpha=0.25)

    fig.tight_layout()
    out_png.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_png, dpi=150)
    plt.close(fig)


def train_indobertweet_assistant(
    *,
    data_dir: Path,
    out_dir: Path,
    model_name: str = DEFAULT_MODEL_NAME,
    max_epochs: int = DEFAULT_MAX_EPOCHS,
    patience: int = DEFAULT_EARLY_STOPPING_PATIENCE,
    seeds: tuple[int, ...] = DEFAULT_SEEDS,
    report_prefix: Path | None = None,
) -> dict[str, Any]:
    import numpy as np
    import torch
    from datasets import Dataset
    from sklearn.metrics import f1_score
    from transformers import (
        AutoModelForSequenceClassification,
        AutoTokenizer,
        EarlyStoppingCallback,
        Trainer,
        TrainingArguments,
    )

    label2id = {intent: i for i, intent in enumerate(ALL_INTENTS)}
    id2label = {i: intent for i, intent in enumerate(ALL_INTENTS)}

    train_rows = _load_jsonl(data_dir / "train.jsonl")
    val_rows = _load_jsonl(data_dir / "val.jsonl")
    test_rows = _load_jsonl(data_dir / "test.jsonl")

    tokenizer = AutoTokenizer.from_pretrained(model_name)

    def _to_dataset(rows: list[dict[str, Any]]) -> Dataset:
        texts = [normalize_slang(r["text"]).normalized or r["text"] for r in rows]
        labels = [label2id[r["intent"]] for r in rows]
        ds = Dataset.from_dict({"text": texts, "label": labels})
        return ds.map(
            lambda batch: tokenizer(batch["text"], truncation=True, max_length=128),
            batched=True,
        )

    ds_train = _to_dataset(train_rows)
    ds_val = _to_dataset(val_rows)
    ds_test = _to_dataset(test_rows)

    def compute_metrics(eval_pred: tuple[Any, Any]) -> dict[str, float]:
        logits, labels = eval_pred
        preds = np.argmax(logits, axis=-1)
        return {"macro_f1": float(f1_score(labels, preds, average="macro"))}

    use_bf16 = bool(torch.cuda.is_available() and torch.cuda.is_bf16_supported())
    use_fp16 = bool(torch.cuda.is_available() and not use_bf16)

    out_dir.mkdir(parents=True, exist_ok=True)
    seed_results: list[dict[str, Any]] = []
    history_by_seed: dict[str, list[dict[str, Any]]] = {}
    best_seed_score = -1.0
    best_ckpt_dir = out_dir / "best"
    best_temp = 1.0
    best_tau = 0.55

    for seed in seeds:
        torch.manual_seed(seed)
        seed_dir = out_dir / f"seed_{seed}"
        if seed_dir.exists():
            shutil.rmtree(seed_dir, ignore_errors=True)
        model = AutoModelForSequenceClassification.from_pretrained(
            model_name,
            num_labels=len(ALL_INTENTS),
            id2label=id2label,
            label2id=label2id,
        )
        args = TrainingArguments(
            output_dir=str(seed_dir),
            num_train_epochs=max_epochs,
            per_device_train_batch_size=16,
            per_device_eval_batch_size=32,
            gradient_accumulation_steps=2,
            learning_rate=3e-5,
            lr_scheduler_type="cosine",
            warmup_ratio=0.1,
            weight_decay=0.01,
            label_smoothing_factor=0.05,
            eval_strategy="epoch",
            save_strategy="epoch",
            logging_strategy="epoch",
            load_best_model_at_end=True,
            metric_for_best_model="macro_f1",
            greater_is_better=True,
            save_total_limit=1,
            save_only_model=True,
            bf16=use_bf16,
            fp16=use_fp16,
            dataloader_num_workers=0,  # Mandatory on Windows (docs/16 §3.5)
            seed=seed,
            report_to="none",
        )
        trainer = Trainer(
            model=model,
            args=args,
            train_dataset=ds_train,
            eval_dataset=ds_val,
            processing_class=tokenizer,
            compute_metrics=compute_metrics,
            callbacks=[EarlyStoppingCallback(early_stopping_patience=patience)],
        )
        trainer.train()
        history_by_seed[str(seed)] = list(trainer.state.log_history)

        # Calibrate temperature + tau strictly on validation split
        val_out = trainer.predict(ds_val)
        temp = _fit_temperature(val_out.predictions, val_out.label_ids)
        val_probs = _softmax(val_out.predictions, temperature=temp)
        val_preds = np.argmax(val_probs, axis=-1)
        val_f1 = float(f1_score(val_out.label_ids, val_preds, average="macro"))

        chosen_tau = 0.55
        best_obj = -1.0
        for tau in (0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75):
            oos_total = 0
            oos_ft = 0
            for idx, probs in enumerate(val_probs):
                pred_label = id2label[int(np.argmax(probs))]
                conf = float(np.max(probs))
                needs_clar = pred_label != "out_of_scope" and conf < tau
                if val_rows[idx]["intent"] == "out_of_scope":
                    oos_total += 1
                    if pred_label != "out_of_scope" and not needs_clar:
                        oos_ft += 1
            oos_ftr = oos_ft / oos_total if oos_total else 0.0
            obj = val_f1 - (0.5 if oos_ftr > 0.05 else 0.0)
            if obj > best_obj:
                best_obj = obj
                chosen_tau = tau

        # Held-out test evaluation for this seed
        test_out = trainer.predict(ds_test)
        test_probs = _softmax(test_out.predictions, temperature=temp)
        test_macro_f1 = float(
            f1_score(test_out.label_ids, np.argmax(test_probs, axis=-1), average="macro")
        )
        seed_results.append(
            {
                "seed": seed,
                "best_val_macro_f1": round(val_f1, 4),
                "test_macro_f1": round(test_macro_f1, 4),
                "temperature": temp,
                "tau": chosen_tau,
                "stopped_epoch": round(float(trainer.state.epoch or 0.0), 2),
            }
        )
        if val_f1 > best_seed_score:
            best_seed_score = val_f1
            best_temp = temp
            best_tau = chosen_tau
            if best_ckpt_dir.exists():
                shutil.rmtree(best_ckpt_dir, ignore_errors=True)
            trainer.save_model(str(best_ckpt_dir))
            tokenizer.save_pretrained(str(best_ckpt_dir))

        # Reclaim intermediate checkpoint disk space before next seed
        del trainer, model
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        shutil.rmtree(seed_dir, ignore_errors=True)

    # Plot Train vs Val Loss proof for PKM-KI
    _plot_loss_curves(history_by_seed, out_dir / "loss_curves.png")
    (out_dir / "loss_curves.json").write_text(
        json.dumps(history_by_seed, indent=2) + "\n", encoding="utf-8"
    )

    assert best_ckpt_dir.is_dir()
    # Export best checkpoint to ONNX INT8 CPU & measure real CPU latency
    onnx_dir = out_dir / "onnx_int8"
    onnx_dir.mkdir(parents=True, exist_ok=True)
    onnx_exported = False
    try:
        from optimum.onnxruntime import ORTModelForSequenceClassification, ORTQuantizer
        from optimum.onnxruntime.configuration import AutoQuantizationConfig

        ort_model = ORTModelForSequenceClassification.from_pretrained(
            str(best_ckpt_dir), export=True
        )
        raw_onnx_dir = out_dir / "onnx_fp32"
        ort_model.save_pretrained(str(raw_onnx_dir))
        tokenizer.save_pretrained(str(raw_onnx_dir))

        quantizer = ORTQuantizer.from_pretrained(str(raw_onnx_dir))
        qconfig = AutoQuantizationConfig.avx2(is_static=False, per_channel=False)
        quantizer.quantize(save_dir=str(onnx_dir), quantization_config=qconfig)
        tokenizer.save_pretrained(str(onnx_dir))
        shutil.rmtree(raw_onnx_dir, ignore_errors=True)
        onnx_exported = True
    except Exception as exc:
        print(f"[warn] ONNX INT8 export dilewati: {exc}")

    # Full held-out report on CPU: prefer real ONNX INT8 quantized runtime when exported
    test_examples = [
        AssistantExample.model_validate({k: v for k, v in r.items() if k != "augmented"})
        for r in test_rows
    ]
    preds: list[AssistantPrediction] = []
    latencies_ms: list[float] = []
    latency_backend = "pytorch_fp32_cpu"

    if onnx_exported:
        calibration_stub = {
            "model_name": model_name,
            "base_model": model_name,
            "best_temperature": best_temp,
            "best_tau": best_tau,
            "num_labels": len(ALL_INTENTS),
        }
        (onnx_dir / "model_card.json").write_text(
            json.dumps(calibration_stub, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        onnx_router = load_assistant_onnx_router(onnx_dir)
        # Warm up ONNX Runtime CPU session once before measuring steady-state latency
        _ = onnx_router("halo")
        latency_backend = "onnxruntime_int8_cpu"
        for ex in test_examples:
            t0 = time.perf_counter()
            norm_utt = normalize_slang(ex.text)
            routed = onnx_router(norm_utt.normalized or ex.text)
            slots = (
                {}
                if routed.needs_clarification or routed.intent == "out_of_scope"
                else extract_slots(norm_utt, routed.intent)
            )
            latencies_ms.append((time.perf_counter() - t0) * 1000.0)
            preds.append(
                AssistantPrediction(
                    intent=routed.intent,
                    confidence=routed.confidence,
                    needs_clarification=routed.needs_clarification,
                    slots=slots,
                )
            )
    else:
        best_model = AutoModelForSequenceClassification.from_pretrained(str(best_ckpt_dir)).to(
            "cpu"
        )
        best_model.eval()
        with torch.no_grad():
            for ex in test_examples:
                t0 = time.perf_counter()
                norm_utt = normalize_slang(ex.text)
                enc = tokenizer(
                    norm_utt.normalized or ex.text,
                    return_tensors="pt",
                    truncation=True,
                    max_length=128,
                )
                logits = best_model(**enc).logits.numpy()
                probs = _softmax(logits, temperature=best_temp)[0]
                top_i = int(np.argmax(probs))
                pred_intent = id2label[top_i]
                conf = float(probs[top_i])
                needs_clar = pred_intent != "out_of_scope" and conf < best_tau
                slots = (
                    {}
                    if needs_clar or pred_intent == "out_of_scope"
                    else extract_slots(norm_utt, pred_intent)
                )
                latencies_ms.append((time.perf_counter() - t0) * 1000.0)
                preds.append(
                    AssistantPrediction(
                        intent=pred_intent,
                        confidence=round(conf, 4),
                        needs_clarification=needs_clar,
                        slots=slots,
                    )
                )

    report = evaluate_predictions(
        test_examples,
        preds,
        latencies_ms,
        tier_label=f"tier-c-{model_name.split('/')[-1]}",
        dataset_name="assistant_corpus.jsonl",
        split_name="test",
    )

    test_f1s = [r["test_macro_f1"] for r in seed_results]
    mean_f1 = sum(test_f1s) / len(test_f1s)
    std_f1 = math.sqrt(sum((x - mean_f1) ** 2 for x in test_f1s) / len(test_f1s))

    model_card = {
        "generated_at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        "tier": "tier-c-indobertweet",
        "model_name": model_name,
        "base_model": model_name,
        "num_labels": len(ALL_INTENTS),
        "max_epochs": max_epochs,
        "early_stopping_patience": patience,
        "dataloader_num_workers": 0,
        "bf16": use_bf16,
        "seeds": list(seeds),
        "seed_results": seed_results,
        "test_macro_f1_mean": round(mean_f1, 4),
        "test_macro_f1_std": round(std_f1, 4),
        "best_temperature": best_temp,
        "best_tau": best_tau,
        "onnx_int8_exported": onnx_exported,
        "latency_backend": latency_backend,
        "held_out_test_metrics": report.model_dump(),
        "hardware_spec": collect_hardware_spec(),
    }
    card_json = json.dumps(model_card, indent=2, ensure_ascii=False) + "\n"
    (out_dir / "model_card.json").write_text(card_json, encoding="utf-8")
    if onnx_exported:
        (onnx_dir / "model_card.json").write_text(card_json, encoding="utf-8")

    if report_prefix is not None:
        report_prefix.parent.mkdir(parents=True, exist_ok=True)
        report_prefix.with_suffix(".json").write_text(
            report.model_dump_json(indent=2) + "\n", encoding="utf-8"
        )
        report_prefix.with_suffix(".md").write_text(render_markdown(report), encoding="utf-8")

    return model_card


def main() -> int:
    parser = argparse.ArgumentParser(description="Train Tier C IndoBERTweet on RTX 4060")
    parser.add_argument("--data-dir", type=Path, default=Path("ml/artifacts/assistant_data"))
    parser.add_argument("--out-dir", type=Path, default=Path("ml/artifacts/assistant_tier_c"))
    parser.add_argument("--model-name", type=str, default=DEFAULT_MODEL_NAME)
    parser.add_argument("--max-epochs", type=int, default=DEFAULT_MAX_EPOCHS)
    parser.add_argument("--patience", type=int, default=DEFAULT_EARLY_STOPPING_PATIENCE)
    parser.add_argument("--seeds", type=int, nargs="+", default=list(DEFAULT_SEEDS))
    parser.add_argument("--report-out", type=Path, default=None)
    args = parser.parse_args()

    card = train_indobertweet_assistant(
        data_dir=args.data_dir,
        out_dir=args.out_dir,
        model_name=args.model_name,
        max_epochs=args.max_epochs,
        patience=args.patience,
        seeds=tuple(args.seeds),
        report_prefix=args.report_out,
    )
    print(
        f"tier-c ({card['base_model']}): mean_test_f1={card['test_macro_f1_mean']:.4f} "
        f"± {card['test_macro_f1_std']:.4f}, T={card['best_temperature']}, tau={card['best_tau']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

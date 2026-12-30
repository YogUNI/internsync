"""Fine-tune IndoBERT / XLM-RoBERTa / mDeBERTa for INTERNSYNC Tier 2 NER (Fase 7.5).

Intended to run on GPU (Google Colab T4 / Kaggle GPU) using `ml/requirements-train.txt`.
Implements the docs/03 §3.3 recipe:
- AutoModelForTokenClassification
- Sliding window tokenization (`max_length=512`, `stride=128`)
- `seqeval` entity-level precision, recall, F1
- Multi-seed runs with EarlyStoppingCallback
- Saves best checkpoint by validation F1 + `training_metrics.json`
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Any

_REPO_ROOT = Path(__file__).resolve().parents[1]
_AI_SRC = _REPO_ROOT / "packages" / "ai" / "src"
_ML_DIR = _REPO_ROOT / "ml"
for _p in (_AI_SRC, _ML_DIR):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

from hardware_check import collect_hardware_spec  # noqa: E402

from internsync_ai.tier2_ner.labels import BIO_LABELS, ID2LABEL, LABEL2ID  # noqa: E402


def _plot_ner_loss_curves(
    history_by_seed: dict[str, list[dict[str, Any]]],
    out_png: Path,
) -> None:
    try:
        import matplotlib.pyplot as plt  # type: ignore[import-not-found]
    except ImportError:
        return

    fig, axes = plt.subplots(1, 2, figsize=(12, 4.5))
    for seed_key, logs in history_by_seed.items():
        tr_ep = [x["epoch"] for x in logs if "loss" in x and "epoch" in x]
        tr_loss = [x["loss"] for x in logs if "loss" in x and "epoch" in x]
        ev_ep = [x["epoch"] for x in logs if "eval_loss" in x and "epoch" in x]
        ev_loss = [x["eval_loss"] for x in logs if "eval_loss" in x and "epoch" in x]
        ev_f1 = [x["eval_f1"] for x in logs if "eval_f1" in x and "epoch" in x]
        if tr_ep:
            axes[0].plot(tr_ep, tr_loss, linestyle="--", alpha=0.75, label=f"Train s{seed_key}")
        if ev_ep:
            axes[0].plot(ev_ep, ev_loss, marker="o", label=f"Val s{seed_key}")
        if ev_ep and ev_f1:
            axes[1].plot(ev_ep, ev_f1, marker="o", label=f"Val F1 s{seed_key}")

    axes[0].set_title("NER Train Loss vs Validation Loss (Anti-Overfitting)")
    axes[0].set_xlabel("Epoch")
    axes[0].set_ylabel("Loss")
    axes[0].legend()
    axes[0].grid(alpha=0.25)

    axes[1].set_title("NER Validation Entity F1 per Epoch")
    axes[1].set_xlabel("Epoch")
    axes[1].set_ylabel("F1")
    axes[1].set_ylim(0.0, 1.05)
    axes[1].legend()
    axes[1].grid(alpha=0.25)

    fig.tight_layout()
    out_png.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_png, dpi=150)
    plt.close(fig)


def _load_bio_jsonl(path: Path) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    if not path.is_file():
        return rows
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            rows.append(json.loads(line))
    return rows


def train_single_seed(
    *,
    data_dir: Path,
    model_name: str,
    out_dir: Path,
    seed: int,
    epochs: int,
    batch_size: int,
    grad_accum: int,
    lr: float,
    max_length: int,
    stride: int,
    patience: int,
    num_workers: int,
    allow_bf16: bool,
    label_smoothing: float = 0.05,
    weight_decay: float = 0.03,
    metric_for_best: str = "eval_loss",
) -> dict[str, Any]:
    """Run one seeded Hugging Face Trainer fine-tuning job and return validation metrics."""
    import numpy as np  # type: ignore[import-not-found]
    import torch  # type: ignore[import-not-found]
    from datasets import Dataset  # type: ignore[import-not-found]
    from seqeval.metrics import (  # type: ignore[import-not-found]
        classification_report,
        f1_score,
        precision_score,
        recall_score,
    )
    from transformers import (  # type: ignore[import-not-found]
        AutoModelForTokenClassification,
        AutoTokenizer,
        DataCollatorForTokenClassification,
        EarlyStoppingCallback,
        Trainer,
        TrainingArguments,
    )

    train_rows = _load_bio_jsonl(data_dir / "train.jsonl")
    val_rows = _load_bio_jsonl(data_dir / "val.jsonl")
    if not train_rows or not val_rows:
        raise ValueError("train.jsonl dan val.jsonl wajib ada dan tidak kosong")

    tokenizer = AutoTokenizer.from_pretrained(model_name, use_fast=True)

    def _tokenize_and_align(batch: dict[str, list[Any]]) -> dict[str, Any]:
        tokenized = tokenizer(
            batch["tokens"],
            is_split_into_words=True,
            truncation=True,
            max_length=max_length,
            stride=stride,
            return_overflowing_tokens=True,
        )
        sample_mapping = tokenized.pop("overflow_to_sample_mapping")
        aligned_labels: list[list[int]] = []

        for window_idx, sample_idx in enumerate(sample_mapping):
            word_ids = tokenized.word_ids(batch_index=window_idx)
            word_tags = batch["labels"][sample_idx]
            prev_word: int | None = None
            label_ids: list[int] = []
            for word_id in word_ids:
                if word_id is None:
                    label_ids.append(-100)
                elif word_id != prev_word:
                    tag = word_tags[word_id]
                    label_ids.append(LABEL2ID.get(tag, 0))
                else:
                    # Subword continuation: mask loss with -100 (standard HF NER practice)
                    label_ids.append(-100)
                prev_word = word_id
            aligned_labels.append(label_ids)

        tokenized["labels"] = aligned_labels
        return dict(tokenized)

    train_ds = Dataset.from_list(train_rows).map(
        _tokenize_and_align,
        batched=True,
        remove_columns=list(train_rows[0].keys()),
    )
    val_ds = Dataset.from_list(val_rows).map(
        _tokenize_and_align,
        batched=True,
        remove_columns=list(val_rows[0].keys()),
    )

    model = AutoModelForTokenClassification.from_pretrained(
        model_name,
        num_labels=len(BIO_LABELS),
        id2label=ID2LABEL,
        label2id=LABEL2ID,
        ignore_mismatched_sizes=True,
    )

    def _compute_metrics(eval_pred: tuple[Any, Any]) -> dict[str, float]:
        logits, labels = eval_pred
        preds = np.argmax(logits, axis=-1)
        true_tags: list[list[str]] = []
        pred_tags: list[list[str]] = []
        for pred_seq, label_seq in zip(preds, labels, strict=True):
            t_seq: list[str] = []
            p_seq: list[str] = []
            for p_id, l_id in zip(pred_seq, label_seq, strict=True):
                if int(l_id) == -100:
                    continue
                t_seq.append(ID2LABEL[int(l_id)])
                p_seq.append(ID2LABEL[int(p_id)])
            true_tags.append(t_seq)
            pred_tags.append(p_seq)
        return {
            "precision": float(precision_score(true_tags, pred_tags, zero_division=0)),
            "recall": float(recall_score(true_tags, pred_tags, zero_division=0)),
            "f1": float(f1_score(true_tags, pred_tags, zero_division=0)),
        }

    seed_dir = out_dir / f"seed-{seed}"
    use_bf16 = bool(allow_bf16 and torch.cuda.is_available() and torch.cuda.is_bf16_supported())
    use_fp16 = bool(torch.cuda.is_available() and not use_bf16)
    greater_is_better = metric_for_best != "eval_loss"
    training_args = TrainingArguments(
        output_dir=str(seed_dir),
        eval_strategy="epoch",
        save_strategy="epoch",
        logging_strategy="epoch",
        learning_rate=lr,
        lr_scheduler_type="cosine",
        warmup_ratio=0.1,
        per_device_train_batch_size=batch_size,
        per_device_eval_batch_size=batch_size,
        gradient_accumulation_steps=grad_accum,
        num_train_epochs=epochs,
        weight_decay=weight_decay,
        label_smoothing_factor=label_smoothing,
        load_best_model_at_end=True,
        metric_for_best_model=metric_for_best,
        greater_is_better=greater_is_better,
        save_total_limit=1,
        save_only_model=True,
        seed=seed,
        bf16=use_bf16,
        fp16=use_fp16,
        dataloader_num_workers=num_workers,
        report_to=[],
    )

    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=train_ds,
        eval_dataset=val_ds,
        processing_class=tokenizer,
        data_collator=DataCollatorForTokenClassification(tokenizer=tokenizer),
        compute_metrics=_compute_metrics,
        callbacks=[EarlyStoppingCallback(early_stopping_patience=patience)],
    )
    trainer.train()
    eval_res = trainer.evaluate()

    # Detailed per-entity classification report on validation set
    pred_out = trainer.predict(val_ds)
    preds = np.argmax(pred_out.predictions, axis=-1)
    true_tags: list[list[str]] = []
    pred_tags: list[list[str]] = []
    for pred_seq, label_seq in zip(preds, pred_out.label_ids, strict=True):
        t_seq: list[str] = []
        p_seq: list[str] = []
        for p_id, l_id in zip(pred_seq, label_seq, strict=True):
            if int(l_id) == -100:
                continue
            t_seq.append(ID2LABEL[int(l_id)])
            p_seq.append(ID2LABEL[int(p_id)])
        true_tags.append(t_seq)
        pred_tags.append(p_seq)

    best_seed_dir = seed_dir / "best"
    trainer.save_model(str(best_seed_dir))
    tokenizer.save_pretrained(str(best_seed_dir))
    (best_seed_dir / "labels.json").write_text(
        json.dumps(ID2LABEL, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    # Remove intermediate Trainer checkpoint-* subdirectories to keep disk usage compact
    for child in seed_dir.glob("checkpoint-*"):
        shutil.rmtree(child, ignore_errors=True)
    if torch.cuda.is_available():
        torch.cuda.empty_cache()

    return {
        "seed": seed,
        "checkpoint": str(best_seed_dir),
        "eval_loss": float(eval_res.get("eval_loss", 0.0)),
        "eval_f1": float(eval_res.get("eval_f1", 0.0)),
        "eval_precision": float(eval_res.get("eval_precision", 0.0)),
        "eval_recall": float(eval_res.get("eval_recall", 0.0)),
        "stopped_epoch": round(float(trainer.state.epoch or 0.0), 2),
        "log_history": list(trainer.state.log_history),
        "report": classification_report(true_tags, pred_tags, zero_division=0),
    }


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Fine-tune IndoBERT / XLM-RoBERTa NER (docs/03 §3.3, docs/16 §3.5)."
    )
    parser.add_argument("--data-dir", type=Path, required=True)
    parser.add_argument("--model-name", type=str, default="indobenchmark/indobert-base-p1")
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument("--seeds", nargs="+", type=int, default=[42, 1337, 2026])
    parser.add_argument("--epochs", type=int, default=25)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--grad-accum", type=int, default=2)
    parser.add_argument("--lr", type=float, default=2.5e-5)
    parser.add_argument("--max-length", type=int, default=384)
    parser.add_argument("--stride", type=int, default=128)
    parser.add_argument("--patience", type=int, default=3)
    parser.add_argument("--label-smoothing", type=float, default=0.05)
    parser.add_argument("--weight-decay", type=float, default=0.03)
    parser.add_argument(
        "--metric-for-best",
        type=str,
        default="eval_loss",
        choices=("eval_loss", "f1"),
    )
    parser.add_argument("--num-workers", type=int, default=0)
    parser.add_argument("--no-bf16", action="store_true")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_arg_parser().parse_args(argv)

    args.out_dir.mkdir(parents=True, exist_ok=True)
    runs: list[dict[str, Any]] = []
    history_by_seed: dict[str, list[dict[str, Any]]] = {}
    for seed in args.seeds:
        print(f"=== Training {args.model_name} (seed={seed}) ===")
        result = train_single_seed(
            data_dir=args.data_dir,
            model_name=args.model_name,
            out_dir=args.out_dir,
            seed=seed,
            epochs=args.epochs,
            batch_size=args.batch_size,
            grad_accum=args.grad_accum,
            lr=args.lr,
            max_length=args.max_length,
            stride=args.stride,
            patience=args.patience,
            num_workers=args.num_workers,
            allow_bf16=not args.no_bf16,
            label_smoothing=args.label_smoothing,
            weight_decay=args.weight_decay,
            metric_for_best=args.metric_for_best,
        )
        history_by_seed[str(seed)] = result.pop("log_history", [])
        runs.append(result)
        print(
            f"seed={seed}: ValLoss={result['eval_loss']:.4f} F1={result['eval_f1']:.4f} "
            f"P={result['eval_precision']:.4f} R={result['eval_recall']:.4f} "
            f"(stopped@{result['stopped_epoch']})"
        )

    _plot_ner_loss_curves(history_by_seed, args.out_dir / "loss_curves.png")
    (args.out_dir / "loss_curves.json").write_text(
        json.dumps(history_by_seed, indent=2) + "\n", encoding="utf-8"
    )

    best_run = max(runs, key=lambda r: float(r["eval_f1"]))
    best_dest = args.out_dir / "best"
    if best_dest.exists():
        shutil.rmtree(best_dest)
    shutil.copytree(Path(best_run["checkpoint"]), best_dest)

    summary = {
        "model_name": args.model_name,
        "max_epochs": args.epochs,
        "early_stopping_patience": args.patience,
        "metric_for_best_model": args.metric_for_best,
        "label_smoothing_factor": args.label_smoothing,
        "weight_decay": args.weight_decay,
        "learning_rate": args.lr,
        "dataloader_num_workers": args.num_workers,
        "best_seed": best_run["seed"],
        "best_f1": best_run["eval_f1"],
        "best_val_loss": best_run["eval_loss"],
        "mean_f1": round(sum(float(r["eval_f1"]) for r in runs) / len(runs), 4),
        "runs": [{k: v for k, v in r.items() if k != "report"} for r in runs],
        "hardware_spec": collect_hardware_spec(),
    }
    (args.out_dir / "training_metrics.json").write_text(
        json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    (args.out_dir / "model_card.json").write_text(
        json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(
        f"Best model saved to {best_dest} "
        f"(seed={best_run['seed']}, F1={best_run['eval_f1']:.4f})"
    )
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())

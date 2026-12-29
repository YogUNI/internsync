"""Grouped-split anti-leakage validator and evaluation harness for Assistant NLP (MAT-17)."""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import time
from collections import Counter
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any, Literal

from internsync_ai.assistant import (
    ALL_INTENTS,
    DEFAULT_CONFIDENCE_THRESHOLD,
    AssistantIntent,
    parse_utterance,
)
from internsync_ai.normalize.text import fold
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from loader import (
    DEFAULT_GOLDEN_DIR,
    GoldenLockError,
    GoldenValidationError,
    verify_lockfile,
    write_lockfile,
)

DEFAULT_ASSISTANT_CORPUS_PATH: Path = DEFAULT_GOLDEN_DIR / "assistant_corpus.jsonl"
DEFAULT_ASSISTANT_LOCK_PATH: Path = DEFAULT_GOLDEN_DIR / "ASSISTANT.sha256"

RegisterKind = Literal["formal", "semi_formal", "slang", "mixed_id_en", "typo"]
SplitKind = Literal["train", "val", "test"]

MIN_OOS_SHARE = 0.15


class AssistantDatasetError(GoldenValidationError):
    """Raised when the assistant corpus violates anti-leakage or balance invariants."""


class AssistantExample(BaseModel):
    """One labeled utterance in the grouped-split Indonesian student assistant corpus."""

    model_config = ConfigDict(extra="forbid")

    id: str
    text: str = Field(min_length=1)
    intent: AssistantIntent
    slots: dict[str, Any] = Field(default_factory=dict)
    template_group_id: str = Field(min_length=1)
    author_id: str = Field(min_length=1)
    style_register: RegisterKind
    split: SplitKind


class AssistantPrediction(BaseModel):
    """Unified prediction record for Tier A, Tier B, or Tier C ablations."""

    model_config = ConfigDict(extra="forbid")

    intent: AssistantIntent
    confidence: float = Field(ge=0.0, le=1.0)
    needs_clarification: bool = False
    slots: dict[str, Any] = Field(default_factory=dict)


class IntentMetric(BaseModel):
    model_config = ConfigDict(extra="forbid")

    intent: AssistantIntent
    support: int
    precision: float
    recall: float
    f1: float


class ConfusionEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    gold: AssistantIntent
    pred: AssistantIntent
    count: int


class AssistantEvalReport(BaseModel):
    model_config = ConfigDict(extra="forbid")

    generated_at: str
    tier_label: str
    dataset: str
    split: str
    total: int
    intent_accuracy: float
    intent_macro_f1: float
    slot_precision: float
    slot_recall: float
    slot_f1: float
    oos_total: int
    oos_false_triggers: int
    oos_false_trigger_rate: float
    ece: float
    latency_p50_ms: float
    latency_p95_ms: float
    per_intent: list[IntentMetric]
    top_confusions: list[ConfusionEntry]


def validate_grouped_split(examples: Sequence[AssistantExample]) -> None:
    """Enforce zero template-group leakage, zero held-out author overlap, and OOS >= 15%."""
    if not examples:
        raise AssistantDatasetError("Korpus asisten kosong.")

    seen_ids: set[str] = set()
    groups_by_split: dict[SplitKind, set[str]] = {"train": set(), "val": set(), "test": set()}
    authors_by_split: dict[SplitKind, set[str]] = {"train": set(), "val": set(), "test": set()}
    texts_by_split: dict[SplitKind, set[str]] = {"train": set(), "val": set(), "test": set()}

    for ex in examples:
        if ex.id in seen_ids:
            raise AssistantDatasetError(f"ID ganda ditemukan: {ex.id}")
        seen_ids.add(ex.id)
        groups_by_split[ex.split].add(ex.template_group_id)
        authors_by_split[ex.split].add(ex.author_id)
        texts_by_split[ex.split].add(fold(ex.text))

    split_pairs: tuple[tuple[SplitKind, SplitKind], ...] = (
        ("train", "val"),
        ("train", "test"),
        ("val", "test"),
    )
    for a, b in split_pairs:
        group_overlap = groups_by_split[a] & groups_by_split[b]
        if group_overlap:
            raise AssistantDatasetError(
                f"Kebocoran template_group_id antara {a} dan {b}: {sorted(group_overlap)[:5]}"
            )
        text_overlap = texts_by_split[a] & texts_by_split[b]
        if text_overlap:
            raise AssistantDatasetError(
                f"Kebocoran teks identik antara {a} dan {b}: {sorted(text_overlap)[:3]}"
            )

    test_author_overlap = authors_by_split["test"] & (
        authors_by_split["train"] | authors_by_split["val"]
    )
    if test_author_overlap:
        raise AssistantDatasetError(
            f"Kebocoran author_id pada held-out test: {sorted(test_author_overlap)}"
        )

    total_oos = sum(1 for ex in examples if ex.intent == "out_of_scope")
    if total_oos / len(examples) < MIN_OOS_SHARE:
        raise AssistantDatasetError(
            f"Proporsi out_of_scope terlalu rendah ({total_oos}/{len(examples)} < 15%)."
        )

    test_items = [ex for ex in examples if ex.split == "test"]
    if test_items:
        test_oos = sum(1 for ex in test_items if ex.intent == "out_of_scope")
        if test_oos / len(test_items) < MIN_OOS_SHARE:
            raise AssistantDatasetError(
                "Proporsi out_of_scope di test terlalu rendah "
                f"({test_oos}/{len(test_items)} < 15%)."
            )


def load_assistant_corpus(
    path: Path = DEFAULT_ASSISTANT_CORPUS_PATH,
    *,
    lockfile: Path | None = DEFAULT_ASSISTANT_LOCK_PATH,
    verify_hash: bool = True,
) -> list[AssistantExample]:
    if not path.is_file():
        raise FileNotFoundError(f"Korpus asisten tidak ditemukan: {path}")
    if verify_hash and lockfile is not None:
        verify_lockfile(lockfile)

    examples: list[AssistantExample] = []
    for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not raw.strip():
            continue
        try:
            obj = json.loads(raw)
            examples.append(AssistantExample.model_validate(obj))
        except (json.JSONDecodeError, ValidationError) as exc:
            raise AssistantDatasetError(f"{path.name}:{lineno}: {exc}") from exc

    validate_grouped_split(examples)
    return examples


def _canonical_slot_value(value: Any) -> str:
    if isinstance(value, list):
        items = sorted({fold(str(v)) for v in value if str(v).strip()})
        return json.dumps(items, ensure_ascii=False)
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, float):
        return f"{value:.2f}"
    if isinstance(value, int):
        return str(value)
    return fold(str(value))


def _slot_pairs(slots: dict[str, Any]) -> set[tuple[str, str]]:
    pairs: set[tuple[str, str]] = set()
    for key, val in slots.items():
        if val is None or val == "" or val == []:
            continue
        pairs.add((key, _canonical_slot_value(val)))
    return pairs


def _percentile(values: Sequence[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(round((pct / 100.0) * (len(ordered) - 1)))))
    return round(ordered[idx], 3)


def _compute_ece(confidences: Sequence[float], correct: Sequence[int], bins: int = 10) -> float:
    if not confidences:
        return 0.0
    n = len(confidences)
    ece = 0.0
    for b in range(bins):
        lo = b / bins
        hi = (b + 1) / bins
        indices = [
            i
            for i, conf in enumerate(confidences)
            if (lo <= conf <= hi if b == bins - 1 else lo <= conf < hi)
        ]
        if not indices:
            continue
        avg_conf = sum(confidences[i] for i in indices) / len(indices)
        avg_acc = sum(correct[i] for i in indices) / len(indices)
        ece += (len(indices) / n) * abs(avg_acc - avg_conf)
    return round(ece, 4)


def evaluate_predictions(
    examples: Sequence[AssistantExample],
    predictions: Sequence[AssistantPrediction],
    latencies_ms: Sequence[float],
    *,
    tier_label: str,
    dataset_name: str,
    split_name: str,
) -> AssistantEvalReport:
    if len(examples) != len(predictions):
        raise ValueError("Jumlah contoh dan prediksi harus sama.")

    total = len(examples)
    correct_flags: list[int] = []
    confidences: list[float] = []
    confusions: Counter[tuple[AssistantIntent, AssistantIntent]] = Counter()

    slot_tp = 0
    slot_fp = 0
    slot_fn = 0

    oos_total = 0
    oos_false_triggers = 0

    for ex, pred in zip(examples, predictions, strict=True):
        is_correct = int(pred.intent == ex.intent)
        correct_flags.append(is_correct)
        confidences.append(pred.confidence)
        if not is_correct:
            confusions[(ex.intent, pred.intent)] += 1

        if ex.intent == "out_of_scope":
            oos_total += 1
            if pred.intent != "out_of_scope" and not pred.needs_clarification:
                oos_false_triggers += 1

        gold_pairs = _slot_pairs(ex.slots)
        pred_pairs = _slot_pairs(pred.slots)
        # Only score slots that appear in gold or were predicted for in-scope intents
        slot_tp += len(gold_pairs & pred_pairs)
        slot_fp += len(pred_pairs - gold_pairs)
        slot_fn += len(gold_pairs - pred_pairs)

    per_intent: list[IntentMetric] = []
    present_f1s: list[float] = []
    for intent in ALL_INTENTS:
        tp = sum(
            1
            for ex, pred in zip(examples, predictions, strict=True)
            if ex.intent == intent and pred.intent == intent
        )
        fp = sum(
            1
            for ex, pred in zip(examples, predictions, strict=True)
            if ex.intent != intent and pred.intent == intent
        )
        fn = sum(
            1
            for ex, pred in zip(examples, predictions, strict=True)
            if ex.intent == intent and pred.intent != intent
        )
        support = tp + fn
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) else 0.0
        if support > 0:
            present_f1s.append(f1)
        per_intent.append(
            IntentMetric(
                intent=intent,
                support=support,
                precision=round(prec, 4),
                recall=round(rec, 4),
                f1=round(f1, 4),
            )
        )

    accuracy = sum(correct_flags) / total if total else 0.0
    macro_f1 = sum(present_f1s) / len(present_f1s) if present_f1s else 0.0
    slot_prec = slot_tp / (slot_tp + slot_fp) if (slot_tp + slot_fp) else 1.0
    slot_rec = slot_tp / (slot_tp + slot_fn) if (slot_tp + slot_fn) else 1.0
    slot_f1 = (2 * slot_prec * slot_rec / (slot_prec + slot_rec)) if (slot_prec + slot_rec) else 0.0
    oos_ftr = oos_false_triggers / oos_total if oos_total else 0.0

    top_confusions = [
        ConfusionEntry(gold=g, pred=p, count=c)
        for (g, p), c in confusions.most_common(10)
    ]

    return AssistantEvalReport(
        generated_at=dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        tier_label=tier_label,
        dataset=dataset_name,
        split=split_name,
        total=total,
        intent_accuracy=round(accuracy, 4),
        intent_macro_f1=round(macro_f1, 4),
        slot_precision=round(slot_prec, 4),
        slot_recall=round(slot_rec, 4),
        slot_f1=round(slot_f1, 4),
        oos_total=oos_total,
        oos_false_triggers=oos_false_triggers,
        oos_false_trigger_rate=round(oos_ftr, 4),
        ece=_compute_ece(confidences, correct_flags),
        latency_p50_ms=_percentile(latencies_ms, 50),
        latency_p95_ms=_percentile(latencies_ms, 95),
        per_intent=per_intent,
        top_confusions=top_confusions,
    )


def evaluate_tier_a(
    examples: Sequence[AssistantExample],
    *,
    threshold: float = DEFAULT_CONFIDENCE_THRESHOLD,
    dataset_name: str = "assistant_corpus.jsonl",
    split_name: str = "test",
    predictor: Callable[[str], AssistantPrediction] | None = None,
) -> AssistantEvalReport:
    preds: list[AssistantPrediction] = []
    latencies: list[float] = []

    for ex in examples:
        t0 = time.perf_counter()
        if predictor is not None:
            pred = predictor(ex.text)
        else:
            parsed = parse_utterance(ex.text, threshold=threshold)
            pred = AssistantPrediction(
                intent=parsed.intent,
                confidence=parsed.confidence,
                needs_clarification=parsed.needs_clarification,
                slots=parsed.slots,
            )
        latencies.append((time.perf_counter() - t0) * 1000.0)
        preds.append(pred)

    return evaluate_predictions(
        examples,
        preds,
        latencies,
        tier_label="tier-a-slang-rules",
        dataset_name=dataset_name,
        split_name=split_name,
    )


def render_markdown(report: AssistantEvalReport) -> str:
    oos_pct = report.oos_false_trigger_rate * 100
    lines = [
        f"# Laporan Evaluasi Otak Asisten INTERNSYNC — `{report.tier_label}`",
        "",
        f"- **Tanggal (UTC):** {report.generated_at}",
        f"- **Dataset / Split:** `{report.dataset}` (`{report.split}`, `n={report.total}`)",
        "- **Integritas split:** grouped-split anti-kebocoran (`0` overlap `template_group_id`, "
        "`0` overlap `author_id` pada `test`, `OOS >= 15%`).",
        "",
        "## Ringkasan Metrik Utama",
        "",
        "| Metrik | Nilai | Target / Catatan |",
        "|---|---:|---|",
        f"| **Intent Macro-F1** | **{report.intent_macro_f1:.4f}** "
        f"| {len(ALL_INTENTS)} kelas ({len(ALL_INTENTS) - 1} intent + `out_of_scope`) |",
        f"| **Intent Accuracy** | {report.intent_accuracy:.4f} | Exact match intent |",
        f"| **Slot Exact-Match F1** | {report.slot_f1:.4f} "
        f"| P={report.slot_precision:.4f}, R={report.slot_recall:.4f} |",
        f"| **OOS False-Trigger Rate** | **{oos_pct:.2f}%** "
        f"| {report.oos_false_triggers}/{report.oos_total} (target ≤ 5%) |",
        f"| **ECE (10-bin)** | {report.ece:.4f} | Kalibrasi keyakinan |",
        f"| **Latency P50 / P95 CPU** | {report.latency_p50_ms:.2f} / "
        f"{report.latency_p95_ms:.2f} ms | Target P95 ≤ 80 ms |",
        "",
        "## Rincian Per Intent",
        "",
        "| Intent | Support | Precision | Recall | F1 |",
        "|---|---:|---:|---:|---:|",
    ]
    for row in report.per_intent:
        if row.support == 0:
            continue
        lines.append(
            f"| `{row.intent}` | {row.support} | {row.precision:.4f} "
            f"| {row.recall:.4f} | {row.f1:.4f} |"
        )
    if report.top_confusions:
        lines.extend(["", "## Kesalahan Teratas (Confusion Pairs)", ""])
        for item in report.top_confusions:
            lines.append(f"- `{item.gold}` → `{item.pred}`: {item.count}")
    lines.append("")
    return "\n".join(lines)


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Evaluate INTERNSYNC Assistant NLP corpus")
    parser.add_argument("--corpus", type=Path, default=DEFAULT_ASSISTANT_CORPUS_PATH)
    parser.add_argument("--lock", type=Path, default=DEFAULT_ASSISTANT_LOCK_PATH)
    parser.add_argument("--split", choices=("train", "val", "test", "all"), default="test")
    parser.add_argument("--check", action="store_true", help="Verify lockfile and grouped split")
    parser.add_argument("--write-lock", action="store_true", help="Write SHA-256 lockfile")
    parser.add_argument("--out", type=Path, default=None, help="Output prefix without extension")
    args = parser.parse_args(argv)

    if args.write_lock:
        examples = load_assistant_corpus(args.corpus, lockfile=None, verify_hash=False)
        write_lockfile([args.corpus], args.lock)
        print(f"assistant-lock: OK ({len(examples)} examples -> {args.lock.name})")
        return 0

    try:
        examples = load_assistant_corpus(args.corpus, lockfile=args.lock, verify_hash=True)
    except (GoldenLockError, AssistantDatasetError, FileNotFoundError) as exc:
        print(f"assistant-eval: GAGAL: {exc}", file=sys.stderr)
        return 1

    if args.check:
        counts = Counter(ex.split for ex in examples)
        oos = sum(1 for ex in examples if ex.intent == "out_of_scope")
        print(
            f"assistant-check: OK (total={len(examples)}, train={counts['train']}, "
            f"val={counts['val']}, test={counts['test']}, oos={oos}/{len(examples)})"
        )
        return 0

    subset = examples if args.split == "all" else [ex for ex in examples if ex.split == args.split]
    report = evaluate_tier_a(subset, dataset_name=args.corpus.name, split_name=args.split)

    if args.out is not None:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.with_suffix(".json").write_text(
            report.model_dump_json(indent=2) + "\n", encoding="utf-8"
        )
        args.out.with_suffix(".md").write_text(render_markdown(report), encoding="utf-8")

    print(
        f"assistant-eval ({report.split}, n={report.total}): "
        f"macro_f1={report.intent_macro_f1:.4f} acc={report.intent_accuracy:.4f} "
        f"slot_f1={report.slot_f1:.4f} oos_ftr={report.oos_false_trigger_rate * 100:.2f}% "
        f"ece={report.ece:.4f} p95={report.latency_p95_ms:.2f}ms"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

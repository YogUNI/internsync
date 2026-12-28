"""Tier B Classical ML Assistant Classifier (TF-IDF Word+Char + Calibrated Linear, MAT-17).

Strict anti-overfitting protocol:
- 5-fold GroupKFold CV on `template_group_id` to choose regularization `C`.
- Probability calibration + confidence threshold `tau` selected strictly on `val`.
- Final metrics reported once on untouched held-out `test` split.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import time
from pathlib import Path
from typing import Any

_REPO_ROOT = Path(__file__).resolve().parents[2]
for _p in (_REPO_ROOT / "packages" / "ai" / "src", _REPO_ROOT / "eval", _REPO_ROOT / "ml"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

from hardware_check import collect_hardware_spec  # noqa: E402
from internsync_ai.assistant import extract_slots, normalize_slang  # noqa: E402

from assistant_eval import (  # noqa: E402
    AssistantExample,
    AssistantPrediction,
    evaluate_predictions,
    render_markdown,
)


def _featurize_text(raw_text: str) -> str:
    norm = normalize_slang(raw_text).normalized
    return f"{norm} || {raw_text.strip().lower()}"


def _load_jsonl(path: Path) -> list[dict[str, Any]]:
    return [
        json.loads(line)
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]


def train_and_evaluate_tier_b(
    *,
    data_dir: Path,
    out_dir: Path,
    report_prefix: Path | None = None,
    seed: int = 42,
) -> dict[str, Any]:
    import joblib
    import numpy as np
    from sklearn.calibration import CalibratedClassifierCV
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import f1_score
    from sklearn.model_selection import GroupKFold
    from sklearn.pipeline import FeatureUnion, Pipeline

    train_rows = _load_jsonl(data_dir / "train.jsonl")
    val_rows = _load_jsonl(data_dir / "val.jsonl")
    test_rows = _load_jsonl(data_dir / "test.jsonl")

    x_train = [_featurize_text(r["text"]) for r in train_rows]
    y_train = [str(r["intent"]) for r in train_rows]
    g_train = [str(r["template_group_id"]) for r in train_rows]

    x_val = [_featurize_text(r["text"]) for r in val_rows]
    y_val = [str(r["intent"]) for r in val_rows]

    def _make_pipeline(c_value: float) -> Pipeline:
        features = FeatureUnion(
            [
                (
                    "word_tfidf",
                    TfidfVectorizer(
                        ngram_range=(1, 2),
                        sublinear_tf=True,
                        min_df=1,
                        max_features=12000,
                    ),
                ),
                (
                    "char_tfidf",
                    TfidfVectorizer(
                        analyzer="char_wb",
                        ngram_range=(3, 5),
                        sublinear_tf=True,
                        min_df=2,
                        max_features=20000,
                    ),
                ),
            ]
        )
        clf = LogisticRegression(
            C=c_value,
            max_iter=1500,
            class_weight="balanced",
            random_state=seed,
        )
        return Pipeline([("features", features), ("clf", clf)])

    # 1. 5-fold GroupKFold CV on template_group_id
    gkf = GroupKFold(n_splits=5)
    cv_scores: dict[str, float] = {}
    best_c = 1.0
    best_cv = -1.0
    for c_val in (0.25, 0.5, 1.0, 2.0, 4.0):
        fold_f1s: list[float] = []
        for tr_idx, va_idx in gkf.split(x_train, y_train, groups=g_train):
            pipe = _make_pipeline(c_val)
            pipe.fit([x_train[i] for i in tr_idx], [y_train[i] for i in tr_idx])
            preds = pipe.predict([x_train[i] for i in va_idx])
            fold_f1s.append(
                float(f1_score([y_train[i] for i in va_idx], preds, average="macro"))
            )
        mean_f1 = float(np.mean(fold_f1s))
        cv_scores[str(c_val)] = round(mean_f1, 4)
        if mean_f1 > best_cv:
            best_cv = mean_f1
            best_c = c_val

    # 2. Fit calibrated model on full train split
    base_pipe = _make_pipeline(best_c)
    calibrated = CalibratedClassifierCV(base_pipe, method="sigmoid", cv=3)
    calibrated.fit(x_train, y_train)
    classes = list(calibrated.classes_)

    # 3. Sweep confidence threshold `tau` strictly on validation split
    val_probs = calibrated.predict_proba(x_val)
    best_tau = 0.55
    best_val_obj = -1.0
    val_sweep: list[dict[str, float]] = []
    for tau in (0.35, 0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75):
        val_preds: list[str] = []
        oos_total = 0
        oos_ft = 0
        for row_idx, probs in enumerate(val_probs):
            top_i = int(np.argmax(probs))
            pred_label = classes[top_i]
            conf = float(probs[top_i])
            needs_clar = pred_label != "out_of_scope" and conf < tau
            val_preds.append(pred_label)
            if y_val[row_idx] == "out_of_scope":
                oos_total += 1
                if pred_label != "out_of_scope" and not needs_clar:
                    oos_ft += 1
        val_f1 = float(f1_score(y_val, val_preds, average="macro"))
        oos_ftr = oos_ft / oos_total if oos_total else 0.0
        # Penalize thresholds that violate OOS-FTR <= 5%
        obj = val_f1 - (0.5 if oos_ftr > 0.05 else 0.0)
        val_sweep.append(
            {
                "tau": tau,
                "val_macro_f1": round(val_f1, 4),
                "val_oos_ftr": round(oos_ftr, 4),
            }
        )
        if obj > best_val_obj:
            best_val_obj = obj
            best_tau = tau

    # 4. Single honest evaluation on untouched held-out test split
    test_examples = [
        AssistantExample.model_validate({k: v for k, v in r.items() if k != "augmented"})
        for r in test_rows
    ]
    test_preds: list[AssistantPrediction] = []
    latencies_ms: list[float] = []
    for ex in test_examples:
        t0 = time.perf_counter()
        probs = calibrated.predict_proba([_featurize_text(ex.text)])[0]
        top_i = int(np.argmax(probs))
        pred_intent = classes[top_i]
        conf = float(probs[top_i])
        needs_clar = pred_intent != "out_of_scope" and conf < best_tau
        slots = (
            {}
            if needs_clar or pred_intent == "out_of_scope"
            else extract_slots(normalize_slang(ex.text), pred_intent)
        )
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)
        test_preds.append(
            AssistantPrediction(
                intent=pred_intent,
                confidence=round(conf, 4),
                needs_clarification=needs_clar,
                slots=slots,
            )
        )

    report = evaluate_predictions(
        test_examples,
        test_preds,
        latencies_ms,
        tier_label=f"tier-b-tfidf-calibrated-C{best_c}",
        dataset_name="assistant_corpus.jsonl",
        split_name="test",
    )

    out_dir.mkdir(parents=True, exist_ok=True)
    model_path = out_dir / "tier_b_intent.joblib"
    joblib.dump({"model": calibrated, "tau": best_tau, "classes": classes}, model_path)
    size_mb = round(model_path.stat().st_size / (1024 * 1024), 3)

    model_card = {
        "generated_at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        "tier": "tier-b-tfidf-calibrated",
        "best_C": best_c,
        "group_cv_5fold_macro_f1": cv_scores,
        "calibrated_tau": best_tau,
        "val_tau_sweep": val_sweep,
        "artifact_size_mb": size_mb,
        "held_out_test_metrics": report.model_dump(),
        "hardware_spec": collect_hardware_spec(),
    }
    (out_dir / "model_card_tier_b.json").write_text(
        json.dumps(model_card, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    if report_prefix is not None:
        report_prefix.parent.mkdir(parents=True, exist_ok=True)
        report_prefix.with_suffix(".json").write_text(
            report.model_dump_json(indent=2) + "\n", encoding="utf-8"
        )
        report_prefix.with_suffix(".md").write_text(render_markdown(report), encoding="utf-8")

    return model_card


def main() -> int:
    parser = argparse.ArgumentParser(description="Train Tier B Calibrated TF-IDF Assistant model")
    parser.add_argument("--data-dir", type=Path, default=Path("ml/artifacts/assistant_data"))
    parser.add_argument("--out-dir", type=Path, default=Path("ml/artifacts/assistant_tier_b"))
    parser.add_argument("--report-out", type=Path, default=None)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    card = train_and_evaluate_tier_b(
        data_dir=args.data_dir,
        out_dir=args.out_dir,
        report_prefix=args.report_out,
        seed=args.seed,
    )
    m = card["held_out_test_metrics"]
    print(
        f"tier-b (test n={m['total']}, C={card['best_C']}, tau={card['calibrated_tau']}): "
        f"macro_f1={m['intent_macro_f1']:.4f} slot_f1={m['slot_f1']:.4f} "
        f"oos_ftr={m['oos_false_trigger_rate'] * 100:.2f}% ece={m['ece']:.4f} "
        f"p95={m['latency_p95_ms']:.2f}ms size={card['artifact_size_mb']}MB"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

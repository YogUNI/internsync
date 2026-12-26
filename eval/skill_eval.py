"""Skill-matching threshold tuning and evaluation on 100 labeled pairs (docs/10 7.6, docs/03 §5)."""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import sys
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Literal

from internsync_ai.eligibility import Profile, Weights, skill_breakdown
from internsync_ai.models import Field, JobRequirements
from internsync_ai.normalize.text import fold
from pydantic import BaseModel, ConfigDict, ValidationError

from loader import (
    DEFAULT_GOLDEN_DIR,
    GoldenLockError,
    GoldenValidationError,
    verify_lockfile,
    write_lockfile,
)

DEFAULT_SKILL_PAIRS_PATH: Path = DEFAULT_GOLDEN_DIR / "skill_pairs.jsonl"
DEFAULT_SKILL_LOCK_PATH: Path = DEFAULT_GOLDEN_DIR / "SKILL_PAIRS.sha256"

PairCategory = Literal["exact_alias", "semantic_close", "hard_negative", "unrelated"]


class SkillPair(BaseModel):
    """One labeled (profile_skill, requirement_skill) pair for Fase 7.6."""

    model_config = ConfigDict(extra="forbid")

    id: str
    profile_skill: str
    requirement_skill: str
    match: bool
    category: PairCategory


class ThresholdPoint(BaseModel):
    """Metrics for one matching configuration or cosine threshold."""

    model_config = ConfigDict(extra="forbid")

    label: str
    threshold: float | None = None
    total: int
    tp: int
    fp: int
    fn: int
    tn: int
    precision: float
    recall: float
    f1: float
    accuracy: float
    hard_negative_fp: int
    semantic_recall: float
    false_positives: list[str]
    false_negatives: list[str]


class ModelSweepReport(BaseModel):
    """Full threshold sweep result for one embedding model."""

    model_config = ConfigDict(extra="forbid")

    model_name: str
    best: ThresholdPoint
    curve: list[ThresholdPoint]


class SkillTuningReport(BaseModel):
    """Complete Fase 7.6 skill matching report serialized to JSON."""

    model_config = ConfigDict(extra="forbid")

    generated_at: str
    dataset: str
    pair_count: int
    alias_baseline: ThresholdPoint
    sweeps: list[ModelSweepReport]


def load_skill_pairs(
    path: Path = DEFAULT_SKILL_PAIRS_PATH,
    *,
    lockfile: Path | None = None,
    verify_hash: bool = True,
) -> list[SkillPair]:
    """Load and validate labeled skill pairs, checking SKILL_PAIRS.sha256 when enabled."""
    if not path.exists():
        raise GoldenValidationError(f"berkas pasangan keterampilan tidak ditemukan: {path}")

    if verify_hash:
        effective_lock = lockfile if lockfile is not None else path.parent / "SKILL_PAIRS.sha256"
        locked = verify_lockfile(effective_lock)
        if path.name not in locked:
            raise GoldenLockError(
                f"{path.name} tidak terdaftar di berkas kunci {effective_lock.name}"
            )

    pairs: list[SkillPair] = []
    seen_ids: set[str] = set()
    for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        try:
            raw = json.loads(line)
        except json.JSONDecodeError as exc:
            raise GoldenValidationError(
                f"{path.name}:{lineno}: JSON tidak valid: {exc.msg}"
            ) from exc
        try:
            pair = SkillPair.model_validate(raw)
        except ValidationError as exc:
            raise GoldenValidationError(f"{path.name}:{lineno}: {exc}") from exc
        if pair.id in seen_ids:
            raise GoldenValidationError(f"{path.name}:{lineno}: id duplikat ({pair.id})")
        seen_ids.add(pair.id)
        pairs.append(pair)

    if not pairs:
        raise GoldenValidationError(f"{path.name}: berkas pasangan keterampilan kosong")
    return pairs


def _cosine(a: Sequence[float], b: Sequence[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


def _alias_matches(profile_skill: str, requirement_skill: str) -> bool:
    req = JobRequirements(
        required_skills=Field(value=[requirement_skill], status="ditemukan", confidence=1.0)
    )
    items = skill_breakdown(
        Profile(skills=(profile_skill,)),
        req,
        Weights(embedding_enabled=False),
    )
    return bool(items and items[0].match > 0.0)


def _score_decisions(
    pairs: list[SkillPair],
    decisions: list[bool],
    *,
    label: str,
    threshold: float | None = None,
) -> ThresholdPoint:
    tp = fp = fn = tn = 0
    hard_neg_fp = 0
    sem_total = 0
    sem_hit = 0
    fp_ids: list[str] = []
    fn_ids: list[str] = []

    for pair, pred in zip(pairs, decisions, strict=True):
        if pair.category == "semantic_close":
            sem_total += 1
            if pred:
                sem_hit += 1

        if pair.match and pred:
            tp += 1
        elif not pair.match and pred:
            fp += 1
            fp_ids.append(f"{pair.id} ({pair.profile_skill} ↔ {pair.requirement_skill})")
            if pair.category == "hard_negative":
                hard_neg_fp += 1
        elif pair.match and not pred:
            fn += 1
            fn_ids.append(f"{pair.id} ({pair.profile_skill} ↔ {pair.requirement_skill})")
        else:
            tn += 1

    precision = tp / (tp + fp) if (tp + fp) > 0 else 1.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2.0 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    accuracy = (tp + tn) / len(pairs) if pairs else 0.0
    semantic_recall = sem_hit / sem_total if sem_total > 0 else 0.0

    return ThresholdPoint(
        label=label,
        threshold=threshold,
        total=len(pairs),
        tp=tp,
        fp=fp,
        fn=fn,
        tn=tn,
        precision=round(precision, 4),
        recall=round(recall, 4),
        f1=round(f1, 4),
        accuracy=round(accuracy, 4),
        hard_negative_fp=hard_neg_fp,
        semantic_recall=round(semantic_recall, 4),
        false_positives=fp_ids,
        false_negatives=fn_ids,
    )


def evaluate_alias_only(pairs: list[SkillPair]) -> ThresholdPoint:
    """Evaluate the deterministic alias/fuzzy engine (USE_EMBEDDINGS=false)."""
    decisions = [_alias_matches(p.profile_skill, p.requirement_skill) for p in pairs]
    return _score_decisions(pairs, decisions, label="alias-only", threshold=None)


def sweep_thresholds(
    pairs: list[SkillPair],
    *,
    model_name: str,
    vectors: Mapping[str, Sequence[float]],
    thresholds: Sequence[float] | None = None,
) -> ModelSweepReport:
    """Sweep cosine similarity thresholds for alias + embedding hybrid matching."""
    grid = (
        list(thresholds)
        if thresholds is not None
        else [round(0.50 + 0.02 * i, 2) for i in range(24)]
    )
    alias_hits = [_alias_matches(p.profile_skill, p.requirement_skill) for p in pairs]

    def _lookup(text: str) -> Sequence[float]:
        if text in vectors:
            return vectors[text]
        folded = fold(text)
        if folded in vectors:
            return vectors[folded]
        raise KeyError(f"vektor tidak ditemukan untuk istilah: {text!r}")

    sims = [
        _cosine(_lookup(p.profile_skill), _lookup(p.requirement_skill))
        for p in pairs
    ]

    curve: list[ThresholdPoint] = []
    for thr in grid:
        decisions = [
            hit or (sim >= thr)
            for hit, sim in zip(alias_hits, sims, strict=True)
        ]
        curve.append(
            _score_decisions(
                pairs,
                decisions,
                label=f"{model_name}@{thr:.2f}",
                threshold=thr,
            )
        )

    # Prefer highest F1; tie-break by fewest hard_negative FP, then higher precision, then threshold
    best = max(
        curve,
        key=lambda pt: (pt.f1, -pt.hard_negative_fp, pt.precision, pt.threshold or 0.0),
    )
    return ModelSweepReport(model_name=model_name, best=best, curve=curve)


def render_skill_tuning_markdown(
    alias_baseline: ThresholdPoint,
    sweeps: list[ModelSweepReport],
    *,
    pair_count: int,
) -> str:
    """Render Markdown comparison & threshold curves for eval/reports/skill-matching-tuning.md."""
    lines: list[str] = [
        "# Laporan Penyetelan Kecocokan Keterampilan (Fase 7.6)",
        "",
        f"- **Dataset:** `eval/golden/skill_pairs.jsonl` ({pair_count} pasangan berlabel manual: "
        "25 `exact_alias`, 25 `semantic_close`, 30 `hard_negative`, 20 `unrelated`)",
        "- **Prinsip privasi:** Evaluasi memakai model embedding lokal (offline, tanpa API AI).",
        "",
        "## Ringkasan Perbandingan Model",
        (
            "| Mode / Model | Ambang Terbaik | Precision | Recall | F1 | Akurasi | "
            "Recall Semantik | Hard-Negative FP |"
        ),
        "|---|---:|---:|---:|---:|---:|---:|---:|",
        (
            f"| `alias-only` (`USE_EMBEDDINGS=false`) | — | {alias_baseline.precision:.4f} | "
            f"{alias_baseline.recall:.4f} | **{alias_baseline.f1:.4f}** | "
            f"{alias_baseline.accuracy * 100:.1f}% | "
            f"{alias_baseline.semantic_recall * 100:.1f}% | "
            f"{alias_baseline.hard_negative_fp} |"
        ),
    ]

    for sweep in sweeps:
        b = sweep.best
        thr_str = f"{b.threshold:.2f}" if b.threshold is not None else "—"
        lines.append(
            f"| `alias + {sweep.model_name}` | `{thr_str}` | {b.precision:.4f} | "
            f"{b.recall:.4f} | **{b.f1:.4f}** | {b.accuracy * 100:.1f}% | "
            f"{b.semantic_recall * 100:.1f}% | {b.hard_negative_fp} |"
        )

    for sweep in sweeps:
        lines.extend(
            [
                "",
                f"## Kurva Ambang — `{sweep.model_name}`",
                "| Ambang | Precision | Recall | F1 | Akurasi | Recall Semantik | Hard-Neg FP |",
                "|---:|---:|---:|---:|---:|---:|---:|",
            ]
        )
        for pt in sweep.curve:
            thr_str = f"{pt.threshold:.2f}" if pt.threshold is not None else "—"
            mark = " **" if pt.threshold == sweep.best.threshold else ""
            end_mark = "**" if mark else ""
            lines.append(
                f"| `{thr_str}` | {pt.precision:.4f} | {pt.recall:.4f} | "
                f"{mark}{pt.f1:.4f}{end_mark} | {pt.accuracy * 100:.1f}% | "
                f"{pt.semantic_recall * 100:.1f}% | {pt.hard_negative_fp} |"
            )

        if sweep.best.false_positives:
            lines.extend(
                ["", f"### False Positive pada ambang terbaik (`{sweep.best.threshold:.2f}`)"]
            )
            for fp in sweep.best.false_positives:
                lines.append(f"- {fp}")

    return "\n".join(lines) + "\n"


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Evaluasi & penyetelan ambang kecocokan keterampilan (Fase 7.6)."
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verifikasi SKILL_PAIRS.sha256 dan validasi 100 pasangan keterampilan.",
    )
    parser.add_argument(
        "--write-lock",
        action="store_true",
        help="Tulis ulang SKILL_PAIRS.sha256 (hanya dengan ADR).",
    )
    parser.add_argument(
        "--sweep-vectors",
        type=Path,
        default=None,
        help="Berkas JSON `{model_name: {term: [float, ...]}}` untuk menyapu ambang cosine.",
    )
    parser.add_argument(
        "--out-prefix",
        type=Path,
        default=None,
        help="Prefix keluaran laporan JSON & MD (mis. reports/skill-matching-tuning).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    if args.write_lock:
        entries = write_lockfile([DEFAULT_SKILL_PAIRS_PATH], DEFAULT_SKILL_LOCK_PATH)
        for name, digest in entries.items():
            print(f"{digest}  {name}")
        return 0

    try:
        pairs = load_skill_pairs(DEFAULT_SKILL_PAIRS_PATH, lockfile=DEFAULT_SKILL_LOCK_PATH)
    except (GoldenLockError, GoldenValidationError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    if args.check:
        print(
            f"OK: {DEFAULT_SKILL_LOCK_PATH.name} valid; "
            f"{DEFAULT_SKILL_PAIRS_PATH.name}={len(pairs)} pasangan."
        )
        return 0

    alias_baseline = evaluate_alias_only(pairs)
    sweeps: list[ModelSweepReport] = []

    if args.sweep_vectors is not None:
        raw_vectors: dict[str, dict[str, list[float]]] = json.loads(
            args.sweep_vectors.read_text(encoding="utf-8")
        )
        for model_name, vec_map in raw_vectors.items():
            sweeps.append(sweep_thresholds(pairs, model_name=model_name, vectors=vec_map))

    report = SkillTuningReport(
        generated_at=dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        dataset=DEFAULT_SKILL_PAIRS_PATH.name,
        pair_count=len(pairs),
        alias_baseline=alias_baseline,
        sweeps=sweeps,
    )

    print(
        f"ALIAS-ONLY: P={alias_baseline.precision:.4f} R={alias_baseline.recall:.4f} "
        f"F1={alias_baseline.f1:.4f} hard_neg_fp={alias_baseline.hard_negative_fp}"
    )
    for sw in sweeps:
        b = sw.best
        print(
            f"MODEL {sw.model_name} @ {b.threshold:.2f}: P={b.precision:.4f} R={b.recall:.4f} "
            f"F1={b.f1:.4f} sem_R={b.semantic_recall:.4f} hard_neg_fp={b.hard_negative_fp}"
        )

    if args.out_prefix is not None:
        args.out_prefix.parent.mkdir(parents=True, exist_ok=True)
        json_path = args.out_prefix.with_suffix(".json")
        md_path = args.out_prefix.with_suffix(".md")
        json_path.write_text(
            json.dumps(report.model_dump(mode="json"), ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
            newline="\n",
        )
        md_path.write_text(
            render_skill_tuning_markdown(alias_baseline, sweeps, pair_count=len(pairs)),
            encoding="utf-8",
            newline="\n",
        )
        print(f"Laporan ditulis ke: {json_path} & {md_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

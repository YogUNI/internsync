"""Deterministic extraction metrics, failure grouping, and regression gates (docs/09 §4–5)."""

from __future__ import annotations

import datetime as dt
import math
import re
from collections import defaultdict
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any

from internsync_ai.models import JOB_REQUIREMENT_FIELDS, Evidence, Field, JobRequirements
from internsync_ai.normalize.documents import normalize_document
from internsync_ai.normalize.majors import normalize_major
from internsync_ai.normalize.skills import normalize_skill
from pydantic import BaseModel, ConfigDict
from rapidfuzz import fuzz

from loader import GoldenExample

CORE_EVAL_FIELDS: tuple[str, ...] = (
    "min_semester",
    "accepted_majors",
    "min_gpa",
    "deadline",
    "required_documents",
)

_LIST_FIELDS: frozenset[str] = frozenset(
    {
        "accepted_majors",
        "required_documents",
        "required_skills",
        "preferred_skills",
        "benefits",
    }
)
_NUMERIC_FLOAT_FIELDS: frozenset[str] = frozenset({"min_gpa", "duration_months"})
_LIST_NORMALIZERS: dict[str, Callable[[str], str | None]] = {
    "accepted_majors": normalize_major,
    "required_documents": normalize_document,
    "required_skills": normalize_skill,
    "preferred_skills": normalize_skill,
}
_FUZZY_QUOTE_THRESHOLD = 90
_WHITESPACE_RE = re.compile(r"\s+")


@dataclass(frozen=True)
class ExamplePrediction:
    """Pipeline prediction paired with its golden record and runtime telemetry."""

    example: GoldenExample
    requirements: JobRequirements
    cleaned_text: str
    latency_ms: float
    cost_usd: float
    tiers: list[str]
    llm_error: str | None = None


class FieldMetrics(BaseModel):
    """Aggregated quality counters and scores for one extraction field."""

    model_config = ConfigDict(extra="forbid")

    tp: int = 0
    fp: int = 0
    fn: int = 0
    tn: int = 0
    exact_matches: int = 0
    total: int = 0
    precision: float = 0.0
    recall: float = 0.0
    f1: float = 0.0
    exact_match_rate: float = 0.0
    unsupported_quotes: int = 0
    false_fills: int = 0


class EvalReport(BaseModel):
    """Structured evaluation report serialized to eval/reports/<pipeline_version>.json."""

    model_config = ConfigDict(extra="forbid")

    pipeline_version: str
    dataset_name: str
    tiers: list[str]
    seed: int
    generated_at: str
    example_count: int
    core_f1_macro: float
    overall_f1_macro: float
    exact_match_rate: float
    hallucination_rate: float
    unsupported_quote_count: int
    filled_field_count: int
    false_fill_rate: float
    false_fill_count: int
    absent_gold_count: int
    correction_rate: float | None = None
    latency_p50_ms: float
    latency_p95_ms: float
    latency_mean_ms: float
    total_cost_usd: float
    mean_cost_usd: float
    error_count: int = 0
    per_field: dict[str, FieldMetrics]
    failure_groups: dict[str, dict[str, list[dict[str, Any]]]]


def _fold_text(value: str) -> str:
    return _WHITESPACE_RE.sub(" ", value.strip().casefold())


def _canonicalize_list(field_name: str, items: list[Any]) -> frozenset[str]:
    normalizer = _LIST_NORMALIZERS.get(field_name)
    out: set[str] = set()
    for raw in items:
        text = str(raw).strip()
        if not text:
            continue
        canonical = normalizer(text) if normalizer is not None else None
        out.add(_fold_text(canonical or text))
    return frozenset(out)


def canonicalize_value(field_name: str, value: Any) -> Any:
    """Normalize gold and predicted values consistently before comparison."""
    if value is None:
        return None
    if field_name in _LIST_FIELDS:
        if isinstance(value, (list, tuple, set, frozenset)):
            return _canonicalize_list(field_name, list(value))
        return _canonicalize_list(field_name, [value])
    if field_name in _NUMERIC_FLOAT_FIELDS:
        return round(float(value), 4)
    if field_name == "min_semester":
        if isinstance(value, str) and value.strip().casefold() == "akhir":
            return "akhir"
        return int(value)
    return _fold_text(str(value))


def quote_is_supported(evidence: Evidence, source_text: str) -> bool:
    """Return True if an evidence quote is supported by the cleaned source text."""
    quote = evidence.quote
    if not quote.strip():
        return False
    if (
        evidence.start is not None
        and evidence.end is not None
        and source_text[evidence.start : evidence.end] == quote
    ):
        return True
    if quote in source_text:
        return True
    return bool(fuzz.partial_ratio(quote, source_text) >= _FUZZY_QUOTE_THRESHOLD)


def field_has_valid_evidence(field_obj: Field[Any], source_text: str) -> bool:
    """Return True if a filled field carries at least one verifiable quote in source_text."""
    if field_obj.status == "tidak_disebutkan":
        return True
    return any(quote_is_supported(ev, source_text) for ev in field_obj.evidence)


def percentile(values: list[float], pct: float) -> float:
    """Linear-interpolated percentile (0..100) matching numpy's default method."""
    if not values:
        return 0.0
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    rank = (pct / 100.0) * (len(ordered) - 1)
    low = math.floor(rank)
    high = math.ceil(rank)
    if low == high:
        return ordered[low]
    weight = rank - low
    return ordered[low] * (1.0 - weight) + ordered[high] * weight


def _safe_prf(tp: int, fp: int, fn: int) -> tuple[float, float, float]:
    if tp == 0 and fp == 0 and fn == 0:
        return 1.0, 1.0, 1.0
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2.0 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    return precision, recall, f1


def evaluate_predictions(
    predictions: list[ExamplePrediction],
    *,
    pipeline_version: str,
    dataset_name: str,
    tiers: list[str],
    seed: int = 42,
    corrections: Mapping[str, int] | None = None,
) -> EvalReport:
    """Compute all docs/09 §4–5 evaluation metrics over a list of ExamplePrediction."""
    counters: dict[str, dict[str, int]] = {
        field_name: {
            "tp": 0,
            "fp": 0,
            "fn": 0,
            "tn": 0,
            "exact": 0,
            "total": 0,
            "unsupported": 0,
            "false_fills": 0,
        }
        for field_name in JOB_REQUIREMENT_FIELDS
    }

    total_filled = 0
    total_unsupported = 0
    total_absent_gold = 0
    total_false_fills = 0
    total_exact = 0
    total_cells = 0

    by_format: dict[str, list[dict[str, Any]]] = defaultdict(list)
    by_lang: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for pred in predictions:
        example = pred.example
        failed_core: list[str] = []
        hallucinated_fields: list[str] = []
        false_fill_fields: list[str] = []

        for field_name in JOB_REQUIREMENT_FIELDS:
            gold_label = example.labels[field_name]
            pred_field: Field[Any] = getattr(pred.requirements, field_name)
            c = counters[field_name]
            c["total"] += 1
            total_cells += 1

            gold_present = gold_label.status != "tidak_disebutkan" and gold_label.value is not None
            pred_present = pred_field.status != "tidak_disebutkan" and pred_field.value is not None

            gold_norm = canonicalize_value(field_name, gold_label.value)
            pred_norm = canonicalize_value(field_name, pred_field.value)

            # Hallucination check (docs/09 §4): filled field without valid source quote
            if pred_field.status != "tidak_disebutkan":
                total_filled += 1
                if not field_has_valid_evidence(pred_field, pred.cleaned_text):
                    c["unsupported"] += 1
                    total_unsupported += 1
                    hallucinated_fields.append(field_name)

            # Exact match check
            if gold_label.status == "tidak_disebutkan":
                total_absent_gold += 1
                is_exact = pred_field.status == "tidak_disebutkan"
                if pred_present:
                    c["false_fills"] += 1
                    total_false_fills += 1
                    false_fill_fields.append(field_name)
            else:
                is_exact = pred_field.status == gold_label.status and pred_norm == gold_norm

            if is_exact:
                c["exact"] += 1
                total_exact += 1

            # TP / FP / FN / TN
            if field_name in _LIST_FIELDS:
                gold_set: frozenset[str] = gold_norm or frozenset()
                pred_set: frozenset[str] = pred_norm or frozenset()
                if not gold_set and not pred_set:
                    c["tn"] += 1
                else:
                    c["tp"] += len(gold_set & pred_set)
                    c["fp"] += len(pred_set - gold_set)
                    c["fn"] += len(gold_set - pred_set)
                if field_name in CORE_EVAL_FIELDS and gold_set != pred_set:
                    failed_core.append(field_name)
            else:
                if gold_present and pred_present:
                    if pred_norm == gold_norm:
                        c["tp"] += 1
                    else:
                        c["fp"] += 1
                        c["fn"] += 1
                        if field_name in CORE_EVAL_FIELDS:
                            failed_core.append(field_name)
                elif gold_present and not pred_present:
                    c["fn"] += 1
                    if field_name in CORE_EVAL_FIELDS:
                        failed_core.append(field_name)
                elif not gold_present and pred_present:
                    c["fp"] += 1
                    if field_name in CORE_EVAL_FIELDS:
                        failed_core.append(field_name)
                else:
                    c["tn"] += 1

        if failed_core or hallucinated_fields or false_fill_fields:
            entry: dict[str, Any] = {
                "id": example.id,
                "org": example.org,
                "format": example.format,
                "lang": example.lang,
                "failed_core_fields": failed_core,
                "hallucinated_fields": hallucinated_fields,
                "false_fill_fields": false_fill_fields,
            }
            by_format[example.format].append(entry)
            by_lang[example.lang].append(entry)

    per_field: dict[str, FieldMetrics] = {}
    for field_name in JOB_REQUIREMENT_FIELDS:
        c = counters[field_name]
        prec, rec, f1 = _safe_prf(c["tp"], c["fp"], c["fn"])
        exact_rate = c["exact"] / c["total"] if c["total"] > 0 else 0.0
        per_field[field_name] = FieldMetrics(
            tp=c["tp"],
            fp=c["fp"],
            fn=c["fn"],
            tn=c["tn"],
            exact_matches=c["exact"],
            total=c["total"],
            precision=round(prec, 4),
            recall=round(rec, 4),
            f1=round(f1, 4),
            exact_match_rate=round(exact_rate, 4),
            unsupported_quotes=c["unsupported"],
            false_fills=c["false_fills"],
        )

    core_f1_macro = round(
        sum(per_field[name].f1 for name in CORE_EVAL_FIELDS) / len(CORE_EVAL_FIELDS),
        4,
    )
    overall_f1_macro = round(
        sum(per_field[name].f1 for name in JOB_REQUIREMENT_FIELDS) / len(JOB_REQUIREMENT_FIELDS),
        4,
    )
    exact_match_rate = round(total_exact / total_cells, 4) if total_cells > 0 else 0.0
    hallucination_rate = (
        round(total_unsupported / total_filled, 4) if total_filled > 0 else 0.0
    )
    false_fill_rate = (
        round(total_false_fills / total_absent_gold, 4) if total_absent_gold > 0 else 0.0
    )

    correction_rate: float | None = None
    if corrections is not None and predictions:
        total_corrected = sum(max(0, int(corrections.get(p.example.id, 0))) for p in predictions)
        correction_rate = round(
            total_corrected / (len(predictions) * len(JOB_REQUIREMENT_FIELDS)),
            4,
        )

    latencies = [p.latency_ms for p in predictions]
    total_cost = round(sum(p.cost_usd for p in predictions), 6)
    mean_cost = round(total_cost / len(predictions), 6) if predictions else 0.0
    error_count = sum(1 for p in predictions if p.llm_error is not None)

    return EvalReport(
        pipeline_version=pipeline_version,
        dataset_name=dataset_name,
        tiers=list(tiers),
        seed=seed,
        generated_at=dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        example_count=len(predictions),
        core_f1_macro=core_f1_macro,
        overall_f1_macro=overall_f1_macro,
        exact_match_rate=exact_match_rate,
        hallucination_rate=hallucination_rate,
        unsupported_quote_count=total_unsupported,
        filled_field_count=total_filled,
        false_fill_rate=false_fill_rate,
        false_fill_count=total_false_fills,
        absent_gold_count=total_absent_gold,
        correction_rate=correction_rate,
        latency_p50_ms=round(percentile(latencies, 50), 2),
        latency_p95_ms=round(percentile(latencies, 95), 2),
        latency_mean_ms=round(sum(latencies) / len(latencies), 2) if latencies else 0.0,
        total_cost_usd=total_cost,
        mean_cost_usd=mean_cost,
        error_count=error_count,
        per_field=per_field,
        failure_groups={
            "by_format": dict(sorted(by_format.items())),
            "by_lang": dict(sorted(by_lang.items())),
        },
    )


def check_regression(
    report: EvalReport,
    *,
    baseline: EvalReport | None = None,
    max_f1_drop: float = 0.02,
    max_hallucination: float = 0.05,
) -> list[str]:
    """Return human-readable failure reasons if metrics breach quality or regression gates."""
    failures: list[str] = []

    if report.hallucination_rate > max_hallucination:
        failures.append(
            f"hallucination_rate {report.hallucination_rate:.4f} melebihi batas "
            f"{max_hallucination:.4f}"
        )

    if baseline is not None:
        if report.core_f1_macro + max_f1_drop < baseline.core_f1_macro:
            failures.append(
                f"core_f1_macro turun dari {baseline.core_f1_macro:.4f} ke "
                f"{report.core_f1_macro:.4f} (batas turun {max_f1_drop:.4f})"
            )
        if report.overall_f1_macro + max_f1_drop < baseline.overall_f1_macro:
            failures.append(
                f"overall_f1_macro turun dari {baseline.overall_f1_macro:.4f} ke "
                f"{report.overall_f1_macro:.4f} (batas turun {max_f1_drop:.4f})"
            )

    return failures


def render_markdown_report(
    report: EvalReport,
    regression_failures: list[str] | None = None,
) -> str:
    """Render a concise Markdown report matching docs/09 §4–5."""
    corr_text = (
        f"{report.correction_rate * 100:.2f}%"
        if report.correction_rate is not None
        else "tidak tersedia (belum ada log koreksi uji)"
    )
    lines: list[str] = [
        f"# Laporan Evaluasi — `{report.pipeline_version}`",
        "",
        f"- **Dataset:** `{report.dataset_name}` ({report.example_count} lowongan)",
        f"- **Tier aktif:** `{', '.join(report.tiers)}`",
        f"- **Seed:** `{report.seed}`",
        f"- **Waktu:** `{report.generated_at}`",
        "",
        "## Ringkasan Metrik",
        "| Metrik | Nilai | Catatan / Target (`docs/09` §4) |",
        "|---|---|---|",
        (
            f"| F1 bidang inti (macro, 5 bidang) | **{report.core_f1_macro:.4f}** "
            "| Target akhir ≥ 0,85 (cascade penuh) |"
        ),
        f"| F1 semua bidang (macro, 17 bidang) | **{report.overall_f1_macro:.4f}** | Dilaporkan |",
        f"| Kecocokan persis (17 bidang) | **{report.exact_match_rate * 100:.2f}%** | Dilaporkan |",
        (
            f"| Halusinasi (kutipan tak valid) | **{report.hallucination_rate * 100:.2f}%** "
            f"({report.unsupported_quote_count}/{report.filled_field_count}) | Target < 5% |"
        ),
        (
            f"| False fill (mengisi `tidak_disebutkan`) | **{report.false_fill_rate * 100:.2f}%** "
            f"({report.false_fill_count}/{report.absent_gold_count}) | Makin kecil makin baik |"
        ),
        f"| Koreksi pengguna | **{corr_text}** | Dilaporkan |",
        (
            f"| Latensi p50 / p95 | **{report.latency_p50_ms:.2f} ms / "
            f"{report.latency_p95_ms:.2f} ms** | Target p50 ≤ 6.000 ms, p95 ≤ 10.000 ms |"
        ),
        (
            f"| Biaya total / rata-rata | **${report.total_cost_usd:.6f} / "
            f"${report.mean_cost_usd:.6f}** | USD per ekstraksi |"
        ),
        (
            f"| Galat LLM (fallback) | **{report.error_count}/{report.example_count}** "
            "| Makin kecil makin baik |"
        ),
        "",
        "## Metrik per Bidang (17 bidang)",
        (
            "| Bidang | Inti | TP | FP | FN | Precision | Recall | F1 | "
            "Exact | Halusinasi | False Fill |"
        ),
        "|---|---|---|---|---|---|---|---|---|---|---|",
    ]

    for field_name in JOB_REQUIREMENT_FIELDS:
        fm = report.per_field[field_name]
        core_mark = "Ya" if field_name in CORE_EVAL_FIELDS else "—"
        lines.append(
            f"| `{field_name}` | {core_mark} | {fm.tp} | {fm.fp} | {fm.fn} | "
            f"{fm.precision:.4f} | {fm.recall:.4f} | **{fm.f1:.4f}** | "
            f"{fm.exact_match_rate * 100:.1f}% | {fm.unsupported_quotes} | {fm.false_fills} |"
        )

    lines.extend(["", "## Kasus Gagal Terkelompok (`docs/09` §5)", ""])
    lines.append("### Menurut Format")
    by_format = report.failure_groups.get("by_format", {})
    if not by_format:
        lines.append("- Tidak ada kasus gagal pada bidang inti.")
    else:
        for fmt, items in by_format.items():
            ids = ", ".join(item["id"] for item in items)
            lines.append(f"- **`{fmt}`** ({len(items)} lowongan): {ids}")

    lines.extend(["", "### Menurut Bahasa"])
    by_lang = report.failure_groups.get("by_lang", {})
    if not by_lang:
        lines.append("- Tidak ada kasus gagal pada bidang inti.")
    else:
        for lang, items in by_lang.items():
            ids = ", ".join(item["id"] for item in items)
            lines.append(f"- **`{lang}`** ({len(items)} lowongan): {ids}")

    if regression_failures is not None:
        lines.extend(["", "## Gerbang Regresi"])
        if not regression_failures:
            lines.append("- **LULUS** — tidak ada regresi melewati ambang.")
        else:
            lines.append("- **GAGAL:**")
            for reason in regression_failures:
                lines.append(f"  - {reason}")

    return "\n".join(lines) + "\n"


def render_comparison_table(
    reports: list[EvalReport],
    *,
    title: str = "Perbandingan Evaluasi & Ablasi (`docs/09` §5)",
) -> str:
    """Render a side-by-side Markdown comparison table across multiple EvalReports."""
    lines: list[str] = [
        f"# {title}",
        "",
        (
            "| Versi / Kandidat | Tiers | n | F1 Inti (5) | F1 Semua (17) | Exact | "
            "Halusinasi | False Fill | Galat LLM | p50 (ms) | p95 (ms) | Biaya/eks (USD) |"
        ),
        "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for r in reports:
        lines.append(
            f"| `{r.pipeline_version}` | `{','.join(r.tiers)}` | {r.example_count} | "
            f"**{r.core_f1_macro:.4f}** | {r.overall_f1_macro:.4f} | "
            f"{r.exact_match_rate * 100:.1f}% | {r.hallucination_rate * 100:.2f}% | "
            f"{r.false_fill_rate * 100:.2f}% | {r.error_count} | "
            f"{r.latency_p50_ms:.1f} | {r.latency_p95_ms:.1f} | ${r.mean_cost_usd:.6f} |"
        )

    lines.extend(["", "## F1 Bidang Inti per Kandidat (`docs/09` §4)"])
    header = "| Bidang Inti | " + " | ".join(f"`{r.pipeline_version}`" for r in reports) + " |"
    sep = "|---|" + "---:|" * len(reports)
    lines.extend([header, sep])
    for field_name in CORE_EVAL_FIELDS:
        cells = " | ".join(f"{r.per_field[field_name].f1:.4f}" for r in reports)
        lines.append(f"| `{field_name}` | {cells} |")

    return "\n".join(lines) + "\n"

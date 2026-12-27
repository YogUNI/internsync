"""INTERNSYNC AI evaluation harness CLI (docs/09 §5, docs/10 Fase 7.2)."""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import time
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from internsync_ai.llm import (
    DEFAULT_PRICES,
    LLMClient,
    LLMResponseError,
    LLMResult,
    LLMUnavailable,
    OpenAICompatibleClient,
    Price,
    cost_usd,
    resolve_price,
)
from internsync_ai.models import JOB_REQUIREMENT_FIELDS, empty_requirements
from internsync_ai.pipeline import (
    PIPELINE_VERSION,
    Tier2Fn,
    merge_requirements,
    normalize_field,
    normalize_requirements,
)
from internsync_ai.pipeline import run as run_pipeline
from internsync_ai.preprocess.clean import clean
from internsync_ai.tier2_ner import load_ner_model
from internsync_ai.tier3_llm.extract import extract_fields
from internsync_ai.tier3_llm.verify import verify_evidence

from loader import (
    DEFAULT_EVAL_DIR,
    DEFAULT_GOLDEN_PATH,
    DEFAULT_SMOKE_PATH,
    GoldenExample,
    GoldenLockError,
    GoldenValidationError,
    load_golden_set,
)
from metrics import (
    EvalReport,
    ExamplePrediction,
    check_regression,
    evaluate_predictions,
    render_comparison_table,
    render_markdown_report,
)

DEFAULT_REPORTS_DIR: Path = DEFAULT_EVAL_DIR / "reports"

_TIER_ALIASES: dict[str, list[str]] = {
    "rules": ["rules"],
    "t1": ["rules"],
    "tier1": ["rules"],
    "ner": ["ner"],
    "t2": ["ner"],
    "tier2": ["ner"],
    "llm": ["llm"],
    "t3": ["llm"],
    "tier3": ["llm"],
    "all": ["rules", "ner", "llm"],
    "cascade": ["rules", "llm"],
}


def parse_tiers(raw: str) -> list[str]:
    """Parse comma-separated tier flags (`rules,ner,llm` or `t1,t2,t3`)."""
    tiers: list[str] = []
    for part in raw.split(","):
        token = part.strip().casefold()
        if not token:
            continue
        mapped = _TIER_ALIASES.get(token)
        if mapped is None:
            raise ValueError(
                f"tier tidak dikenal: {part!r} (gunakan rules|ner|llm atau t1|t2|t3|all)"
            )
        for canonical in mapped:
            if canonical not in tiers:
                tiers.append(canonical)
    if not tiers:
        raise ValueError("minimal satu tier harus dipilih")
    return tiers


def resolve_dataset(set_arg: str) -> tuple[str, Path]:
    """Resolve `--set smoke|golden|<path>` into `(dataset_name, path)`."""
    normalized = set_arg.strip().casefold()
    if normalized == "smoke":
        return "smoke", DEFAULT_SMOKE_PATH
    if normalized in {"golden", "full"}:
        return "golden", DEFAULT_GOLDEN_PATH
    custom_path = Path(set_arg)
    return custom_path.stem, custom_path


def _sum_llm_cost(results: list[LLMResult], prices: Mapping[str, Price]) -> float:
    total = 0.0
    for item in results:
        price = resolve_price(item.model, prices)
        if price is not None:
            total += cost_usd(price, item.input_tokens, item.output_tokens)
    return total


async def run_single_example(
    example: GoldenExample,
    *,
    tiers: list[str],
    client: LLMClient | None = None,
    model: str | None = None,
    ner: Tier2Fn | None = None,
    prices: Mapping[str, Price] = DEFAULT_PRICES,
) -> ExamplePrediction:
    """Execute the selected tier combination on one golden example."""
    if "ner" in tiers and ner is None:
        raise RuntimeError(
            "tier 'ner' diminta tetapi fungsi/model NER belum tersedia (Fase 7.5)"
        )
    if "llm" in tiers and client is None:
        raise RuntimeError(
            "tier 'llm' diminta tetapi klien LLM belum dikonfigurasi (set LLM_API_KEY)"
        )

    cleaned = clean(example.text)
    t0 = time.perf_counter()
    llm_error: str | None = None

    if "rules" in tiers:
        try:
            result = await run_pipeline(
                example.text,
                client=client if "llm" in tiers else None,
                budget_ok="llm" in tiers,
                model=model,
                ner=ner if "ner" in tiers else None,
            )
            requirements = result.requirements
            used_tiers = result.tiers
            llm_results = result.llm_results
        except (LLMResponseError, LLMUnavailable) as exc:
            llm_error = f"{type(exc).__name__}: {exc}"
            fallback = await run_pipeline(
                example.text,
                client=None,
                budget_ok=False,
                ner=ner if "ner" in tiers else None,
            )
            requirements = fallback.requirements
            used_tiers = fallback.tiers
            llm_results = []
    else:
        # Ablation without Tier 1 rules: NER only, LLM only, or NER + LLM
        requirements = empty_requirements()
        used_tiers = []
        llm_results = []
        if "ner" in tiers and ner is not None:
            requirements = merge_requirements(requirements, ner(cleaned))
            used_tiers.append("tier2")
        if "llm" in tiers and client is not None:
            try:
                tier3 = await extract_fields(
                    client,
                    cleaned,
                    list(JOB_REQUIREMENT_FIELDS),
                    model=model,
                )
                normalized = {
                    name: normalize_field(name, value)
                    for name, value in tier3.fields.items()
                }
                requirements = merge_requirements(requirements, normalized)
                llm_results = tier3.results
                used_tiers.append("tier3")
            except (LLMResponseError, LLMUnavailable) as exc:
                llm_error = f"{type(exc).__name__}: {exc}"
        requirements = normalize_requirements(verify_evidence(requirements, cleaned))

    latency_ms = (time.perf_counter() - t0) * 1000.0
    total_cost = _sum_llm_cost(llm_results, prices)

    return ExamplePrediction(
        example=example,
        requirements=requirements,
        cleaned_text=cleaned,
        latency_ms=latency_ms,
        cost_usd=total_cost,
        tiers=used_tiers,
        llm_error=llm_error,
    )


async def run_evaluation(
    examples: list[GoldenExample],
    *,
    tiers: list[str],
    dataset_name: str,
    pipeline_version: str,
    seed: int = 42,
    client: LLMClient | None = None,
    model: str | None = None,
    ner: Tier2Fn | None = None,
    corrections: Mapping[str, int] | None = None,
    prices: Mapping[str, Price] = DEFAULT_PRICES,
    delay_ms: int = 0,
) -> EvalReport:
    """Run the extraction harness across all provided golden examples."""
    predictions: list[ExamplePrediction] = []
    for idx, example in enumerate(examples):
        if idx > 0 and delay_ms > 0:
            await asyncio.sleep(delay_ms / 1000.0)
        pred = await run_single_example(
            example,
            tiers=tiers,
            client=client,
            model=model,
            ner=ner,
            prices=prices,
        )
        predictions.append(pred)

    return evaluate_predictions(
        predictions,
        pipeline_version=pipeline_version,
        dataset_name=dataset_name,
        tiers=tiers,
        seed=seed,
        corrections=corrections,
    )


def write_reports(
    report: EvalReport,
    out_dir: Path,
    regression_failures: list[str] | None = None,
) -> tuple[Path, Path]:
    """Write `<pipeline_version>.json` and `<pipeline_version>.md` with LF endings."""
    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / f"{report.pipeline_version}.json"
    md_path = out_dir / f"{report.pipeline_version}.md"
    json_path.write_text(
        json.dumps(report.model_dump(mode="json"), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    md_path.write_text(
        render_markdown_report(report, regression_failures=regression_failures),
        encoding="utf-8",
        newline="\n",
    )
    return json_path, md_path


def _load_corrections(path: Path | None) -> dict[str, int] | None:
    if path is None:
        return None
    raw: Any = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("berkas koreksi harus objek JSON {<example_id>: <jumlah_koreksi>}")
    return {str(k): int(v) for k, v in raw.items()}


def _build_llm_client_from_env(model: str | None) -> OpenAICompatibleClient:
    api_key = os.environ.get("LLM_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "LLM_API_KEY belum diatur di environment untuk menjalankan tier 'llm'"
        )
    base_url = os.environ.get(
        "LLM_BASE_URL",
        "https://generativelanguage.googleapis.com/v1beta/openai",
    ).strip()
    effective_model = (
        model
        or os.environ.get("LLM_MODEL_EXTRACT", "").strip()
        or "gpt-4o-mini"
    )
    return OpenAICompatibleClient(
        api_key=api_key,
        model=effective_model,
        base_url=base_url,
    )


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Harness evaluasi ekstraksi INTERNSYNC pada golden set (docs/09 §5)."
    )
    parser.add_argument(
        "--set",
        dest="dataset",
        default="smoke",
        help="Dataset evaluasi: smoke | golden | path JSONL (default: smoke).",
    )
    parser.add_argument(
        "--tiers",
        default="rules",
        help="Daftar tier dipisah koma: rules,ner,llm atau t1,t2,t3|all (default: rules).",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=42,
        help="Seed deterministik untuk metadata evaluasi (default: 42).",
    )
    parser.add_argument(
        "--pipeline-version",
        default=None,
        help="Nama versi untuk berkas laporan (default: <PIPELINE_VERSION>-<tiers>-<set>).",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=DEFAULT_REPORTS_DIR,
        help="Direktori keluaran laporan JSON & Markdown (default: eval/reports).",
    )
    parser.add_argument(
        "--baseline",
        type=Path,
        default=None,
        help="Berkas laporan JSON baseline untuk gerbang regresi CI.",
    )
    parser.add_argument(
        "--max-f1-drop",
        type=float,
        default=0.02,
        help="Batas penurunan F1 macro terhadap baseline (default: 0.02).",
    )
    parser.add_argument(
        "--max-hallucination",
        type=float,
        default=0.05,
        help="Batas maksimal tingkat halusinasi kutipan (default: 0.05 sesuai docs/09 §4).",
    )
    parser.add_argument(
        "--corrections",
        type=Path,
        default=None,
        help="Opsional: berkas JSON {<id>: <jumlah_koreksi>} untuk menghitung tingkat koreksi.",
    )
    parser.add_argument(
        "--model",
        default=None,
        help="Override nama model LLM saat tier 'llm' aktif.",
    )
    parser.add_argument(
        "--ner-model",
        type=Path,
        default=None,
        help="Direktori model Tier 2 NER ONNX (atau fallback env NER_MODEL_PATH).",
    )
    parser.add_argument(
        "--delay-ms",
        type=int,
        default=0,
        help="Jeda antar lowongan (ms) agar tidak melewati batas laju penyedia LLM.",
    )
    parser.add_argument(
        "--compare",
        nargs="+",
        type=Path,
        default=None,
        help="Susun tabel perbandingan Markdown dari daftar berkas laporan JSON.",
    )
    parser.add_argument(
        "--compare-out",
        type=Path,
        default=None,
        help="Berkas keluaran Markdown untuk mode --compare.",
    )
    parser.add_argument(
        "--no-verify-lock",
        action="store_true",
        help="Lewati verifikasi GOLDEN.sha256 (hanya untuk berkas uji khusus).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    if args.compare:
        try:
            reports = [
                EvalReport.model_validate_json(path.read_text(encoding="utf-8"))
                for path in args.compare
            ]
        except (ValueError, OSError) as exc:
            print(f"ERROR: {exc}", file=sys.stderr)
            return 1
        table_md = render_comparison_table(reports)
        if args.compare_out is not None:
            args.compare_out.parent.mkdir(parents=True, exist_ok=True)
            args.compare_out.write_text(table_md, encoding="utf-8", newline="\n")
            print(f"Tabel perbandingan ditulis ke: {args.compare_out}")
        else:
            print(table_md)
        return 0

    try:
        tiers = parse_tiers(args.tiers)
        dataset_name, dataset_path = resolve_dataset(args.dataset)
        examples = load_golden_set(dataset_path, verify_hash=not args.no_verify_lock)
        corrections = _load_corrections(args.corrections)
        baseline_report: EvalReport | None = None
        if args.baseline is not None:
            baseline_report = EvalReport.model_validate_json(
                args.baseline.read_text(encoding="utf-8")
            )
    except (ValueError, GoldenLockError, GoldenValidationError, OSError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    pipeline_version = (
        args.pipeline_version
        or f"{PIPELINE_VERSION}-{'+'.join(tiers)}-{dataset_name}"
    )

    async def _execute() -> EvalReport:
        client: OpenAICompatibleClient | None = None
        ner_fn: Tier2Fn | None = None
        try:
            if "ner" in tiers:
                ner_path = args.ner_model or os.environ.get("NER_MODEL_PATH")
                ner_fn = load_ner_model(ner_path)
            if "llm" in tiers:
                client = _build_llm_client_from_env(args.model)
            return await run_evaluation(
                examples,
                tiers=tiers,
                dataset_name=dataset_name,
                pipeline_version=pipeline_version,
                seed=args.seed,
                client=client,
                model=args.model,
                ner=ner_fn,
                corrections=corrections,
                delay_ms=args.delay_ms,
            )
        finally:
            if client is not None:
                await client.aclose()

    try:
        report = asyncio.run(_execute())
    except RuntimeError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    regression_failures = check_regression(
        report,
        baseline=baseline_report,
        max_f1_drop=args.max_f1_drop,
        max_hallucination=args.max_hallucination,
    )
    json_path, md_path = write_reports(
        report,
        args.out_dir,
        regression_failures=regression_failures if baseline_report is not None else None,
    )

    print(
        f"EVAL {report.pipeline_version} ({report.dataset_name}, n={report.example_count}, "
        f"tiers={','.join(report.tiers)}): "
        f"core_f1={report.core_f1_macro:.4f} overall_f1={report.overall_f1_macro:.4f} "
        f"exact={report.exact_match_rate:.4f} halluc={report.hallucination_rate:.4f} "
        f"p50={report.latency_p50_ms:.2f}ms p95={report.latency_p95_ms:.2f}ms "
        f"cost=${report.total_cost_usd:.6f}"
    )
    print(f"Laporan ditulis ke: {json_path} & {md_path}")

    if regression_failures:
        for reason in regression_failures:
            print(f"REGRESI: {reason}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

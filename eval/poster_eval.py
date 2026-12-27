"""Multimodal poster extraction benchmark harness (docs/03 §3.6, docs/09)."""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import os
import sys
import time
from collections.abc import Sequence
from pathlib import Path
from typing import Any, Literal

from internsync_ai.llm import LLMClient, OpenAICompatibleClient
from internsync_ai.llm.errors import LLMError
from internsync_ai.llm.pricing import cost_usd as calc_cost_usd
from internsync_ai.llm.pricing import resolve_price
from internsync_ai.models import JobRequirements
from internsync_ai.tier3_llm.extract_image import extract_from_image
from pydantic import BaseModel, ConfigDict

from loader import GoldenExample, GoldenLang, LabelValue
from metrics import EvalReport, ExamplePrediction, evaluate_predictions, render_markdown_report

PosterMime = Literal["image/png", "image/jpeg", "image/webp"]


class PosterExample(BaseModel):
    """One labeled internship poster image entry in a poster benchmark manifest."""

    model_config = ConfigDict(extra="forbid")

    id: str
    source_ref: str
    org: str
    lang: GoldenLang
    image_path: str
    mime_type: PosterMime = "image/png"
    labels: dict[str, LabelValue]


def load_poster_manifest(manifest_path: Path) -> list[PosterExample]:
    items: list[PosterExample] = []
    for raw_line in manifest_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line:
            continue
        items.append(PosterExample.model_validate(json.loads(line)))
    return items


async def evaluate_posters(
    examples: Sequence[PosterExample],
    *,
    base_dir: Path,
    client: LLMClient,
    model: str | None = None,
    pipeline_version: str = "poster-vision",
    dataset_name: str = "posters",
    delay_ms: int = 0,
) -> EvalReport:
    """Run multimodal `extract_from_image()` across labeled posters and compute F1/latency/cost."""
    predictions: list[ExamplePrediction] = []

    for idx, ex in enumerate(examples):
        if delay_ms > 0 and idx > 0:
            await asyncio.sleep(delay_ms / 1000.0)
        img_file = (base_dir / ex.image_path).resolve()
        image_b64 = base64.b64encode(img_file.read_bytes()).decode("ascii")

        started = time.perf_counter()
        llm_error: str | None = None
        cost_usd = 0.0
        try:
            outcome = await extract_from_image(client, image_b64, ex.mime_type, model=model)
            reqs = outcome.requirements
            for res in outcome.results:
                price = resolve_price(res.model)
                if price is not None:
                    cost_usd += calc_cost_usd(price, res.input_tokens, res.output_tokens)
        except LLMError as exc:
            reqs = JobRequirements()
            llm_error = str(exc)

        latency_ms = (time.perf_counter() - started) * 1000.0
        # Synthetic GoldenExample shell for shared metrics (no source_text quote check)
        gold_shell = GoldenExample(
            id=ex.id,
            source_ref=ex.source_ref,
            org=ex.org,
            lang=ex.lang,
            format="poster",
            text=f"[poster-multimodal-eval:{ex.image_path}]",
            labels=ex.labels,
        )
        predictions.append(
            ExamplePrediction(
                example=gold_shell,
                requirements=reqs,
                cleaned_text="",
                latency_ms=latency_ms,
                cost_usd=cost_usd,
                tiers=["vision"],
                llm_error=llm_error,
            )
        )

    return evaluate_predictions(
        predictions,
        pipeline_version=pipeline_version,
        dataset_name=dataset_name,
        tiers=["vision"],
        seed=42,
    )


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Benchmark ekstraksi poster multimodal (docs/03 §3.6)."
    )
    parser.add_argument(
        "--manifest", type=Path, required=True, help="Berkas JSONL manifest poster."
    )
    parser.add_argument("--model", type=str, default=os.environ.get("LLM_MODEL_EXTRACT", ""))
    parser.add_argument("--pipeline-version", type=str, default="poster-vision")
    parser.add_argument("--delay-ms", type=int, default=300)
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parent / "reports")
    args = parser.parse_args(argv)

    api_key = os.environ.get("LLM_API_KEY", "").strip()
    base_url = os.environ.get("LLM_BASE_URL", "").strip()
    if not (api_key and base_url and args.model):
        print(
            "ERROR: LLM_API_KEY, LLM_BASE_URL, dan --model/LLM_MODEL_EXTRACT wajib diisi.",
            file=sys.stderr,
        )
        return 2

    examples = load_poster_manifest(args.manifest)
    client = OpenAICompatibleClient(api_key=api_key, model=args.model, base_url=base_url)

    async def _run() -> EvalReport:
        try:
            return await evaluate_posters(
                examples,
                base_dir=args.manifest.parent,
                client=client,
                model=args.model,
                pipeline_version=args.pipeline_version,
                delay_ms=args.delay_ms,
            )
        finally:
            await client.aclose()

    report = asyncio.run(_run())
    args.out_dir.mkdir(parents=True, exist_ok=True)
    json_path = args.out_dir / f"{args.pipeline_version}.json"
    md_path = args.out_dir / f"{args.pipeline_version}.md"
    payload: dict[str, Any] = report.model_dump(mode="json")
    json_path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    md_path.write_text(render_markdown_report(report), encoding="utf-8", newline="\n")
    print(
        f"POSTER EVAL {args.pipeline_version} (n={report.example_count}): "
        f"core_f1={report.core_f1_macro:.4f} overall_f1={report.overall_f1_macro:.4f} "
        f"false_fill={report.false_fill_rate:.4f} p50={report.latency_p50_ms:.1f}ms "
        f"cost=${report.total_cost_usd:.6f}"
    )
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())

"""Scientific retrieval evaluator for INTERNSYNC Assistant Local BM25 RAG (MAT-23)."""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import time
from collections.abc import Sequence
from pathlib import Path

from internsync_ai.assistant import load_kb_chunks, retrieve_kb
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from loader import (
    DEFAULT_GOLDEN_DIR,
    GoldenLockError,
    GoldenValidationError,
    verify_lockfile,
    write_lockfile,
)

DEFAULT_RAG_QUERIES_PATH: Path = DEFAULT_GOLDEN_DIR / "rag_queries.jsonl"
DEFAULT_RAG_LOCK_PATH: Path = DEFAULT_GOLDEN_DIR / "RAG_QUERIES.sha256"

MIN_KB_CHUNKS = 60
TARGET_RECALL_AT_3 = 0.90
TARGET_MRR_AT_3 = 0.85


class RagEvalError(GoldenValidationError):
    """Raised when RAG queries or quality gates fail."""


class RagQueryCase(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1)
    query: str = Field(min_length=3)
    expected_chunk_ids: list[str] = Field(min_length=1)
    expected_doc_ids: list[str] = Field(default_factory=list)


class RagCaseOutcome(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    query: str
    expected_chunk_ids: list[str]
    retrieved_chunk_ids: list[str]
    hit_rank: int | None
    doc_hit_at_3: bool
    latency_ms: float


class RagEvalReport(BaseModel):
    model_config = ConfigDict(extra="forbid")

    generated_at: str
    dataset: str
    kb_chunk_count: int
    total_queries: int
    recall_at_1: float
    recall_at_3: float
    doc_recall_at_3: float
    mrr_at_3: float
    latency_p50_ms: float
    latency_p95_ms: float
    misses: list[RagCaseOutcome]


def load_rag_queries(
    path: Path = DEFAULT_RAG_QUERIES_PATH,
    *,
    lockfile: Path | None = DEFAULT_RAG_LOCK_PATH,
    verify_hash: bool = True,
) -> list[RagQueryCase]:
    if not path.is_file():
        raise FileNotFoundError(f"Berkas query RAG tidak ditemukan: {path}")
    if verify_hash and lockfile is not None:
        verify_lockfile(lockfile)

    cases: list[RagQueryCase] = []
    seen_ids: set[str] = set()
    for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not raw.strip():
            continue
        try:
            case = RagQueryCase.model_validate(json.loads(raw))
        except (json.JSONDecodeError, ValidationError) as exc:
            raise RagEvalError(f"{path.name}:{lineno}: {exc}") from exc
        if case.id in seen_ids:
            raise RagEvalError(f"ID query ganda: {case.id}")
        seen_ids.add(case.id)
        cases.append(case)
    if not cases:
        raise RagEvalError("Daftar query RAG kosong.")
    return cases


def _percentile(values: Sequence[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(round((pct / 100.0) * (len(ordered) - 1)))))
    return round(ordered[idx], 3)


def evaluate_rag(
    cases: Sequence[RagQueryCase],
    *,
    dataset_name: str = "rag_queries.jsonl",
    top_k: int = 3,
) -> RagEvalReport:
    chunks = load_kb_chunks()
    valid_chunk_ids = {c.chunk_id for c in chunks}
    for case in cases:
        missing = [cid for cid in case.expected_chunk_ids if cid not in valid_chunk_ids]
        if missing:
            raise RagEvalError(
                f"Query {case.id} merujuk chunk_id yang tidak ada di KB: {missing}"
            )

    hit_at_1 = 0
    hit_at_3 = 0
    doc_hit_at_3 = 0
    rr_sum = 0.0
    latencies: list[float] = []
    misses: list[RagCaseOutcome] = []

    for case in cases:
        t0 = time.perf_counter()
        hits = retrieve_kb(case.query, top_k=top_k, min_score=0.1)
        lat_ms = (time.perf_counter() - t0) * 1000.0
        latencies.append(lat_ms)

        retrieved_ids = [h.chunk.chunk_id for h in hits]
        retrieved_docs = {h.chunk.doc_id for h in hits}
        expected_set = set(case.expected_chunk_ids)
        expected_docs = set(case.expected_doc_ids)

        rank: int | None = None
        for idx, cid in enumerate(retrieved_ids, start=1):
            if cid in expected_set:
                rank = idx
                break

        doc_ok = bool(expected_docs & retrieved_docs) if expected_docs else (rank is not None)
        if doc_ok:
            doc_hit_at_3 += 1
        if rank == 1:
            hit_at_1 += 1
        if rank is not None and rank <= top_k:
            hit_at_3 += 1
            rr_sum += 1.0 / rank
        else:
            misses.append(
                RagCaseOutcome(
                    id=case.id,
                    query=case.query,
                    expected_chunk_ids=case.expected_chunk_ids,
                    retrieved_chunk_ids=retrieved_ids,
                    hit_rank=rank,
                    doc_hit_at_3=doc_ok,
                    latency_ms=round(lat_ms, 3),
                )
            )

    total = len(cases)
    return RagEvalReport(
        generated_at=dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        dataset=dataset_name,
        kb_chunk_count=len(chunks),
        total_queries=total,
        recall_at_1=round(hit_at_1 / total, 4),
        recall_at_3=round(hit_at_3 / total, 4),
        doc_recall_at_3=round(doc_hit_at_3 / total, 4),
        mrr_at_3=round(rr_sum / total, 4),
        latency_p50_ms=_percentile(latencies, 50),
        latency_p95_ms=_percentile(latencies, 95),
        misses=misses,
    )


def render_markdown(report: RagEvalReport) -> str:
    lines = [
        "# Laporan Evaluasi RAG Lokal BM25 — Asisten INTERNSYNC v2",
        "",
        f"- **Tanggal (UTC):** {report.generated_at}",
        f"- **Dataset query:** `{report.dataset}` (`n={report.total_queries}`)",
        f"- **Ukuran Knowledge Base:** `{report.kb_chunk_count}` chunks (target ≥ {MIN_KB_CHUNKS})",
        "",
        "## Ringkasan Metrik Retrieval",
        "",
        "| Metrik | Nilai | Target |",
        "|---|---:|---|",
        f"| **Recall@1** | {report.recall_at_1:.4f} | Top-1 exact section |",
        f"| **Recall@3** | **{report.recall_at_3:.4f}** | **≥ {TARGET_RECALL_AT_3:.2f}** |",
        f"| **Doc Recall@3** | {report.doc_recall_at_3:.4f} | Dokumen tepat di Top-3 |",
        f"| **MRR@3** | **{report.mrr_at_3:.4f}** | **≥ {TARGET_MRR_AT_3:.2f}** |",
        f"| **Latency P50 / P95 CPU** | {report.latency_p50_ms:.2f} / "
        f"{report.latency_p95_ms:.2f} ms | Pencarian lokal tanpa jaringan |",
        "",
    ]
    if report.misses:
        lines.extend(["## Query yang Belum Masuk Top-3", ""])
        for m in report.misses:
            lines.append(
                f"- `{m.id}` (`{m.query}`): expected `{m.expected_chunk_ids}`, "
                f"got `{m.retrieved_chunk_ids}`"
            )
    else:
        lines.append("Semua query uji masuk dalam Top-3 chunk target.")
    lines.append("")
    return "\n".join(lines)


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Evaluate INTERNSYNC local BM25 RAG KB")
    parser.add_argument("--queries", type=Path, default=DEFAULT_RAG_QUERIES_PATH)
    parser.add_argument("--lock", type=Path, default=DEFAULT_RAG_LOCK_PATH)
    parser.add_argument("--check", action="store_true", help="Verify lockfile and quality gates")
    parser.add_argument("--write-lock", action="store_true", help="Write SHA-256 lockfile")
    parser.add_argument("--out", type=Path, default=None, help="Output prefix without extension")
    args = parser.parse_args(argv)

    if args.write_lock:
        cases = load_rag_queries(args.queries, lockfile=None, verify_hash=False)
        write_lockfile([args.queries], args.lock)
        print(f"rag-lock: OK ({len(cases)} queries -> {args.lock.name})")
        return 0

    try:
        cases = load_rag_queries(args.queries, lockfile=args.lock, verify_hash=True)
        report = evaluate_rag(cases, dataset_name=args.queries.name)
    except (GoldenLockError, RagEvalError, FileNotFoundError) as exc:
        print(f"rag-eval: GAGAL: {exc}", file=sys.stderr)
        return 1

    if args.out is not None:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.with_suffix(".json").write_text(
            report.model_dump_json(indent=2) + "\n", encoding="utf-8"
        )
        args.out.with_suffix(".md").write_text(render_markdown(report), encoding="utf-8")

    print(
        f"rag-eval (chunks={report.kb_chunk_count}, n={report.total_queries}): "
        f"R@1={report.recall_at_1:.4f} R@3={report.recall_at_3:.4f} "
        f"MRR@3={report.mrr_at_3:.4f} p95={report.latency_p95_ms:.2f}ms"
    )

    if args.check:
        if report.kb_chunk_count < MIN_KB_CHUNKS:
            print(
                f"rag-check: GAGAL: KB hanya punya {report.kb_chunk_count} chunk "
                f"(< {MIN_KB_CHUNKS})",
                file=sys.stderr,
            )
            return 1
        if report.recall_at_3 < TARGET_RECALL_AT_3 or report.mrr_at_3 < TARGET_MRR_AT_3:
            print(
                f"rag-check: GAGAL: R@3={report.recall_at_3:.4f} (< {TARGET_RECALL_AT_3}) "
                f"atau MRR@3={report.mrr_at_3:.4f} (< {TARGET_MRR_AT_3})",
                file=sys.stderr,
            )
            return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

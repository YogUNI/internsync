"""Prepare BIO token-classification splits from labeled internship postings (Fase 7.5).

Key guarantees (docs/03 §3.3, docs/09 §3):
1. Strict per-organization group split (train / val / test) so no org leaks across splits.
2. Mandatory disjoint verification against `eval/golden/golden.jsonl` (zero golden orgs in train).
3. Exact 14-entity BIO tag schema shared with `packages/ai/src/internsync_ai/tier2_ner/labels.py`.
"""

from __future__ import annotations

import argparse
import json
import random
import re
import sys
from collections import defaultdict
from collections.abc import Sequence
from pathlib import Path
from typing import Any

# Allow running directly as `python ml/prepare_data.py` from repo root.
_REPO_ROOT = Path(__file__).resolve().parents[1]
_AI_SRC = _REPO_ROOT / "packages" / "ai" / "src"
if str(_AI_SRC) not in sys.path:
    sys.path.insert(0, str(_AI_SRC))

from internsync_ai.tier2_ner.labels import BIO_LABELS, ENTITY_LABELS, FIELD_TO_ENTITY  # noqa: E402

_WORD_RE = re.compile(r"\S+")


def tokenize_with_offsets(text: str) -> tuple[list[str], list[tuple[int, int]]]:
    """Whitespace tokenizer preserving exact character offsets."""
    tokens: list[str] = []
    offsets: list[tuple[int, int]] = []
    for match in _WORD_RE.finditer(text):
        tokens.append(match.group(0))
        offsets.append((match.start(), match.end()))
    return tokens, offsets


def _normalize_org(org: str) -> str:
    return re.sub(r"\s+", " ", org.strip().casefold())


def _extract_char_spans(record: dict[str, Any]) -> list[tuple[int, int, str]]:
    """Read explicit `spans` or derive exact substring spans from `labels`."""
    text = str(record.get("text") or "")
    raw_spans = record.get("spans")
    spans: list[tuple[int, int, str]] = []

    if isinstance(raw_spans, list):
        for item in raw_spans:
            if not isinstance(item, dict):
                continue
            label = str(item.get("label") or "").upper()
            start = int(item.get("start", -1))
            end = int(item.get("end", -1))
            if label in ENTITY_LABELS and 0 <= start < end <= len(text):
                spans.append((start, end, label))
        return spans

    # Fallback: derive spans from golden/silver `labels` dict by exact case-insensitive substring.
    labels = record.get("labels")
    if not isinstance(labels, dict):
        return spans

    lower_text = text.casefold()
    occupied: list[tuple[int, int]] = []

    def _overlaps(s: int, e: int) -> bool:
        return any(not (e <= os or s >= oe) for os, oe in occupied)

    for field_name, entry in labels.items():
        entity = FIELD_TO_ENTITY.get(field_name)
        if entity is None or not isinstance(entry, dict):
            continue
        if entry.get("status") != "ditemukan":
            continue

        # Prefer explicit evidence quotes if present; otherwise use value strings.
        candidates: list[str] = []
        ev_list = entry.get("evidence")
        if isinstance(ev_list, list):
            for ev in ev_list:
                if isinstance(ev, dict) and ev.get("quote"):
                    candidates.append(str(ev["quote"]).strip())
        if not candidates:
            val = entry.get("value")
            if isinstance(val, list):
                candidates.extend(str(v).strip() for v in val if str(v).strip())
            elif val is not None:
                candidates.append(str(val).strip())

        for cand in sorted(candidates, key=len, reverse=True):
            if len(cand) < 2:
                continue
            idx = lower_text.find(cand.casefold())
            if idx >= 0:
                end = idx + len(cand)
                if not _overlaps(idx, end):
                    spans.append((idx, end, entity))
                    occupied.append((idx, end))
    return spans


def align_bio_tags(
    text: str, spans: Sequence[tuple[int, int, str]]
) -> tuple[list[str], list[str], list[tuple[int, int]]]:
    """Align character spans onto whitespace tokens using BIO tagging."""
    tokens, offsets = tokenize_with_offsets(text)
    tags = ["O"] * len(tokens)

    # Sort longer spans first so nested matches do not clobber larger entities.
    sorted_spans = sorted(spans, key=lambda item: (item[0], -(item[1] - item[0])))

    for span_start, span_end, entity in sorted_spans:
        if entity not in ENTITY_LABELS:
            continue
        first_token = True
        for idx, (tok_start, tok_end) in enumerate(offsets):
            if tok_end <= span_start or tok_start >= span_end:
                continue
            if tags[idx] != "O":
                continue
            tags[idx] = f"B-{entity}" if first_token else f"I-{entity}"
            first_token = False

    return tokens, tags, offsets


def convert_record_to_bio(record: dict[str, Any]) -> dict[str, Any]:
    """Convert one posting record into `{tokens, labels, offsets, meta}`."""
    text = str(record.get("text") or "")
    spans = _extract_char_spans(record)
    tokens, tags, offsets = align_bio_tags(text, spans)
    return {
        "tokens": tokens,
        "labels": tags,
        "offsets": offsets,
        "meta": {
            "id": str(record.get("id") or ""),
            "org": str(record.get("org") or ""),
            "lang": str(record.get("lang") or "id"),
            "format": str(record.get("format") or "daftar"),
        },
    }


def check_golden_org_disjoint(
    records: Sequence[dict[str, Any]], golden_path: Path | None
) -> list[str]:
    """Return sorted overlapping organizations between training records and Golden Set."""
    if golden_path is None or not golden_path.is_file():
        return []
    golden_orgs: set[str] = set()
    for line in golden_path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        item = json.loads(line)
        org = _normalize_org(str(item.get("org") or ""))
        if org:
            golden_orgs.add(org)

    train_orgs = {
        _normalize_org(str(rec.get("org") or ""))
        for rec in records
        if _normalize_org(str(rec.get("org") or ""))
    }
    return sorted(train_orgs & golden_orgs)


def split_by_organization(
    bio_records: Sequence[dict[str, Any]],
    *,
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    seed: int = 42,
) -> dict[str, list[dict[str, Any]]]:
    """Group-split records by normalized organization so zero orgs span multiple splits."""
    by_org: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for idx, rec in enumerate(bio_records):
        org_key = _normalize_org(str(rec.get("meta", {}).get("org") or "")) or f"__anon_{idx}"
        by_org[org_key].append(rec)

    orgs = sorted(by_org.keys())
    rng = random.Random(seed)
    rng.shuffle(orgs)

    total_orgs = len(orgs)
    n_val = max(1, round(total_orgs * val_ratio)) if total_orgs >= 3 else 0
    n_test = max(1, round(total_orgs * test_ratio)) if total_orgs >= 4 else 0
    if n_val + n_test >= total_orgs:
        n_test = max(0, total_orgs - n_val - 1)

    val_orgs = set(orgs[:n_val])
    test_orgs = set(orgs[n_val : n_val + n_test])

    splits: dict[str, list[dict[str, Any]]] = {"train": [], "val": [], "test": []}
    for org in orgs:
        if org in val_orgs:
            splits["val"].extend(by_org[org])
        elif org in test_orgs:
            splits["test"].extend(by_org[org])
        else:
            splits["train"].extend(by_org[org])
    return splits


def prepare_dataset(
    *,
    input_path: Path,
    out_dir: Path,
    golden_path: Path | None = None,
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    seed: int = 42,
) -> dict[str, int]:
    """Load raw JSONL, enforce golden-org disjointness, convert to BIO, and write splits."""
    raw_records: list[dict[str, Any]] = []
    for line in input_path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            raw_records.append(json.loads(line))
    if not raw_records:
        raise ValueError(f"berkas input kosong: {input_path}")

    overlaps = check_golden_org_disjoint(raw_records, golden_path)
    if overlaps:
        raise ValueError(
            f"Kebocoran data! Organisasi berikut ada di Golden Set: {', '.join(overlaps)}"
        )

    bio_records = [convert_record_to_bio(rec) for rec in raw_records]
    splits = split_by_organization(
        bio_records, val_ratio=val_ratio, test_ratio=test_ratio, seed=seed
    )

    out_dir.mkdir(parents=True, exist_ok=True)
    counts: dict[str, int] = {}
    for name, items in splits.items():
        path = out_dir / f"{name}.jsonl"
        lines = [json.dumps(item, ensure_ascii=False) for item in items]
        path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8", newline="\n")
        counts[name] = len(items)

    (out_dir / "labels.json").write_text(
        json.dumps(list(BIO_LABELS), indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    return counts


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Siapkan dataset BIO token classification terpisah per organisasi (Fase 7.5)."
    )
    parser.add_argument("--input", type=Path, required=True, help="JSONL data latih mentah.")
    parser.add_argument(
        "--golden",
        type=Path,
        default=_REPO_ROOT / "eval" / "golden" / "golden.jsonl",
        help="Golden set untuk pengecekan anti-kebocoran organisasi.",
    )
    parser.add_argument("--out-dir", type=Path, required=True, help="Direktori keluaran BIO.")
    parser.add_argument("--val-ratio", type=float, default=0.15)
    parser.add_argument("--test-ratio", type=float, default=0.15)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args(argv)

    counts = prepare_dataset(
        input_path=args.input,
        out_dir=args.out_dir,
        golden_path=args.golden,
        val_ratio=args.val_ratio,
        test_ratio=args.test_ratio,
        seed=args.seed,
    )
    print(f"OK BIO splits -> {args.out_dir}: {counts}")
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())

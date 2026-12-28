"""Anti-overfitting grouped-split data preparation & train-only augmentation (MAT-17).

Strict invariants:
1. Verifies zero template_group_id overlap across train/val/test and zero author_id
   overlap on held-out test before writing any output.
2. Applies colloquial slang/typo augmentation ONLY to the `train` split (never `val`/`test`).
3. Supports optional external Indonesian slang lexicon CSV (e.g. IndoCollex / Colloquial
   Indonesian Lexicon) for Hybrid Dataset Enrichment strictly on `train`.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import random
from collections import Counter
from pathlib import Path
from typing import Any

# Reverse colloquial substitutions (canonical -> student slang variants) for train-only enrichment.
_TRAIN_SLANG_VARIANTS: dict[str, tuple[str, ...]] = {
    "aku": ("gw", "gue", "aq"),
    "kamu": ("lu", "lo"),
    "semester": ("smt", "smstr", "sem"),
    "lowongan": ("loker", "lowker"),
    "tenggat": ("deadline", "dl"),
    "portofolio": ("porto", "portfolio"),
    "tolong": ("tlg", "tolongin", "bantuin"),
    "pindahkan": ("pindahin", "geserin"),
    "sudah": ("udh", "udah", "dah"),
    "belum": ("blm", "blom"),
    "yang": ("yg",),
    "tidak": ("gak", "ga", "nggak"),
    "wawancara": ("interview", "intv"),
    "latihan": ("latian",),
    "selesai": ("kelar", "beres"),
    "batal": ("batalin", "urungin"),
    "tambah": ("tambahin", "nambahin"),
    "perbarui": ("update", "updet"),
    "pengalaman": ("exp", "penglmn"),
    "proyek": ("project", "projek"),
    "bagaimana": ("gmn", "gimana"),
    "prodi": ("jurusan", "jrsn"),
}


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return h.hexdigest()


def _fold(text: str) -> str:
    return " ".join(text.strip().lower().split())


def load_extra_slang_lexicon(csv_path: Path | None) -> dict[str, list[str]]:
    """Load optional external colloquial lexicon CSV (columns: slang, formal)."""
    if csv_path is None or not csv_path.is_file():
        return {}
    reverse_map: dict[str, list[str]] = {}
    with csv_path.open("r", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            slang = (row.get("slang") or "").strip().lower()
            formal = (row.get("formal") or "").strip().lower()
            if slang and formal and slang != formal and " " not in formal:
                reverse_map.setdefault(formal, []).append(slang)
    return reverse_map


def validate_no_leakage(records: list[dict[str, Any]]) -> None:
    """Enforce zero template-group overlap across splits and zero test author leakage."""
    groups: dict[str, set[str]] = {"train": set(), "val": set(), "test": set()}
    authors: dict[str, set[str]] = {"train": set(), "val": set(), "test": set()}
    texts: dict[str, set[str]] = {"train": set(), "val": set(), "test": set()}

    for rec in records:
        sp = str(rec["split"])
        groups[sp].add(str(rec["template_group_id"]))
        authors[sp].add(str(rec["author_id"]))
        texts[sp].add(_fold(str(rec["text"])))

    for a, b in (("train", "val"), ("train", "test"), ("val", "test")):
        if groups[a] & groups[b]:
            raise ValueError(f"Kebocoran template_group_id antara {a} dan {b}")
        if texts[a] & texts[b]:
            raise ValueError(f"Kebocoran teks identik antara {a} dan {b}")

    if authors["test"] & (authors["train"] | authors["val"]):
        raise ValueError("Kebocoran author_id pada held-out test")


def _perturb_slang_or_typo(
    text: str,
    rng: random.Random,
    reverse_slang: dict[str, tuple[str, ...]],
) -> str:
    """Apply <= 10% colloquial substitution or light character stretch/typo."""
    tokens = text.split()
    if len(tokens) < 3:
        return text

    out = list(tokens)
    changed = False
    for idx, tok in enumerate(out):
        low = tok.lower().strip(".,?!")
        if low in reverse_slang and rng.random() < 0.45:
            out[idx] = rng.choice(reverse_slang[low])
            changed = True

    if not changed:
        # Lightly stretch one alphabetic word >= 5 chars or add polite particle
        candidates = [
            i for i, t in enumerate(out) if t.isalpha() and len(t) >= 5 and not t.startswith("http")
        ]
        if candidates and rng.random() < 0.6:
            pos = rng.choice(candidates)
            word = out[pos]
            # Swap 2 adjacent interior letters (distance 1 typo, <= 10% of utterance)
            mid = rng.randint(1, len(word) - 3)
            out[pos] = word[:mid] + word[mid + 1] + word[mid] + word[mid + 2 :]
        else:
            out.append(rng.choice(["dong", "ya", "nih", "bro"]))
    return " ".join(out)


def augment_train_only(
    train_records: list[dict[str, Any]],
    *,
    forbidden_texts: set[str],
    multiplier: int = 1,
    seed: int = 42,
    extra_slang: dict[str, list[str]] | None = None,
) -> list[dict[str, Any]]:
    """Augment ONLY the train split while strictly preserving group IDs and avoiding val/test."""
    if multiplier <= 0:
        return list(train_records)

    rng = random.Random(seed)
    merged_slang: dict[str, tuple[str, ...]] = {k: v for k, v in _TRAIN_SLANG_VARIANTS.items()}
    if extra_slang:
        for formal, slangs in extra_slang.items():
            base = set(merged_slang.get(formal, ()))
            base.update(slangs[:4])
            merged_slang[formal] = tuple(sorted(base))

    seen = {_fold(str(r["text"])) for r in train_records} | set(forbidden_texts)
    augmented: list[dict[str, Any]] = list(train_records)

    for rec in train_records:
        # Never corrupt pasted URLs / long job descriptions
        raw_text = str(rec["text"])
        if "http" in raw_text.lower() or len(raw_text) > 120:
            continue
        for copy_idx in range(multiplier):
            cand = _perturb_slang_or_typo(raw_text, rng, merged_slang)
            folded = _fold(cand)
            if folded in seen:
                continue
            seen.add(folded)
            augmented.append(
                {
                    **rec,
                    "id": f"{rec['id']}-aug{copy_idx + 1}",
                    "text": cand,
                    "augmented": True,
                }
            )
    return augmented


def prepare_assistant_splits(
    *,
    corpus_path: Path,
    out_dir: Path,
    augment_multiplier: int = 1,
    seed: int = 42,
    extra_slang_csv: Path | None = None,
) -> dict[str, Any]:
    """Validate grouped splits, augment train only, and write split JSONL + manifest."""
    records = [
        json.loads(line)
        for line in corpus_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    validate_no_leakage(records)

    train_raw = [r for r in records if r["split"] == "train"]
    val_rows = [r for r in records if r["split"] == "val"]
    test_rows = [r for r in records if r["split"] == "test"]

    forbidden = {_fold(str(r["text"])) for r in val_rows + test_rows}
    extra_slang = load_extra_slang_lexicon(extra_slang_csv)
    train_out = augment_train_only(
        train_raw,
        forbidden_texts=forbidden,
        multiplier=augment_multiplier,
        seed=seed,
        extra_slang=extra_slang,
    )

    out_dir.mkdir(parents=True, exist_ok=True)
    split_files: dict[str, str] = {}
    for name, rows in (("train", train_out), ("val", val_rows), ("test", test_rows)):
        target = out_dir / f"{name}.jsonl"
        target.write_text(
            "\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n",
            encoding="utf-8",
            newline="\n",
        )
        split_files[name] = _sha256_file(target)

    manifest = {
        "source_corpus": str(corpus_path),
        "source_sha256": _sha256_file(corpus_path),
        "seed": seed,
        "augment_multiplier": augment_multiplier,
        "counts": {
            "train_raw": len(train_raw),
            "train_total": len(train_out),
            "val": len(val_rows),
            "test": len(test_rows),
        },
        "test_intent_distribution": dict(Counter(r["intent"] for r in test_rows)),
        "split_sha256": split_files,
    }
    (out_dir / "dataset_manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(description="Prepare anti-overfit Assistant NLP splits")
    parser.add_argument(
        "--corpus",
        type=Path,
        default=Path("eval/golden/assistant_corpus.jsonl"),
    )
    parser.add_argument("--out-dir", type=Path, default=Path("ml/artifacts/assistant_data"))
    parser.add_argument("--augment-multiplier", type=int, default=1)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--extra-slang-csv", type=Path, default=None)
    args = parser.parse_args()

    manifest = prepare_assistant_splits(
        corpus_path=args.corpus,
        out_dir=args.out_dir,
        augment_multiplier=args.augment_multiplier,
        seed=args.seed,
        extra_slang_csv=args.extra_slang_csv,
    )
    print(json.dumps(manifest, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

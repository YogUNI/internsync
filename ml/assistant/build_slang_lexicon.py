"""Safe compiler for academic Indonesian colloquial lexicons (MAT-25B).

Merges verified datasets from `ml/data_raw/`:
- Colloquial Indonesian Lexicon / Kamus Alay (Salsabila et al., IEEE IALP 2018)
- IndoCollex full.csv & dict.tsv (Wibowo et al., ACL-IJCNLP 2021, MIT)

Enforces strict filtering against `protected_domain_tokens()` from `internsync_ai.assistant`
so zero technical skills, majors, document codes, or domain acronyms are ever corrupted.
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from pathlib import Path
from typing import Any

_REPO_ROOT = Path(__file__).resolve().parents[2]
for _p in (_REPO_ROOT / "packages" / "ai" / "src", _REPO_ROOT / "ml"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

from internsync_ai.assistant import (  # noqa: E402
    DOMAIN_VOCAB,
    SLANG_MAP,
    is_protected_domain_token,
    protected_domain_tokens,
)

_ALPHA_WORD_RE = re.compile(r"^[a-z]{2,24}$")


def _is_safe_pair(slang: str, formal: str, protected: frozenset[str]) -> tuple[bool, str]:
    if not _ALPHA_WORD_RE.match(slang) or not _ALPHA_WORD_RE.match(formal):
        return False, "invalid_chars"
    if slang == formal:
        return False, "identical"
    if slang in protected or is_protected_domain_token(slang):
        return False, "protected_domain"
    if slang in DOMAIN_VOCAB:
        return False, "domain_vocab"
    if slang in SLANG_MAP:
        return False, "already_in_core"
    return True, "ok"


def _iter_raw_pairs(data_raw_dir: Path) -> list[tuple[str, str, str]]:
    pairs: list[tuple[str, str, str]] = []

    kamus_alay = data_raw_dir / "colloquial-indonesian-lexicon.csv"
    if kamus_alay.is_file():
        with kamus_alay.open("r", encoding="utf-8", errors="replace") as fh:
            for row in csv.DictReader(fh):
                slang = (row.get("slang") or "").strip().lower()
                formal = (row.get("formal") or "").strip().lower()
                if slang and formal:
                    pairs.append((slang, formal, "kamus_alay_2018"))

    indocollex_full = data_raw_dir / "indocollex_full.csv"
    if indocollex_full.is_file():
        with indocollex_full.open("r", encoding="utf-8", errors="replace") as fh:
            for row in csv.DictReader(fh):
                slang = (row.get("transformed") or "").strip().lower()
                formal = (row.get("original-for") or "").strip().lower()
                if slang and formal:
                    pairs.append((slang, formal, "indocollex_full_2021"))

    indocollex_dict = data_raw_dir / "indocollex_dict.tsv"
    if indocollex_dict.is_file():
        with indocollex_dict.open("r", encoding="utf-8", errors="replace") as fh:
            for row in csv.DictReader(fh, delimiter="\t"):
                slang = (row.get("informal") or "").strip().lower()
                formal = (row.get("formal") or "").strip().lower()
                if slang and formal:
                    pairs.append((slang, formal, "indocollex_dict_2021"))

    return pairs


def compile_safe_slang_lexicon(
    *,
    data_raw_dir: Path,
    out_csv: Path,
    stats_json: Path | None = None,
) -> dict[str, Any]:
    """Compile and filter academic Indonesian slang datasets against Protected Domain Blocklist."""
    protected = protected_domain_tokens()
    raw_pairs = _iter_raw_pairs(data_raw_dir)

    accepted: dict[str, tuple[str, str]] = {}
    blocked_domain: set[str] = set()
    skipped_reasons: dict[str, int] = {
        "invalid_chars": 0,
        "identical": 0,
        "protected_domain": 0,
        "domain_vocab": 0,
        "already_in_core": 0,
        "duplicate": 0,
    }

    for slang, formal, source in raw_pairs:
        ok, reason = _is_safe_pair(slang, formal, protected)
        if not ok:
            skipped_reasons[reason] = skipped_reasons.get(reason, 0) + 1
            if reason == "protected_domain":
                blocked_domain.add(slang)
            continue
        if slang in accepted:
            skipped_reasons["duplicate"] += 1
            continue
        accepted[slang] = (formal, source)

    out_csv.parent.mkdir(parents=True, exist_ok=True)
    with out_csv.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(["slang", "formal", "source"])
        for slang in sorted(accepted):
            formal, source = accepted[slang]
            writer.writerow([slang, formal, source])

    stats: dict[str, Any] = {
        "data_raw_dir": str(data_raw_dir),
        "out_csv": str(out_csv),
        "raw_pair_rows": len(raw_pairs),
        "compiled_safe_pairs": len(accepted),
        "protected_blocklist_size": len(protected),
        "blocked_domain_tokens_count": len(blocked_domain),
        "blocked_domain_sample": sorted(blocked_domain)[:25],
        "skipped_breakdown": skipped_reasons,
    }
    if stats_json is not None:
        stats_json.parent.mkdir(parents=True, exist_ok=True)
        stats_json.write_text(
            json.dumps(stats, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
    return stats


def main() -> int:
    parser = argparse.ArgumentParser(description="Compile safe Indonesian academic slang lexicon")
    parser.add_argument("--data-raw-dir", type=Path, default=_REPO_ROOT / "ml" / "data_raw")
    parser.add_argument(
        "--out-csv",
        type=Path,
        default=_REPO_ROOT / "ml" / "artifacts" / "compiled_slang_lexicon.csv",
    )
    parser.add_argument(
        "--stats-json",
        type=Path,
        default=_REPO_ROOT / "ml" / "artifacts" / "compiled_slang_stats.json",
    )
    args = parser.parse_args()

    stats = compile_safe_slang_lexicon(
        data_raw_dir=args.data_raw_dir,
        out_csv=args.out_csv,
        stats_json=args.stats_json,
    )
    print(json.dumps(stats, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

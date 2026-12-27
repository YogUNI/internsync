"""Inter-annotator agreement (Cohen's kappa), adjudication diff, and CSV→JSONL (docs/09 §3)."""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import sys
from collections import Counter
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from internsync_ai.models import JOB_REQUIREMENT_FIELDS
from pydantic import BaseModel, ConfigDict

from loader import GoldenExample, load_golden_set
from metrics import CORE_EVAL_FIELDS, canonicalize_value

_LIST_FIELDS: frozenset[str] = frozenset(
    {
        "accepted_majors",
        "required_documents",
        "required_skills",
        "preferred_skills",
        "benefits",
    }
)
_FLOAT_FIELDS: frozenset[str] = frozenset({"min_gpa", "duration_months"})


class FieldAgreement(BaseModel):
    model_config = ConfigDict(extra="forbid")

    total: int
    status_agreement: float
    status_kappa: float
    value_agreement: float
    value_kappa: float
    disagreement_count: int


class DisagreementItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    example_id: str
    field: str
    annotator_a: dict[str, Any]
    annotator_b: dict[str, Any]


class AgreementReport(BaseModel):
    model_config = ConfigDict(extra="forbid")

    generated_at: str
    compared_count: int
    only_in_a: list[str]
    only_in_b: list[str]
    core_status_kappa_macro: float
    core_value_kappa_macro: float
    overall_status_kappa_macro: float
    overall_value_kappa_macro: float
    per_field: dict[str, FieldAgreement]
    disagreements: list[DisagreementItem]


def cohens_kappa(labels_a: Sequence[str], labels_b: Sequence[str]) -> float:
    """Compute exact nominal Cohen's kappa for two equal-length label sequences."""
    if len(labels_a) != len(labels_b):
        raise ValueError("panjang daftar label harus sama")
    n = len(labels_a)
    if n == 0:
        return 0.0

    observed = sum(1 for a, b in zip(labels_a, labels_b, strict=True) if a == b) / n
    counts_a = Counter(labels_a)
    counts_b = Counter(labels_b)
    categories = set(counts_a) | set(counts_b)
    expected = sum((counts_a[c] / n) * (counts_b[c] / n) for c in categories)

    if expected >= 1.0 - 1e-12:
        return 1.0 if observed >= 1.0 - 1e-12 else 0.0
    return round((observed - expected) / (1.0 - expected), 4)


def _canonical_token(field_name: str, status: str, value: Any) -> str:
    if status != "ditemukan" or value is None:
        return f"<{status}>"
    canon = canonicalize_value(field_name, value)
    if isinstance(canon, frozenset):
        return "|".join(sorted(str(x) for x in canon))
    return str(canon)


def compare_annotations(
    annotator_a: Sequence[GoldenExample],
    annotator_b: Sequence[GoldenExample],
) -> AgreementReport:
    """Measure per-field Cohen's kappa and list all disagreements for adjudication."""
    by_a = {item.id: item for item in annotator_a}
    by_b = {item.id: item for item in annotator_b}

    shared_ids = sorted(set(by_a) & set(by_b))
    only_in_a = sorted(set(by_a) - set(by_b))
    only_in_b = sorted(set(by_b) - set(by_a))

    per_field: dict[str, FieldAgreement] = {}
    disagreements: list[DisagreementItem] = []

    for field_name in JOB_REQUIREMENT_FIELDS:
        status_a: list[str] = []
        status_b: list[str] = []
        val_a: list[str] = []
        val_b: list[str] = []
        field_diffs = 0

        for ex_id in shared_ids:
            la = by_a[ex_id].labels[field_name]
            lb = by_b[ex_id].labels[field_name]
            status_a.append(la.status)
            status_b.append(lb.status)
            tok_a = _canonical_token(field_name, la.status, la.value)
            tok_b = _canonical_token(field_name, lb.status, lb.value)
            val_a.append(tok_a)
            val_b.append(tok_b)

            if la.status != lb.status or tok_a != tok_b:
                field_diffs += 1
                disagreements.append(
                    DisagreementItem(
                        example_id=ex_id,
                        field=field_name,
                        annotator_a={"status": la.status, "value": la.value},
                        annotator_b={"status": lb.status, "value": lb.value},
                    )
                )

        n = len(shared_ids)
        status_obs = (
            sum(1 for a, b in zip(status_a, status_b, strict=True) if a == b) / n
            if n
            else 0.0
        )
        val_obs = (
            sum(1 for a, b in zip(val_a, val_b, strict=True) if a == b) / n
            if n
            else 0.0
        )
        per_field[field_name] = FieldAgreement(
            total=n,
            status_agreement=round(status_obs, 4),
            status_kappa=cohens_kappa(status_a, status_b),
            value_agreement=round(val_obs, 4),
            value_kappa=cohens_kappa(val_a, val_b),
            disagreement_count=field_diffs,
        )

    core_status_kappa = round(
        sum(per_field[f].status_kappa for f in CORE_EVAL_FIELDS) / len(CORE_EVAL_FIELDS),
        4,
    )
    core_value_kappa = round(
        sum(per_field[f].value_kappa for f in CORE_EVAL_FIELDS) / len(CORE_EVAL_FIELDS),
        4,
    )
    overall_status_kappa = round(
        sum(m.status_kappa for m in per_field.values()) / len(per_field), 4
    )
    overall_value_kappa = round(
        sum(m.value_kappa for m in per_field.values()) / len(per_field), 4
    )

    return AgreementReport(
        generated_at=dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        compared_count=len(shared_ids),
        only_in_a=only_in_a,
        only_in_b=only_in_b,
        core_status_kappa_macro=core_status_kappa,
        core_value_kappa_macro=core_value_kappa,
        overall_status_kappa_macro=overall_status_kappa,
        overall_value_kappa_macro=overall_value_kappa,
        per_field=per_field,
        disagreements=disagreements,
    )


def _parse_csv_field(field_name: str, raw_val: str, raw_status: str) -> dict[str, Any]:
    status = raw_status.strip().lower() or (
        "ditemukan" if raw_val.strip() else "tidak_disebutkan"
    )
    val_str = raw_val.strip()
    if status == "tidak_disebutkan" or not val_str:
        return {"value": None, "status": status}

    if field_name in _LIST_FIELDS:
        parts = [p.strip() for p in val_str.split(";") if p.strip()]
        return {"value": parts or None, "status": status}
    if field_name in _FLOAT_FIELDS:
        return {"value": float(val_str.replace(",", ".")), "status": status}
    if field_name == "min_semester":
        if val_str.lower() == "akhir":
            return {"value": "akhir", "status": status}
        return {"value": int(val_str), "status": status}
    return {"value": val_str, "status": status}


def csv_to_golden_jsonl(csv_path: Path, out_path: Path) -> list[GoldenExample]:
    """Convert a filled annotation spreadsheet CSV into schema-validated golden JSONL."""
    records: list[dict[str, Any]] = []
    with csv_path.open("r", encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            ex_id = (row.get("id") or "").strip()
            if not ex_id:
                continue
            labels = {
                field_name: _parse_csv_field(
                    field_name,
                    row.get(field_name) or "",
                    row.get(f"{field_name}_status") or "",
                )
                for field_name in JOB_REQUIREMENT_FIELDS
            }
            records.append(
                {
                    "id": ex_id,
                    "source_ref": (row.get("source_ref") or "").strip(),
                    "org": (row.get("org") or "").strip(),
                    "lang": (row.get("lang") or "id").strip(),
                    "format": (row.get("format") or "daftar").strip(),
                    "text": (row.get("text") or "").strip(),
                    "labels": labels,
                }
            )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    lines = [json.dumps(rec, ensure_ascii=False) for rec in records]
    out_path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8", newline="\n")
    return load_golden_set(out_path, verify_hash=False)


def render_agreement_markdown(report: AgreementReport) -> str:
    """Render a PKM-KI-ready Markdown report of inter-annotator Cohen's kappa."""
    lines: list[str] = [
        "# Laporan Kesepakatan Pelabel Ganda (Inter-Annotator Agreement)",
        "",
        f"- **Dibuat:** `{report.generated_at}`",
        f"- **Jumlah lowongan dibandingkan:** `{report.compared_count}`",
        f"- **Cohen's kappa (5 bidang inti — nilai):** `{report.core_value_kappa_macro:.4f}` "
        f"(status: `{report.core_status_kappa_macro:.4f}`)",
        f"- **Cohen's kappa (17 bidang — nilai):** `{report.overall_value_kappa_macro:.4f}` "
        f"(status: `{report.overall_status_kappa_macro:.4f}`)",
        f"- **Total selisih untuk adjudikasi:** `{len(report.disagreements)}`",
        "",
        "## Rincian per Bidang",
        "",
        "| Bidang | Sepakat Status | Kappa Status | Sepakat Nilai | Kappa Nilai | Selisih |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for field_name in JOB_REQUIREMENT_FIELDS:
        m = report.per_field[field_name]
        lines.append(
            f"| `{field_name}` | {m.status_agreement:.2%} | {m.status_kappa:.4f} | "
            f"{m.value_agreement:.2%} | {m.value_kappa:.4f} | {m.disagreement_count} |"
        )

    if report.disagreements:
        lines.extend(["", "## Daftar Selisih untuk Adjudikasi", ""])
        lines.append("| ID | Bidang | Pelabel A | Pelabel B |")
        lines.append("|---|---|---|---|")
        for diff in report.disagreements[:100]:
            a_str = json.dumps(diff.annotator_a, ensure_ascii=False)
            b_str = json.dumps(diff.annotator_b, ensure_ascii=False)
            lines.append(f"| `{diff.example_id}` | `{diff.field}` | `{a_str}` | `{b_str}` |")

    return "\n".join(lines) + "\n"


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Ukur Cohen's kappa dua pelabel atau konversi CSV pelabelan ke JSONL."
    )
    parser.add_argument("--from-csv", type=Path, help="Konversi CSV templat ke JSONL tervalidasi.")
    parser.add_argument(
        "--compare",
        nargs=2,
        type=Path,
        metavar=("ANNOTATOR_A", "ANNOTATOR_B"),
        help="Bandingkan 2 berkas JSONL dari dua pelabel terpisah.",
    )
    parser.add_argument("--out", type=Path, help="Berkas keluaran (.jsonl atau .md).")
    parser.add_argument(
        "--min-kappa",
        type=float,
        default=0.70,
        help="Ambang minimum core_value_kappa_macro (default 0.70, docs/09 §3).",
    )
    args = parser.parse_args(argv)

    if args.from_csv is not None:
        if args.out is None:
            print("ERROR: --from-csv memerlukan --out <berkas.jsonl>", file=sys.stderr)
            return 2
        examples = csv_to_golden_jsonl(args.from_csv, args.out)
        print(f"OK: {len(examples)} baris dikonversi dan lolos skema -> {args.out}")
        return 0

    if args.compare is not None:
        path_a, path_b = args.compare
        ex_a = load_golden_set(path_a, verify_hash=False)
        ex_b = load_golden_set(path_b, verify_hash=False)
        report = compare_annotations(ex_a, ex_b)
        md = render_agreement_markdown(report)
        if args.out is not None:
            args.out.parent.mkdir(parents=True, exist_ok=True)
            args.out.write_text(md, encoding="utf-8", newline="\n")
        print(
            f"IAA n={report.compared_count} core_kappa={report.core_value_kappa_macro:.4f} "
            f"overall_kappa={report.overall_value_kappa_macro:.4f} "
            f"disagreements={len(report.disagreements)}"
        )
        if report.core_value_kappa_macro < args.min_kappa:
            print(
                f"PERINGATAN: core_value_kappa ({report.core_value_kappa_macro:.4f}) "
                f"< ambang ({args.min_kappa:.2f}); lakukan adjudikasi pedoman.",
                file=sys.stderr,
            )
            return 2
        return 0

    parser.print_help()
    return 1


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())

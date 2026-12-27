"""Evaluate deterministic eligibility engine against 2 human experts (docs/09 §6)."""

from __future__ import annotations

import argparse
import datetime as dt
import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from internsync_ai.eligibility import Overall, Profile, evaluate
from internsync_ai.models import JobRequirements
from pydantic import BaseModel, ConfigDict

from inter_annotator import cohens_kappa

OVERALL_CLASSES: tuple[Overall, ...] = ("layak", "perlu_verifikasi", "belum_layak")


class ExpertPair(BaseModel):
    """One (profile, posting_requirements) pair judged by 2 human experts."""

    model_config = ConfigDict(extra="forbid")

    id: str
    profile: dict[str, Any]
    requirements: dict[str, Any]
    expert_1: Overall
    expert_2: Overall
    consensus: Overall
    notes: str = ""


class EligibilityMismatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    consensus: Overall
    predicted: Overall
    notes: str = ""


class EligibilityEvalReport(BaseModel):
    model_config = ConfigDict(extra="forbid")

    generated_at: str
    pair_count: int
    inter_expert_agreement: float
    inter_expert_kappa: float
    accuracy: float
    system_vs_expert_kappa: float
    belum_layak_precision: float
    belum_layak_recall: float
    belum_layak_f1: float
    confusion_matrix: dict[str, dict[str, int]]
    mismatches: list[EligibilityMismatch]


def _profile_from_dict(raw: dict[str, Any]) -> Profile:
    raw_docs = raw.get("documents_owned")
    docs = tuple(str(d) for d in raw_docs) if raw_docs is not None else None
    return Profile(
        semester=int(raw["semester"]) if raw.get("semester") is not None else None,
        semester_akhir=int(raw.get("semester_akhir") or 8),
        final_year=bool(raw.get("final_year", False)),
        gpa=float(raw["gpa"]) if raw.get("gpa") is not None else None,
        program_name=str(raw["program_name"]) if raw.get("program_name") else None,
        documents_owned=docs,
        skills=tuple(str(s) for s in (raw.get("skills") or [])),
        interests=tuple(str(i) for i in (raw.get("interests") or [])),
    )


def load_expert_pairs(path: Path) -> list[ExpertPair]:
    pairs: list[ExpertPair] = []
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line:
            continue
        pairs.append(ExpertPair.model_validate(json.loads(line)))
    return pairs


def evaluate_against_experts(pairs: Sequence[ExpertPair]) -> EligibilityEvalReport:
    """Run deterministic eligibility engine on expert-judged pairs (docs/09 §6)."""
    if not pairs:
        raise ValueError("daftar pasangan pakar kosong")

    expert_1_labels: list[str] = []
    expert_2_labels: list[str] = []
    consensus_labels: list[str] = []
    predicted_labels: list[str] = []
    matrix: dict[str, dict[str, int]] = {
        gold: {pred: 0 for pred in OVERALL_CLASSES} for gold in OVERALL_CLASSES
    }
    mismatches: list[EligibilityMismatch] = []

    for pair in pairs:
        profile = _profile_from_dict(pair.profile)
        req = JobRequirements.model_validate(pair.requirements)
        result = evaluate(profile, req)

        expert_1_labels.append(pair.expert_1)
        expert_2_labels.append(pair.expert_2)
        consensus_labels.append(pair.consensus)
        predicted_labels.append(result.overall)
        matrix[pair.consensus][result.overall] += 1

        if result.overall != pair.consensus:
            mismatches.append(
                EligibilityMismatch(
                    id=pair.id,
                    consensus=pair.consensus,
                    predicted=result.overall,
                    notes=pair.notes,
                )
            )

    n = len(pairs)
    inter_agree = sum(
        1 for a, b in zip(expert_1_labels, expert_2_labels, strict=True) if a == b
    ) / n
    accuracy = sum(
        1 for g, p in zip(consensus_labels, predicted_labels, strict=True) if g == p
    ) / n

    # Precision & Recall for `belum_layak` (false rejection of eligible student is costly)
    tp_bl = matrix["belum_layak"]["belum_layak"]
    pred_bl = sum(matrix[g]["belum_layak"] for g in OVERALL_CLASSES)
    gold_bl = sum(matrix["belum_layak"][p] for p in OVERALL_CLASSES)
    prec_bl = tp_bl / pred_bl if pred_bl else 1.0
    rec_bl = tp_bl / gold_bl if gold_bl else 1.0
    f1_bl = (2 * prec_bl * rec_bl / (prec_bl + rec_bl)) if (prec_bl + rec_bl) else 0.0

    return EligibilityEvalReport(
        generated_at=dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        pair_count=n,
        inter_expert_agreement=round(inter_agree, 4),
        inter_expert_kappa=cohens_kappa(expert_1_labels, expert_2_labels),
        accuracy=round(accuracy, 4),
        system_vs_expert_kappa=cohens_kappa(consensus_labels, predicted_labels),
        belum_layak_precision=round(prec_bl, 4),
        belum_layak_recall=round(rec_bl, 4),
        belum_layak_f1=round(f1_bl, 4),
        confusion_matrix=matrix,
        mismatches=mismatches,
    )


def render_eligibility_eval_markdown(report: EligibilityEvalReport) -> str:
    lines: list[str] = [
        "# Laporan Evaluasi Mesin Kelayakan vs Pakar (docs/09 §6)",
        "",
        f"- **Dibuat:** `{report.generated_at}`",
        f"- **Jumlah pasangan profil–lowongan:** `{report.pair_count}`",
        f"- **Kesepakatan antar-pakar:** `{report.inter_expert_agreement:.2%}` "
        f"(Cohen's kappa: `{report.inter_expert_kappa:.4f}`)",
        f"- **Akurasi sistem vs konsensus pakar:** `{report.accuracy:.2%}` "
        f"(Cohen's kappa: `{report.system_vs_expert_kappa:.4f}`)",
        f"- **Precision `belum_layak`:** `{report.belum_layak_precision:.4f}` "
        f"(menekan salah tolak mahasiswa yang sebenarnya layak)",
        f"- **Recall `belum_layak`:** `{report.belum_layak_recall:.4f}` "
        f"(F1: `{report.belum_layak_f1:.4f}`)",
        "",
        "## Matriks Kebingungan (Baris = Konsensus Pakar, Kolom = Sistem)",
        "",
        "| Pakar \\ Sistem | `layak` | `perlu_verifikasi` | `belum_layak` |",
        "|---|---:|---:|---:|",
    ]
    for gold in OVERALL_CLASSES:
        row = report.confusion_matrix[gold]
        lines.append(
            f"| `{gold}` | {row['layak']} | {row['perlu_verifikasi']} | {row['belum_layak']} |"
        )

    if report.mismatches:
        lines.extend(["", "## Kasus Selisih Sistem vs Pakar", ""])
        lines.append("| ID | Pakar | Sistem | Catatan |")
        lines.append("|---|---|---|---|")
        for item in report.mismatches:
            lines.append(
                f"| `{item.id}` | `{item.consensus}` | `{item.predicted}` | {item.notes} |"
            )

    return "\n".join(lines) + "\n"


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Evaluasi mesin kelayakan deterministik terhadap 2 pakar."
    )
    parser.add_argument("--input", type=Path, required=True, help="Berkas JSONL pasangan pakar.")
    parser.add_argument("--out", type=Path, help="Tulis laporan Markdown ke berkas ini.")
    args = parser.parse_args(argv)

    pairs = load_expert_pairs(args.input)
    report = evaluate_against_experts(pairs)
    md = render_eligibility_eval_markdown(report)
    if args.out is not None:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(md, encoding="utf-8", newline="\n")
    print(
        f"ELIGIBILITY n={report.pair_count} acc={report.accuracy:.4f} "
        f"kappa={report.system_vs_expert_kappa:.4f} "
        f"belum_layak_P={report.belum_layak_precision:.4f} "
        f"belum_layak_R={report.belum_layak_recall:.4f}"
    )
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())

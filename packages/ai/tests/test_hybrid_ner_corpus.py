"""Unit tests for the hybrid Indonesian NER corpus builder (`ml/ner/build_hybrid_ner_corpus.py`)."""

from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[3]
_ML_DIR = _REPO_ROOT / "ml"
if str(_ML_DIR) not in sys.path:
    sys.path.insert(0, str(_ML_DIR))

from ner.build_hybrid_ner_corpus import (  # noqa: E402
    build_hybrid_ner_corpus,
    normalize_org_key,
)


def test_normalize_org_key_strips_corporate_prefixes() -> None:
    assert normalize_org_key("PT. Bank Rakyat Indonesia Tbk") == "bank rakyat"
    assert normalize_org_key("CV Karya Digital Group") == "karya digital"


def test_build_hybrid_ner_corpus_excludes_golden_orgs_and_verifies_spans(
    tmp_path: Path,
) -> None:
    golden_path = tmp_path / "golden.jsonl"
    golden_path.write_text(
        json.dumps(
            {
                "id": "g-1",
                "org": "PT Rahasia Golden",
                "text": "Magang di PT Rahasia Golden",
                "labels": {"company": {"value": "PT Rahasia Golden", "status": "ditemukan"}},
            }
        )
        + "\n",
        encoding="utf-8",
    )

    glints_csv = tmp_path / "glints.csv"
    with glints_csv.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=[
                "job_title",
                "company_name",
                "location",
                "job_type",
                "experience_level",
                "education_req",
                "salary_range",
                "job_requirements",
                "job_responsibilities",
                "posted_date",
                "source_platform",
                "category_scraped",
            ],
        )
        writer.writeheader()
        # Should be EXCLUDED due to Golden Set org overlap
        writer.writerow(
            {
                "job_title": "UI/UX Intern",
                "company_name": "PT. Rahasia Golden Tbk",
                "location": "Jakarta",
                "job_type": "INTERNSHIP",
                "experience_level": "0-1 years",
                "education_req": "BACHELOR",
                "salary_range": "N/A",
                "job_requirements": "Figma, Prototyping",
                "job_responsibilities": (
                    "Kualifikasi magang mahasiswa aktif minimal semester 5 IPK 3.20 "
                    "jurusan Desain Komunikasi Visual. Durasi magang 4 bulan. "
                    "Kirim CV dan portofolio ke karir@rahasia.id sebelum 20 Nov 2026."
                ),
                "posted_date": "2026-06-12",
                "source_platform": "Glints",
                "category_scraped": "Design",
            }
        )
        # Should be INCLUDED with clean verified spans
        writer.writerow(
            {
                "job_title": "Data Analyst Intern",
                "company_name": "PT Kreasi Analitik Nusantara",
                "location": "Bandung",
                "job_type": "INTERNSHIP",
                "experience_level": "0-1 years",
                "education_req": "BACHELOR",
                "salary_range": "N/A",
                "job_requirements": "SQL, Python, Excel",
                "job_responsibilities": (
                    "Kualifikasi: Mahasiswa aktif minimal semester 5 dengan IPK minimal 3,25 "
                    "jurusan Statistika atau Sistem Informasi. Durasi magang 6 bulan. "
                    "Menguasai SQL dan Python untuk analisis data bisnis. "
                    "Lampirkan CV dan transkrip nilai sebelum 15 Desember 2026."
                ),
                "posted_date": "2026-06-12",
                "source_platform": "Glints",
                "category_scraped": "Data",
            }
        )

    se_csv = tmp_path / "se.csv"
    se_csv.write_text(
        "job_title,company,location,job_description,posted_time,job_url,sumber\n",
        encoding="utf-8",
    )

    out_jsonl = tmp_path / "out.jsonl"
    stats_json = tmp_path / "stats.json"
    stats = build_hybrid_ner_corpus(
        glints_csv=glints_csv,
        se_comp_csv=se_csv,
        golden_path=golden_path,
        out_jsonl=out_jsonl,
        stats_path=stats_json,
        target_total=10,
        max_per_org=2,
        min_spans=4,
        seed=42,
    )

    assert stats["dropped_golden_org_overlap"] == 1
    assert stats["golden_org_overlap_verified"] == 0
    assert stats["total_records_written"] == 1

    rows = [json.loads(line) for line in out_jsonl.read_text(encoding="utf-8").splitlines()]
    assert len(rows) == 1
    row = rows[0]
    assert row["org"] == "PT Kreasi Analitik Nusantara"
    labels_present = {s["label"] for s in row["spans"]}
    assert "POSITION" in labels_present
    assert "COMPANY" in labels_present
    assert "LOCATION" in labels_present
    assert "MIN_SEMESTER" in labels_present
    # Verify every single span slice is in bounds
    for span in row["spans"]:
        assert 0 <= span["start"] < span["end"] <= len(row["text"])

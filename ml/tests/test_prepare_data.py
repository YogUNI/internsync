"""Unit tests for ml/prepare_data.py (BIO alignment, org group split, anti-golden leakage)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

_ML_DIR = Path(__file__).resolve().parents[1]
if str(_ML_DIR) not in sys.path:
    sys.path.insert(0, str(_ML_DIR))

from prepare_data import (  # noqa: E402
    align_bio_tags,
    convert_record_to_bio,
    prepare_dataset,
    split_by_organization,
)


def test_align_bio_tags_marks_b_and_i_precisely() -> None:
    text = "Dicari Data Analyst Intern di PT Karya Nusantara minimal semester 5."
    pos_start = text.index("Data Analyst Intern")
    comp_start = text.index("PT Karya Nusantara")
    tokens, tags, _ = align_bio_tags(
        text,
        [
            (pos_start, pos_start + len("Data Analyst Intern"), "POSITION"),
            (comp_start, comp_start + len("PT Karya Nusantara"), "COMPANY"),
        ],
    )
    assert tokens[1:4] == ["Data", "Analyst", "Intern"]
    assert tags[1:4] == ["B-POSITION", "I-POSITION", "I-POSITION"]
    assert tags[5:8] == ["B-COMPANY", "I-COMPANY", "I-COMPANY"]
    assert tags[0] == "O"


def test_split_by_organization_never_leaks_same_org_across_splits() -> None:
    records = [
        convert_record_to_bio(
            {
                "id": f"t-{i}",
                "org": f"Org {i % 6}",
                "text": f"Lowongan Intern {i} di Org {i % 6} minimal semester 5.",
                "spans": [],
            }
        )
        for i in range(18)
    ]
    splits = split_by_organization(records, val_ratio=0.2, test_ratio=0.2, seed=42)
    train_orgs = {r["meta"]["org"] for r in splits["train"]}
    val_orgs = {r["meta"]["org"] for r in splits["val"]}
    test_orgs = {r["meta"]["org"] for r in splits["test"]}

    assert train_orgs and val_orgs and test_orgs
    assert train_orgs.isdisjoint(val_orgs)
    assert train_orgs.isdisjoint(test_orgs)
    assert val_orgs.isdisjoint(test_orgs)


def test_prepare_dataset_rejects_overlap_with_golden_set(tmp_path: Path) -> None:
    golden = tmp_path / "golden.jsonl"
    golden.write_text(json.dumps({"id": "g-1", "org": "PT Aksara Media"}) + "\n", encoding="utf-8")

    raw_train = tmp_path / "train_raw.jsonl"
    raw_train.write_text(
        json.dumps(
            {
                "id": "tr-1",
                "org": "pt aksara media",  # case-insensitive overlap!
                "text": "Lowongan PR Intern di PT Aksara Media minimal semester 5.",
                "labels": {"position": {"value": "PR Intern", "status": "ditemukan"}},
            }
        )
        + "\n",
        encoding="utf-8",
    )

    with pytest.raises(ValueError, match="Kebocoran data"):
        prepare_dataset(input_path=raw_train, out_dir=tmp_path / "out", golden_path=golden)

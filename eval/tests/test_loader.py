"""Tests for the golden set loader, JSON Schema validator, and SHA-256 lockfile (Fase 7.1)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import jsonschema
import pytest
from internsync_ai.models import JOB_REQUIREMENT_FIELDS

from loader import (
    DEFAULT_GOLDEN_PATH,
    DEFAULT_LOCKFILE_PATH,
    DEFAULT_SCHEMA_PATH,
    DEFAULT_SMOKE_PATH,
    GoldenExample,
    GoldenLockError,
    GoldenValidationError,
    check_org_disjoint,
    compute_sha256,
    load_golden_set,
    main,
    verify_lockfile,
)


def _valid_record(
    *,
    record_id: str = "g-001",
    org: str = "PT Contoh Media",
    lang: str = "id",
    fmt: str = "daftar",
    overrides: dict[str, Any] | None = None,
) -> dict[str, Any]:
    labels: dict[str, dict[str, Any]] = {
        field: {"value": None, "status": "tidak_disebutkan"}
        for field in JOB_REQUIREMENT_FIELDS
    }
    labels["position"] = {"value": "PR Intern", "status": "ditemukan"}
    labels["company"] = {"value": org, "status": "ditemukan"}
    labels["deadline"] = {"value": "2027-01-20", "status": "ditemukan"}
    labels["min_semester"] = {"value": 5, "status": "ditemukan"}
    labels["accepted_majors"] = {"value": ["ilmu komunikasi"], "status": "ditemukan"}
    labels["min_gpa"] = {"value": 3.0, "status": "ditemukan"}
    labels["required_documents"] = {"value": ["cv", "portofolio"], "status": "ditemukan"}
    labels["required_skills"] = {"value": ["copywriting", "canva"], "status": "ditemukan"}
    record: dict[str, Any] = {
        "id": record_id,
        "source_ref": "seed:public-template-001",
        "org": org,
        "lang": lang,
        "format": fmt,
        "text": "Dicari PR Intern di PT Contoh Media. Min semester 5, IPK 3.00, CV & portofolio.",
        "labels": labels,
    }
    if overrides:
        record.update(overrides)
    return record


def _write_jsonl(path: Path, records: list[dict[str, Any]]) -> None:
    lines = [json.dumps(record, ensure_ascii=False) for record in records]
    path.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")


def test_real_golden_and_smoke_sets_pass_schema_and_lockfile() -> None:
    verify_lockfile(DEFAULT_LOCKFILE_PATH)

    golden = load_golden_set(DEFAULT_GOLDEN_PATH, lockfile=DEFAULT_LOCKFILE_PATH)
    smoke = load_golden_set(DEFAULT_SMOKE_PATH, lockfile=DEFAULT_LOCKFILE_PATH)

    assert len(golden) >= 20
    assert len(smoke) == 20

    # Diversity requirements (docs/09 §3): all 4 formats, all 3 languages, distinct orgs
    assert {item.format for item in golden} == {"paragraf", "daftar", "poster", "tabel"}
    assert {item.lang for item in golden} == {"id", "en", "mixed"}
    assert len({item.org.casefold() for item in golden}) == len(golden)
    assert len({item.id for item in golden}) == len(golden)

    # Every line conforms strictly to eval/golden/schema.json
    schema = json.loads(DEFAULT_SCHEMA_PATH.read_text(encoding="utf-8"))
    validator = jsonschema.Draft202012Validator(schema)
    for path in (DEFAULT_GOLDEN_PATH, DEFAULT_SMOKE_PATH):
        for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            if not line.strip():
                continue
            errors = list(validator.iter_errors(json.loads(line)))
            assert errors == [], f"{path.name}:{lineno} failed schema: {errors[0].message}"


def test_lockfile_rejects_tampering(tmp_path: Path) -> None:
    golden_path = tmp_path / "golden.jsonl"
    lock_path = tmp_path / "GOLDEN.sha256"
    _write_jsonl(golden_path, [_valid_record()])
    digest = compute_sha256(golden_path)
    lock_path.write_text(f"{digest}  golden.jsonl\n", encoding="utf-8", newline="\n")

    verify_lockfile(lock_path)
    assert len(load_golden_set(golden_path, lockfile=lock_path)) == 1

    # Tamper 1 byte -> must raise GoldenLockError
    golden_path.write_text(
        golden_path.read_text(encoding="utf-8") + " ",
        encoding="utf-8",
        newline="\n",
    )
    with pytest.raises(GoldenLockError, match="hash tidak cocok"):
        verify_lockfile(lock_path)


def test_lockfile_rejects_missing_file_or_malformed_line(tmp_path: Path) -> None:
    lock_path = tmp_path / "GOLDEN.sha256"
    lock_path.write_text("not-a-valid-sha-line\n", encoding="utf-8", newline="\n")
    with pytest.raises(GoldenLockError):
        verify_lockfile(lock_path)

    lock_path.write_text(f"{'0' * 64}  missing.jsonl\n", encoding="utf-8", newline="\n")
    with pytest.raises(GoldenLockError, match="tidak ditemukan"):
        verify_lockfile(lock_path)


def test_validator_rejects_unknown_field_and_status_value_mismatch(tmp_path: Path) -> None:
    bad_unknown = _valid_record()
    bad_unknown["labels"]["gaji_rahasia"] = {"value": 5000000, "status": "ditemukan"}
    path_unknown = tmp_path / "unknown.jsonl"
    _write_jsonl(path_unknown, [bad_unknown])
    with pytest.raises(GoldenValidationError, match="gaji_rahasia"):
        load_golden_set(path_unknown, verify_hash=False)

    bad_missing_with_val = _valid_record()
    bad_missing_with_val["labels"]["min_gpa"] = {
        "value": 3.5,
        "status": "tidak_disebutkan",
    }
    path_mismatch = tmp_path / "mismatch.jsonl"
    _write_jsonl(path_mismatch, [bad_missing_with_val])
    with pytest.raises(GoldenValidationError, match="tidak_disebutkan"):
        load_golden_set(path_mismatch, verify_hash=False)

    bad_found_null = _valid_record()
    bad_found_null["labels"]["deadline"] = {"value": None, "status": "ditemukan"}
    path_null = tmp_path / "found_null.jsonl"
    _write_jsonl(path_null, [bad_found_null])
    with pytest.raises(GoldenValidationError, match="ditemukan"):
        load_golden_set(path_null, verify_hash=False)


def test_validator_checks_field_types_and_duplicate_ids(tmp_path: Path) -> None:
    bad_gpa = _valid_record()
    bad_gpa["labels"]["min_gpa"] = {"value": 4.5, "status": "ditemukan"}
    path_gpa = tmp_path / "gpa.jsonl"
    _write_jsonl(path_gpa, [bad_gpa])
    with pytest.raises(GoldenValidationError, match="min_gpa"):
        load_golden_set(path_gpa, verify_hash=False)

    bad_date = _valid_record()
    bad_date["labels"]["deadline"] = {"value": "20 Nov 2026", "status": "ditemukan"}
    path_date = tmp_path / "date.jsonl"
    _write_jsonl(path_date, [bad_date])
    with pytest.raises(GoldenValidationError, match="YYYY-MM-DD"):
        load_golden_set(path_date, verify_hash=False)

    bad_mode = _valid_record()
    bad_mode["labels"]["work_mode"] = {"value": "wfh_bebas", "status": "ditemukan"}
    path_mode = tmp_path / "mode.jsonl"
    _write_jsonl(path_mode, [bad_mode])
    with pytest.raises(GoldenValidationError, match="work_mode"):
        load_golden_set(path_mode, verify_hash=False)

    dup_path = tmp_path / "dup.jsonl"
    _write_jsonl(dup_path, [_valid_record(record_id="g-dup"), _valid_record(record_id="g-dup")])
    with pytest.raises(GoldenValidationError, match="duplikat"):
        load_golden_set(dup_path, verify_hash=False)


def test_accepts_semester_akhir_and_ambigu_status(tmp_path: Path) -> None:
    rec = _valid_record()
    rec["labels"]["min_semester"] = {"value": "akhir", "status": "ditemukan"}
    rec["labels"]["duration_months"] = {"value": 3.0, "status": "ambigu"}
    path = tmp_path / "ok.jsonl"
    _write_jsonl(path, [rec])

    loaded = load_golden_set(path, verify_hash=False)
    assert loaded[0].labels["min_semester"].value == "akhir"
    assert loaded[0].labels["duration_months"].status == "ambigu"


def test_org_disjoint_detects_case_insensitive_overlap() -> None:
    a = [GoldenExample.model_validate(_valid_record(record_id="a-1", org="PT Nusantara Media"))]
    b = [GoldenExample.model_validate(_valid_record(record_id="b-1", org="  pt nusantara media "))]
    c = [GoldenExample.model_validate(_valid_record(record_id="c-1", org="PT Bintang Timur"))]

    assert check_org_disjoint(a, c) == []
    assert check_org_disjoint(a, b) == ["pt nusantara media"]


def test_cli_check_passes_on_locked_golden_set(capsys: pytest.CaptureFixture[str]) -> None:
    exit_code = main(["--check"])
    captured = capsys.readouterr()
    assert exit_code == 0
    assert "golden=20 baris" in captured.out
    assert "smoke=20 baris" in captured.out

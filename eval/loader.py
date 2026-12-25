"""Golden set loader, schema validator, and SHA-256 lockfile verifier (docs/09 §3, Fase 7.1)."""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import sys
from collections.abc import Iterable
from pathlib import Path
from typing import Any, Literal

import jsonschema
from internsync_ai.models import JOB_REQUIREMENT_FIELDS, FieldStatus
from pydantic import BaseModel, ConfigDict, ValidationError, model_validator

DEFAULT_EVAL_DIR: Path = Path(__file__).resolve().parent
DEFAULT_GOLDEN_DIR: Path = DEFAULT_EVAL_DIR / "golden"
DEFAULT_GOLDEN_PATH: Path = DEFAULT_GOLDEN_DIR / "golden.jsonl"
DEFAULT_SMOKE_PATH: Path = DEFAULT_GOLDEN_DIR / "smoke.jsonl"
DEFAULT_LOCKFILE_PATH: Path = DEFAULT_GOLDEN_DIR / "GOLDEN.sha256"
DEFAULT_SCHEMA_PATH: Path = DEFAULT_GOLDEN_DIR / "schema.json"

GoldenLang = Literal["id", "en", "mixed"]
GoldenFormat = Literal["paragraf", "daftar", "poster", "tabel"]

_SHA256_LINE_RE = re.compile(r"^([0-9a-f]{64})  (.+)$")
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_ID_RE = re.compile(r"^[a-zA-Z0-9._-]+$")

_SCALAR_STRING_FIELDS: frozenset[str] = frozenset(
    {"position", "company", "field_area", "location", "contact"}
)
_LIST_STRING_FIELDS: frozenset[str] = frozenset(
    {
        "accepted_majors",
        "required_documents",
        "required_skills",
        "preferred_skills",
        "benefits",
    }
)
_DATE_FIELDS: frozenset[str] = frozenset({"start_date", "deadline"})
_WORK_MODES: frozenset[str] = frozenset({"onsite", "hybrid", "remote"})
_PROGRAM_TYPES: frozenset[str] = frozenset(
    {"mandiri", "wajib_kuliah", "program_resmi", "tidak_jelas"}
)
_REQUIRED_FIELDS: frozenset[str] = frozenset(JOB_REQUIREMENT_FIELDS)


class GoldenLockError(RuntimeError):
    """Raised when GOLDEN.sha256 is missing, malformed, or mismatched."""


class GoldenValidationError(ValueError):
    """Raised when a golden JSONL file fails schema or semantic validation."""


class LabelValue(BaseModel):
    """Ground-truth label for a single extraction field."""

    model_config = ConfigDict(extra="forbid")

    value: Any = None
    status: FieldStatus

    @model_validator(mode="after")
    def _check_status_consistency(self) -> LabelValue:
        if self.status == "tidak_disebutkan" and self.value is not None:
            raise ValueError(
                "status 'tidak_disebutkan' wajib memiliki value null"
            )
        if self.status == "ditemukan" and self.value is None:
            raise ValueError(
                "status 'ditemukan' tidak boleh memiliki value null"
            )
        return self


def _validate_field_value(field: str, value: Any) -> None:
    """Validate field-specific value constraints matching schema/extraction.schema.json."""
    if value is None:
        return

    if field in _SCALAR_STRING_FIELDS:
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{field}: nilai harus string non-kosong")
        return

    if field in _LIST_STRING_FIELDS:
        if (
            not isinstance(value, list)
            or len(value) == 0
            or not all(isinstance(item, str) and item.strip() for item in value)
        ):
            raise ValueError(f"{field}: nilai harus daftar string non-kosong")
        return

    if field in _DATE_FIELDS:
        if not isinstance(value, str) or not _ISO_DATE_RE.match(value):
            raise ValueError(f"{field}: tanggal wajib format YYYY-MM-DD (bukan {value!r})")
        try:
            dt.date.fromisoformat(value)
        except ValueError as exc:
            raise ValueError(f"{field}: tanggal YYYY-MM-DD tidak valid ({value!r})") from exc
        return

    if field == "work_mode":
        if not isinstance(value, str) or value not in _WORK_MODES:
            allowed = ", ".join(sorted(_WORK_MODES))
            raise ValueError(f"work_mode: nilai harus salah satu dari ({allowed}), bukan {value!r}")
        return

    if field == "program_type":
        if not isinstance(value, str) or value not in _PROGRAM_TYPES:
            allowed = ", ".join(sorted(_PROGRAM_TYPES))
            raise ValueError(
                f"program_type: nilai harus salah satu dari ({allowed}), bukan {value!r}"
            )
        return

    if field == "min_gpa":
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError(f"min_gpa: harus angka 0.0..4.0, bukan {value!r}")
        if not (0.0 <= float(value) <= 4.0):
            raise ValueError(f"min_gpa: harus antara 0.0 dan 4.0, bukan {value!r}")
        return

    if field == "duration_months":
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError(f"duration_months: harus angka > 0, bukan {value!r}")
        if float(value) <= 0.0:
            raise ValueError(f"duration_months: harus > 0, bukan {value!r}")
        return

    if field == "min_semester":
        if value == "akhir":
            return
        if isinstance(value, bool) or not isinstance(value, int):
            raise ValueError(f"min_semester: harus integer 1..14 atau 'akhir', bukan {value!r}")
        if not (1 <= value <= 14):
            raise ValueError(f"min_semester: harus antara 1 dan 14, bukan {value!r}")
        return

    raise ValueError(f"bidang tidak dikenal: {field}")


class GoldenExample(BaseModel):
    """One labeled posting in eval/golden/golden.jsonl or smoke.jsonl."""

    model_config = ConfigDict(extra="forbid")

    id: str
    source_ref: str
    org: str
    lang: GoldenLang
    format: GoldenFormat
    text: str
    labels: dict[str, LabelValue]

    @model_validator(mode="after")
    def _validate_record(self) -> GoldenExample:
        if not self.id or not _ID_RE.match(self.id):
            raise ValueError(f"id tidak valid: {self.id!r}")
        if not self.source_ref.strip():
            raise ValueError("source_ref tidak boleh kosong")
        if not self.org.strip():
            raise ValueError("org tidak boleh kosong")
        if len(self.text.strip()) < 20:
            raise ValueError("text minimal 20 karakter")

        keys = set(self.labels.keys())
        unknown = sorted(keys - _REQUIRED_FIELDS)
        if unknown:
            raise ValueError(f"bidang label tidak dikenal: {', '.join(unknown)}")
        missing = sorted(_REQUIRED_FIELDS - keys)
        if missing:
            raise ValueError(f"bidang label wajib tidak lengkap: {', '.join(missing)}")

        for field_name in JOB_REQUIREMENT_FIELDS:
            entry = self.labels[field_name]
            _validate_field_value(field_name, entry.value)
        return self


def compute_sha256(path: Path) -> str:
    """Return lowercase hexadecimal SHA-256 digest of the exact file bytes."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify_lockfile(lockfile_path: Path = DEFAULT_LOCKFILE_PATH) -> dict[str, str]:
    """Verify every `<sha256>  <filename>` entry in GOLDEN.sha256.

    Raises GoldenLockError if the lockfile is missing, empty, malformed,
    references a missing file, or any file hash mismatches.
    """
    if not lockfile_path.exists():
        raise GoldenLockError(f"berkas kunci tidak ditemukan: {lockfile_path}")

    raw_lines = lockfile_path.read_text(encoding="utf-8").splitlines()
    entries: dict[str, str] = {}
    base_dir = lockfile_path.parent

    for lineno, line in enumerate(raw_lines, start=1):
        if not line.strip() or line.startswith("#"):
            continue
        match = _SHA256_LINE_RE.match(line)
        if not match:
            raise GoldenLockError(
                f"{lockfile_path.name}:{lineno}: format baris SHA-256 tidak valid"
            )
        expected_hash, rel_name = match.group(1), match.group(2)
        if rel_name in entries:
            raise GoldenLockError(
                f"{lockfile_path.name}:{lineno}: entri duplikat untuk {rel_name}"
            )
        target_path = base_dir / rel_name
        if not target_path.exists():
            raise GoldenLockError(
                f"{lockfile_path.name}:{lineno}: berkas tidak ditemukan ({rel_name})"
            )
        actual_hash = compute_sha256(target_path)
        if actual_hash != expected_hash:
            raise GoldenLockError(
                f"{rel_name}: hash tidak cocok "
                f"(diharapkan {expected_hash[:12]}..., aktual {actual_hash[:12]}...)"
            )
        entries[rel_name] = expected_hash

    if not entries:
        raise GoldenLockError(f"berkas kunci kosong: {lockfile_path}")
    return entries


def _validate_against_json_schema(
    raw: Any,
    validator: jsonschema.Draft202012Validator,
    source_name: str,
    lineno: int,
) -> None:
    errors = list(validator.iter_errors(raw))
    if errors:
        first = errors[0]
        location = ".".join(str(part) for part in first.absolute_path) or "<root>"
        raise GoldenValidationError(
            f"{source_name}:{lineno} ({location}): gagal validasi skema: {first.message}"
        )


def load_golden_set(
    path: Path = DEFAULT_GOLDEN_PATH,
    *,
    lockfile: Path | None = None,
    verify_hash: bool = True,
    schema_path: Path | None = DEFAULT_SCHEMA_PATH,
) -> list[GoldenExample]:
    """Load and strictly validate a golden JSONL file.

    When `verify_hash=True`, verifies the lockfile (`lockfile` or
    `path.parent / "GOLDEN.sha256"`) and ensures `path.name` is locked.
    """
    if not path.exists():
        raise GoldenValidationError(f"berkas golden set tidak ditemukan: {path}")

    if verify_hash:
        effective_lock = lockfile if lockfile is not None else path.parent / "GOLDEN.sha256"
        locked_files = verify_lockfile(effective_lock)
        if path.name not in locked_files:
            raise GoldenLockError(
                f"{path.name} tidak terdaftar di berkas kunci {effective_lock.name}"
            )

    schema_validator: jsonschema.Draft202012Validator | None = None
    if schema_path is not None and schema_path.exists():
        schema = json.loads(schema_path.read_text(encoding="utf-8"))
        schema_validator = jsonschema.Draft202012Validator(schema)

    examples: list[GoldenExample] = []
    seen_ids: set[str] = set()

    for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        try:
            raw = json.loads(line)
        except json.JSONDecodeError as exc:
            raise GoldenValidationError(
                f"{path.name}:{lineno}: JSON tidak valid: {exc.msg}"
            ) from exc

        # Run Pydantic validation first so field-specific error messages stay descriptive
        try:
            example = GoldenExample.model_validate(raw)
        except ValidationError as exc:
            raise GoldenValidationError(f"{path.name}:{lineno}: {exc}") from exc

        if schema_validator is not None:
            _validate_against_json_schema(raw, schema_validator, path.name, lineno)

        if example.id in seen_ids:
            raise GoldenValidationError(
                f"{path.name}:{lineno}: id duplikat ({example.id})"
            )
        seen_ids.add(example.id)
        examples.append(example)

    if not examples:
        raise GoldenValidationError(f"{path.name}: berkas golden set kosong")

    return examples


def check_org_disjoint(
    split_a: Iterable[GoldenExample],
    split_b: Iterable[GoldenExample],
) -> list[str]:
    """Return sorted list of normalized org names appearing in both splits (docs/09 §3)."""
    orgs_a = {item.org.strip().casefold() for item in split_a}
    orgs_b = {item.org.strip().casefold() for item in split_b}
    return sorted(orgs_a & orgs_b)


def write_lockfile(
    files: Iterable[Path],
    lockfile_path: Path = DEFAULT_LOCKFILE_PATH,
) -> dict[str, str]:
    """Write LF-terminated `<sha256>  <filename>` entries (use only with ADR)."""
    entries: dict[str, str] = {}
    lines: list[str] = []
    for file_path in sorted(files, key=lambda p: p.name):
        digest = compute_sha256(file_path)
        entries[file_path.name] = digest
        lines.append(f"{digest}  {file_path.name}")
    lockfile_path.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    return entries


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Validasi integritas dan skema golden set INTERNSYNC (docs/09 §3)."
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verifikasi GOLDEN.sha256 dan validasi golden.jsonl serta smoke.jsonl.",
    )
    parser.add_argument(
        "--write-lock",
        action="store_true",
        help="Tulis ulang GOLDEN.sha256 untuk golden.jsonl & smoke.jsonl (hanya dengan ADR).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    if args.write_lock:
        entries = write_lockfile(
            [DEFAULT_GOLDEN_PATH, DEFAULT_SMOKE_PATH],
            DEFAULT_LOCKFILE_PATH,
        )
        for name, digest in entries.items():
            print(f"{digest}  {name}")
        return 0

    # Default or --check: verify lockfile + both sets
    try:
        locked = verify_lockfile(DEFAULT_LOCKFILE_PATH)
        golden = load_golden_set(DEFAULT_GOLDEN_PATH, lockfile=DEFAULT_LOCKFILE_PATH)
        smoke = load_golden_set(DEFAULT_SMOKE_PATH, lockfile=DEFAULT_LOCKFILE_PATH)
    except (GoldenLockError, GoldenValidationError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    print(
        f"OK: {len(locked)} berkas terkunci di {DEFAULT_LOCKFILE_PATH.name}; "
        f"golden={len(golden)} baris, smoke={len(smoke)} baris."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

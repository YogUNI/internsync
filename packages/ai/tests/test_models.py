"""JSON Schema conformance tests for the extraction models (docs/10 0.4)."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator
from pydantic import ValidationError

from internsync_ai.models import (
    JOB_REQUIREMENT_FIELDS,
    Evidence,
    Field,
    JobRequirements,
    empty_requirements,
)

SCHEMA_PATH = Path(__file__).resolve().parents[3] / "schema" / "extraction.schema.json"


@pytest.fixture(scope="module")
def validator() -> Draft202012Validator:
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    return Draft202012Validator(schema)


def test_field_list_matches_schema() -> None:
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    assert list(schema["properties"]) == list(JOB_REQUIREMENT_FIELDS)
    assert len(JOB_REQUIREMENT_FIELDS) == 17


def test_empty_requirements_validate_against_schema(
    validator: Draft202012Validator,
) -> None:
    dumped = empty_requirements().model_dump(mode="json")
    errors = list(validator.iter_errors(dumped))
    assert errors == []
    for field_name in JOB_REQUIREMENT_FIELDS:
        assert dumped[field_name]["status"] == "tidak_disebutkan"
        assert dumped[field_name]["value"] is None
        assert dumped[field_name]["evidence"] == []


def test_populated_requirements_validate_against_schema(
    validator: Draft202012Validator,
) -> None:
    requirements = JobRequirements(
        position=Field(
            value="PR Intern",
            status="ditemukan",
            confidence=0.97,
            evidence=[Evidence(quote="PR Intern", start=0, end=9)],
        ),
        min_semester=Field(
            value=5,
            status="ditemukan",
            confidence=0.95,
            evidence=[Evidence(quote="semester 5 ke atas", start=41, end=59)],
        ),
        work_mode=Field(value="hybrid", status="ditemukan", confidence=0.9),
        required_skills=Field(
            value=["canva", "copywriting"], status="ditemukan", confidence=0.8
        ),
        program_type=Field(value="wajib_kuliah", status="ambigu", confidence=0.5),
        deadline=Field(value="2026-11-20", status="ditemukan", confidence=0.9),
    )
    errors = list(validator.iter_errors(requirements.model_dump(mode="json")))
    assert errors == []


def test_min_semester_accepts_akhir() -> None:
    requirements = JobRequirements(
        min_semester=Field(value="akhir", status="ditemukan", confidence=0.9)
    )
    assert requirements.min_semester.value == "akhir"


def test_invalid_status_and_enum_are_rejected() -> None:
    with pytest.raises(ValidationError):
        Field(value="x", status="ditebak")  # type: ignore[arg-type]
    with pytest.raises(ValidationError):
        JobRequirements(work_mode=Field(value="luar_jaringan"))  # type: ignore[arg-type]


def test_confidence_is_bounded() -> None:
    with pytest.raises(ValidationError):
        Field(value="x", status="ditemukan", confidence=1.5)


def test_evidence_rejects_empty_quote_and_reversed_offsets() -> None:
    with pytest.raises(ValidationError):
        Evidence(quote="   ")
    with pytest.raises(ValidationError):
        Evidence(quote="semester 5", start=10, end=10)
    with pytest.raises(ValidationError):
        Evidence(quote="semester 5", start=12, end=4)


def test_empty_requirements_instances_are_independent() -> None:
    first = empty_requirements()
    second = empty_requirements()
    first.required_skills.evidence.append(Evidence(quote="x"))

    assert second.required_skills.evidence == []
    assert first.position is not second.position


def test_json_round_trip_keeps_all_fields_and_schema(
    validator: Draft202012Validator,
) -> None:
    original = JobRequirements(
        position=Field(value="PR Intern", status="ditemukan", confidence=0.9),
        required_documents=Field(
            value=["cv", "portofolio"],
            status="ditemukan",
            confidence=0.85,
            evidence=[Evidence(quote="CV dan portofolio", start=0, end=17)],
        ),
    )
    payload = original.model_dump_json()
    dumped = json.loads(payload)

    assert list(dumped) == list(JOB_REQUIREMENT_FIELDS)
    assert list(validator.iter_errors(dumped)) == []
    assert JobRequirements.model_validate_json(payload) == original

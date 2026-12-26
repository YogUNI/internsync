"""Domain models for the extraction result (schema/extraction.schema.json)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, model_validator
from pydantic import Field as PydanticField

FieldStatus = Literal["ditemukan", "tidak_disebutkan", "ambigu"]
WorkMode = Literal["onsite", "hybrid", "remote"]
ProgramType = Literal["mandiri", "wajib_kuliah", "program_resmi", "tidak_jelas"]
SemesterValue = int | Literal["akhir"]


class Evidence(BaseModel):
    """Exact quote from the source text; offsets are optional."""

    model_config = ConfigDict(extra="forbid")

    quote: str
    start: int | None = PydanticField(default=None, ge=0)
    end: int | None = PydanticField(default=None, ge=0)

    @model_validator(mode="after")
    def _check_quote_and_offsets(self) -> Evidence:
        if not self.quote.strip():
            raise ValueError("quote tidak boleh kosong")
        if (
            self.start is not None
            and self.end is not None
            and self.end <= self.start
        ):
            raise ValueError("end harus lebih besar dari start")
        return self


class Field[T](BaseModel):
    """One extracted field with its status, confidence and supporting quotes."""

    model_config = ConfigDict(extra="forbid")

    value: T | None = None
    status: FieldStatus = "tidak_disebutkan"
    confidence: float = PydanticField(default=1.0, ge=0.0, le=1.0)
    evidence: list[Evidence] = PydanticField(default_factory=list)


def missing_field() -> Field[Any]:
    """Return a field that is absent from the source text (never guessed)."""
    return Field(value=None, status="tidak_disebutkan", confidence=1.0, evidence=[])


class JobRequirements(BaseModel):
    """The 17 fields of schema/extraction.schema.json.

    Every field defaults to `tidak_disebutkan`; a missing field is never guessed.
    """

    model_config = ConfigDict(extra="forbid")

    position: Field[str] = PydanticField(default_factory=missing_field)
    company: Field[str] = PydanticField(default_factory=missing_field)
    field_area: Field[str] = PydanticField(default_factory=missing_field)
    location: Field[str] = PydanticField(default_factory=missing_field)
    work_mode: Field[WorkMode] = PydanticField(default_factory=missing_field)
    duration_months: Field[float] = PydanticField(default_factory=missing_field)
    start_date: Field[str] = PydanticField(default_factory=missing_field)
    deadline: Field[str] = PydanticField(default_factory=missing_field)
    min_semester: Field[SemesterValue] = PydanticField(default_factory=missing_field)
    accepted_majors: Field[list[str]] = PydanticField(default_factory=missing_field)
    min_gpa: Field[float] = PydanticField(default_factory=missing_field)
    required_documents: Field[list[str]] = PydanticField(default_factory=missing_field)
    required_skills: Field[list[str]] = PydanticField(default_factory=missing_field)
    preferred_skills: Field[list[str]] = PydanticField(default_factory=missing_field)
    program_type: Field[ProgramType] = PydanticField(default_factory=missing_field)
    benefits: Field[list[str]] = PydanticField(default_factory=missing_field)
    contact: Field[str] = PydanticField(default_factory=missing_field)


# Field order of the JSON Schema contract; used by tests and merge routines.
JOB_REQUIREMENT_FIELDS: tuple[str, ...] = tuple(JobRequirements.model_fields)


def empty_requirements() -> JobRequirements:
    """All 17 fields present with status `tidak_disebutkan`."""
    return JobRequirements()

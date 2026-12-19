"""Tests for evidence verification (docs/03 §3.4)."""

from __future__ import annotations

from internsync_ai.models import Evidence, Field, empty_requirements
from internsync_ai.tier3_llm.verify import verify_evidence

TEXT = "Kandidat minimal semester 5 dengan IPK 3,00."


def test_exact_quote_is_kept() -> None:
    requirements = empty_requirements().model_copy(
        update={
            "min_semester": Field(
                value=5,
                status="ditemukan",
                confidence=0.9,
                evidence=[Evidence(quote="minimal semester 5")],
            )
        }
    )
    verified = verify_evidence(requirements, TEXT)
    assert verified.min_semester.value == 5
    assert verified.min_semester.evidence


def test_typo_quote_is_kept_by_fuzzy_match() -> None:
    requirements = empty_requirements().model_copy(
        update={
            "min_semester": Field(
                value=5,
                status="ditemukan",
                confidence=0.9,
                evidence=[Evidence(quote="minimal semster 5")],
            )
        }
    )
    verified = verify_evidence(requirements, TEXT)
    assert verified.min_semester.value == 5


def test_invented_quote_drops_the_field() -> None:
    requirements = empty_requirements().model_copy(
        update={
            "min_gpa": Field(
                value=3.5,
                status="ditemukan",
                confidence=0.9,
                evidence=[Evidence(quote="IPK minimal 3,50")],
            )
        }
    )
    verified = verify_evidence(requirements, TEXT)
    assert verified.min_gpa.value is None
    assert verified.min_gpa.status == "tidak_disebutkan"
    assert verified.min_gpa.confidence <= 0.2
    assert verified.min_gpa.evidence == []


def test_field_without_evidence_is_dropped() -> None:
    requirements = empty_requirements().model_copy(
        update={
            "company": Field(value="PT Contoh", status="ditemukan", confidence=0.9)
        }
    )
    verified = verify_evidence(requirements, TEXT)
    assert verified.company.status == "tidak_disebutkan"


def test_missing_fields_are_untouched() -> None:
    requirements = empty_requirements()
    verified = verify_evidence(requirements, TEXT)
    assert verified.model_dump() == requirements.model_dump()
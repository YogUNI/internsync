"""Tests for the deterministic hard checks (docs/10 4.2)."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Literal

from internsync_ai.eligibility import (
    Profile,
    check_documents,
    check_gpa,
    check_major,
    check_semester,
    hard_checks,
)
from internsync_ai.models import Evidence, Field, JobRequirements

FieldStatus = Literal["ditemukan", "tidak_disebutkan", "ambigu"]


def field(value: Any, quote: str | None = None, status: FieldStatus = "ditemukan") -> Field[Any]:
    evidence = [Evidence(quote=quote)] if quote else []
    return Field(value=value, status=status, confidence=0.9, evidence=evidence)


def req(**fields: Any) -> JobRequirements:
    return JobRequirements(**fields)


def profile(**kwargs: Any) -> Profile:
    return Profile(**kwargs)


# ---------------------------------------------------------------- semester


def test_semester_pass_keeps_quote() -> None:
    result = check_semester(
        profile(semester=6),
        req(min_semester=field(5, "minimal semester 5")),
    )
    assert result.status == "pass"
    assert result.reason_code == "semester_ok"
    assert result.requirement == "minimal semester 5"
    assert result.profile_value == "6"
    assert result.action_code is None


def test_semester_below_requirement_fails_with_action() -> None:
    result = check_semester(profile(semester=4), req(min_semester=field(5)))
    assert result.status == "fail"
    assert result.reason_code == "semester_low"
    assert result.action_code == "wait_semester"


def test_missing_semester_requirement_is_unknown() -> None:
    result = check_semester(profile(semester=6), req())
    assert result.status == "unknown"
    assert result.reason_code == "requirement_not_stated"


def test_missing_profile_semester_is_unknown_not_pass() -> None:
    result = check_semester(profile(), req(min_semester=field(5)))
    assert result.status == "unknown"
    assert result.reason_code == "profile_missing"
    assert result.action_code == "complete_profile"


def test_akhir_passes_for_final_year_statement() -> None:
    result = check_semester(
        profile(final_year=True), req(min_semester=field("akhir"))
    )
    assert result.status == "pass"
    assert result.reason_code == "semester_ok"


def test_akhir_passes_at_program_end_semester() -> None:
    result = check_semester(
        profile(semester=8, semester_akhir=8), req(min_semester=field("akhir"))
    )
    assert result.status == "pass"


def test_akhir_fails_before_final_semester() -> None:
    result = check_semester(
        profile(semester=7, semester_akhir=8), req(min_semester=field("akhir"))
    )
    assert result.status == "fail"
    assert result.reason_code == "semester_low"


def test_akhir_with_empty_profile_is_unknown() -> None:
    result = check_semester(profile(), req(min_semester=field("akhir")))
    assert result.status == "unknown"
    assert result.reason_code == "profile_missing"


def test_final_year_statement_counts_as_semester_number() -> None:
    result = check_semester(
        profile(final_year=True), req(min_semester=field(5))
    )
    assert result.status == "pass"
    assert result.profile_value == "8"


# ------------------------------------------------------------------- major


def test_major_alias_matches() -> None:
    result = check_major(
        profile(program_name="Sistem Informasi"),
        req(accepted_majors=field(["Teknik Informatika"], "Jurusan TI")),
    )
    assert result.status == "pass"
    assert result.reason_code == "major_ok"


def test_major_matches_through_same_group() -> None:
    result = check_major(
        profile(program_name="Manajemen"),
        req(accepted_majors=field(["Akuntansi"])),
    )
    assert result.status == "pass"


def test_two_accepted_majors_second_matches() -> None:
    result = check_major(
        profile(program_name="Ilmu Komunikasi"),
        req(accepted_majors=field(["Teknik Informatika", "Ilmu Komunikasi"])),
    )
    assert result.status == "pass"


def test_mixed_majors_do_not_match() -> None:
    result = check_major(
        profile(program_name="Ilmu Komunikasi"),
        req(accepted_majors=field(["Teknik Informatika"])),
    )
    assert result.status == "fail"
    assert result.reason_code == "major_mismatch"
    assert result.action_code == "choose_other_posting"


def test_major_unknown_profile_is_unknown() -> None:
    result = check_major(
        profile(), req(accepted_majors=field(["Ilmu Komunikasi"]))
    )
    assert result.status == "unknown"
    assert result.reason_code == "profile_missing"


def test_major_missing_requirement_is_unknown() -> None:
    result = check_major(profile(program_name="Manajemen"), req())
    assert result.status == "unknown"
    assert result.reason_code == "requirement_not_stated"


def test_unlisted_majors_compare_as_plain_text() -> None:
    same = check_major(
        profile(program_name="Antropologi"),
        req(accepted_majors=field(["antropologi"])),
    )
    assert same.status == "pass"
    other = check_major(
        profile(program_name="Antropologi"),
        req(accepted_majors=field(["Arkeologi"])),
    )
    assert other.status == "fail"


# --------------------------------------------------------------------- gpa


def test_gpa_pass_and_fail() -> None:
    ok = check_gpa(profile(gpa=3.4), req(min_gpa=field(3.0, "IPK minimal 3,00")))
    assert ok.status == "pass"
    assert ok.reason_code == "gpa_ok"
    assert ok.requirement == "IPK minimal 3,00"

    low = check_gpa(profile(gpa=2.75), req(min_gpa=field(3.0)))
    assert low.status == "fail"
    assert low.reason_code == "gpa_low"
    assert low.action_code == "consider_other_posting"


def test_gpa_missing_profile_is_unknown() -> None:
    result = check_gpa(profile(), req(min_gpa=field(3.0)))
    assert result.status == "unknown"
    assert result.reason_code == "profile_missing"


def test_gpa_without_a_valid_scale_is_unknown() -> None:
    result = check_gpa(profile(gpa=3.4), req(min_gpa=field(4.5)))
    assert result.status == "unknown"
    assert result.reason_code == "gpa_scale_unknown"


def test_gpa_missing_requirement_is_unknown() -> None:
    result = check_gpa(profile(gpa=3.4), req())
    assert result.status == "unknown"
    assert result.reason_code == "requirement_not_stated"


# --------------------------------------------------------------- documents


def test_documents_all_owned_pass() -> None:
    results = check_documents(
        profile(documents_owned=("cv", "portofolio")),
        req(required_documents=field(["CV", "portofolio"], "Dokumen: CV, portofolio")),
    )
    assert [r.criterion for r in results] == ["document:cv", "document:portofolio"]
    assert all(r.status == "pass" and r.reason_code == "doc_ok" for r in results)
    assert results[0].requirement == "Dokumen: CV, portofolio"


def test_missing_document_fails_with_its_action() -> None:
    results = check_documents(
        profile(documents_owned=("cv",)),
        req(required_documents=field(["CV", "portofolio", "transkrip"])),
    )
    by_doc = {r.criterion: r for r in results}
    assert by_doc["document:cv"].status == "pass"
    assert by_doc["document:portofolio"].status == "fail"
    assert by_doc["document:portofolio"].action_code == "make_portfolio"
    assert by_doc["document:transkrip"].action_code == "request_transcript"


def test_empty_document_list_means_explicitly_none() -> None:
    results = check_documents(
        profile(documents_owned=()),
        req(required_documents=field(["CV"])),
    )
    assert results[0].status == "fail"
    assert results[0].reason_code == "doc_missing"


def test_unfilled_documents_profile_is_unknown() -> None:
    results = check_documents(
        profile(documents_owned=None),
        req(required_documents=field(["CV", "portofolio"])),
    )
    assert [r.status for r in results] == ["unknown", "unknown"]
    assert all(r.action_code == "complete_profile" for r in results)


def test_documents_requirement_missing_is_one_unknown() -> None:
    results = check_documents(profile(documents_owned=("cv",)), req())
    assert len(results) == 1
    assert results[0].status == "unknown"
    assert results[0].reason_code == "requirement_not_stated"


def test_document_aliases_are_matched() -> None:
    results = check_documents(
        profile(documents_owned=("KHS",)),
        req(required_documents=field(["transkrip akademik"])),
    )
    assert results[0].criterion == "document:transkrip"
    assert results[0].status == "pass"


def test_required_documents_are_deduped() -> None:
    results = check_documents(
        profile(documents_owned=("cv",)),
        req(required_documents=field(["CV", "cv", "Curriculum Vitae"])),
    )
    assert len(results) == 1


def test_unknown_document_uses_generic_action() -> None:
    results = check_documents(
        profile(documents_owned=()),
        req(required_documents=field(["foto formal"])),
    )
    assert results[0].status == "fail"
    assert results[0].action_code == "prepare_document"


# --------------------------------------------------------------- aggregate


def test_hard_checks_order_and_count() -> None:
    results = hard_checks(
        profile(
            semester=6,
            gpa=3.5,
            program_name="Sistem Informasi",
            documents_owned=("cv",),
        ),
        req(
            min_semester=field(5),
            accepted_majors=field(["Teknik Informatika"]),
            min_gpa=field(3.0),
            required_documents=field(["cv", "portofolio"]),
        ),
    )
    assert [r.criterion for r in results] == [
        "min_semester",
        "accepted_majors",
        "min_gpa",
        "document:cv",
        "document:portofolio",
    ]
    assert all(r.kind == "hard" for r in results)


def test_eligibility_does_not_import_llm() -> None:
    root = Path(__file__).resolve().parents[1] / "src" / "internsync_ai" / "eligibility"
    for path in root.glob("*.py"):
        source = path.read_text(encoding="utf-8")
        assert "LLMClient" not in source
        assert "internsync_ai.llm" not in source
        assert "openai" not in source.lower()


def test_requirement_text_strips_leading_bullets_and_trailing_punctuation() -> None:
    sem = check_semester(
        profile(semester=4),
        req(min_semester=field(5, "- Minimal semester 5.")),
    )
    assert sem.requirement == "Minimal semester 5"

    gpa = check_gpa(
        profile(gpa=2.9),
        req(min_gpa=field(3.0, "• IPK minimal 3,00;")),
    )
    assert gpa.requirement == "IPK minimal 3,00"

    major = check_major(
        profile(program_name="Hukum"),
        req(accepted_majors=field(["Manajemen"], "1. Jurusan Manajemen atau Akuntansi.")),
    )
    assert major.requirement == "Jurusan Manajemen atau Akuntansi"
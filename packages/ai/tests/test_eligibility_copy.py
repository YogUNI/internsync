"""Tests for the Indonesian eligibility copy (docs/10 4.4)."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from internsync_ai.eligibility import (
    DOCUMENT_ACTIONS,
    Profile,
    action_text,
    criterion_label,
    evaluate,
    explain,
    known_codes,
    load_copy,
    overall_text,
    overall_title,
    reason_text,
    via_text,
)
from internsync_ai.eligibility.types import CriterionResult
from internsync_ai.models import Field, JobRequirements

REASONS = {
    "requirement_not_stated",
    "profile_missing",
    "semester_ok",
    "semester_low",
    "major_ok",
    "major_mismatch",
    "gpa_scale_unknown",
    "gpa_ok",
    "gpa_low",
    "doc_ok",
    "doc_missing",
}
ACTIONS = {
    "complete_profile",
    "wait_semester",
    "choose_other_posting",
    "consider_other_posting",
    "make_cv",
    "make_portfolio",
    "request_transcript",
    "write_cover_letter",
    "request_recommendation",
    "write_motivation_letter",
    "prepare_ktm",
    "prepare_certificate",
    "prepare_document",
} | set(DOCUMENT_ACTIONS.values())


def test_copy_covers_every_code_the_engine_can_emit() -> None:
    codes = known_codes()
    assert not REASONS - codes["reasons"]
    assert not ACTIONS - codes["actions"]
    assert not {"layak", "perlu_verifikasi", "belum_layak"} - codes["overall"]
    assert {"layak", "perlu_verifikasi", "belum_layak"} <= codes["overall_title"]
    assert not {"exact", "alias", "embedding", "interest", "none"} - set(load_copy()["via"])


def test_overall_titles_are_short_banner_headers() -> None:
    assert overall_title("layak") == "Kamu memenuhi syarat"
    assert overall_title("perlu_verifikasi") == "Hampir memenuhi"
    assert overall_title("belum_layak") == "Belum memenuhi"
    assert overall_title("asing") == ""


def test_no_empty_templates() -> None:
    data = load_copy()
    for section in ("overall", "criteria", "documents", "reasons", "actions", "via"):
        for key, value in data[section].items():
            assert str(value).strip(), f"{section}.{key} kosong"


def test_reason_text_formats_profile_and_requirement() -> None:
    text = reason_text(
        "semester_ok", profile="6", requirement="minimal semester 5"
    )
    assert text == "Kamu semester 6, syaratnya minimal semester 5."


def test_missing_placeholders_become_dash() -> None:
    assert reason_text("gpa_low") == "IPK kamu —, syaratnya —."


def test_unknown_reason_returns_empty_string() -> None:
    assert reason_text("tidak_ada") == ""


def test_action_and_overall_text() -> None:
    assert action_text("make_portfolio") == "Susun portofolio dari karya terbaikmu."
    assert action_text(None) is None
    assert action_text("tidak_ada") is None
    assert overall_text("layak").startswith("Kamu memenuhi")
    assert overall_text("perlu_verifikasi").startswith("Ada syarat")
    assert overall_text("belum_layak").startswith("Ada syarat yang belum")


def test_via_text() -> None:
    assert via_text("exact") == "Cocok persis"
    assert via_text("embedding") == "Mirip makna"
    assert via_text("asing") == ""


def test_criterion_labels() -> None:
    assert criterion_label("min_semester") == "Semester minimum"
    assert criterion_label("accepted_majors") == "Jurusan"
    assert criterion_label("min_gpa") == "IPK minimum"
    assert criterion_label("document:portofolio") == "Portofolio"
    assert criterion_label("document:motivation_letter") == "Surat motivasi"
    assert criterion_label("document:lain") == "Lain"


def test_explain_bundles_label_reason_action() -> None:
    result = CriterionResult(
        "document:portofolio",
        "fail",
        "doc_missing",
        requirement="Dokumen: CV, portofolio",
        action_code="make_portfolio",
    )
    described = explain(result)
    assert described["criterion"] == "Portofolio"
    assert described["reason"] == "Dokumen ini belum kamu tandai sebagai milikmu."
    assert described["action"] == "Susun portofolio dari karya terbaikmu."


def test_evaluate_results_have_copy_for_every_criterion() -> None:
    profile = Profile(
        semester=4,
        gpa=2.8,
        program_name="Ilmu Komunikasi",
        documents_owned=("cv",),
    )
    posting = JobRequirements(
        min_semester=Field(value=5, status="ditemukan", confidence=0.9),
        accepted_majors=Field(value=["Teknik Informatika"], status="ditemukan"),
        min_gpa=Field(value=3.0, status="ditemukan"),
        required_documents=Field(value=["CV", "portofolio"], status="ditemukan"),
    )
    result = evaluate(profile, posting)
    codes = known_codes()
    for criterion in result.criteria:
        assert criterion.reason_code in codes["reasons"]
        if criterion.action_code:
            assert criterion.action_code in codes["actions"]
        described = explain(criterion)
        assert described["criterion"]
        assert described["reason"]


def test_invalid_copy_file_is_rejected(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / "eligibility.json").write_text(
        json.dumps({"reasons": {}}), encoding="utf-8"
    )
    monkeypatch.setenv("INTERNSYNC_COPY_DIR", str(tmp_path))
    from internsync_ai.eligibility import copy as copy_module

    copy_module.reset_cache()
    with pytest.raises(ValueError):
        copy_module.load_copy()
    copy_module.reset_cache()
    monkeypatch.delenv("INTERNSYNC_COPY_DIR")


def test_evidence_quotes_fill_the_requirement_placeholder() -> None:
    result = CriterionResult(
        "min_gpa",
        "fail",
        "gpa_low",
        requirement="IPK minimal 3,00",
        profile_value="2,75",
    )
    assert explain(result)["reason"] == "IPK kamu 2,75, syaratnya IPK minimal 3,00."
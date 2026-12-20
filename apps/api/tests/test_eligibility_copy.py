"""The API shares the eligibility copy with the web app (docs/10 4.4)."""

from __future__ import annotations

from internsync_ai.eligibility import (
    explain,
    known_codes,
    overall_text,
    reason_text,
)
from internsync_ai.eligibility.types import CriterionResult


def test_copy_is_available_to_the_api() -> None:
    codes = known_codes()
    assert "semester_ok" in codes["reasons"]
    assert "make_portfolio" in codes["actions"]
    assert {"layak", "perlu_verifikasi", "belum_layak"} <= codes["overall"]


def test_api_renders_indonesian_reason_and_action() -> None:
    result = CriterionResult(
        "min_gpa",
        "fail",
        "gpa_low",
        requirement="IPK minimal 3,00",
        profile_value="2,75",
        action_code="consider_other_posting",
    )
    described = explain(result)
    assert described["reason"] == "IPK kamu 2,75, syaratnya IPK minimal 3,00."
    assert described["action"] == "Pertimbangkan lowongan dengan syarat IPK yang lebih rendah."
    assert overall_text("belum_layak").startswith("Ada syarat yang belum")
    assert reason_text("doc_ok") == "Dokumen ini sudah kamu tandai sebagai milikmu."
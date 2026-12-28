"""Deterministic hard checks (docs/03 §4, docs/10 4.2).

Pure functions: no I/O, no LLM. Missing requirement or missing profile data is
`unknown` — the engine never guesses a pass.
"""

from __future__ import annotations

import re
from typing import Any

from internsync_ai.models import Field, JobRequirements
from internsync_ai.normalize.documents import normalize_document
from internsync_ai.normalize.text import fold
from internsync_ai.skills.taxonomy import canonical_major, same_group

from .types import CriterionResult, Profile

DOCUMENT_ACTIONS: dict[str, str] = {
    "cv": "make_cv",
    "portofolio": "make_portfolio",
    "transkrip": "request_transcript",
    "surat_pengantar": "write_cover_letter",
    "surat_rekomendasi": "request_recommendation",
    "motivation_letter": "write_motivation_letter",
    "ktm": "prepare_ktm",
    "sertifikat": "prepare_certificate",
}


_LEADING_BULLET = re.compile(r"^\s*(?:[-*•·–—]+|\d+[.)])\s*")
_WHITESPACE = re.compile(r"\s+")


def _clean_requirement_quote(raw: str) -> str:
    cleaned = _WHITESPACE.sub(" ", raw).strip()
    cleaned = _LEADING_BULLET.sub("", cleaned).strip()
    return cleaned.rstrip(" .;,:")


def _requirement_text(field: Field[Any]) -> str:
    for evidence in field.evidence:
        cleaned = _clean_requirement_quote(evidence.quote)
        if cleaned:
            return cleaned
    if field.value is None:
        return ""
    if isinstance(field.value, list):
        return ", ".join(str(item) for item in field.value)
    return str(field.value)


def _stated(field: Field[Any]) -> bool:
    return field.status == "ditemukan" and field.value is not None


def _semester_value(profile: Profile) -> int | None:
    if profile.semester is not None:
        return profile.semester
    if profile.final_year:
        return profile.semester_akhir
    return None


def check_semester(profile: Profile, req: JobRequirements) -> CriterionResult:
    field = req.min_semester
    requirement = _requirement_text(field)
    semester = _semester_value(profile)
    profile_value = str(semester) if semester is not None else ""

    if field.status == "ambigu":
        return CriterionResult(
            "min_semester",
            "unknown",
            "requirement_ambiguous",
            requirement,
            profile_value,
        )
    if not _stated(field):
        return CriterionResult(
            "min_semester",
            "unknown",
            "requirement_not_stated",
            requirement,
            profile_value,
        )
    if semester is None:
        return CriterionResult(
            "min_semester",
            "unknown",
            "profile_missing",
            requirement,
            profile_value,
            "complete_profile",
        )

    if field.value == "akhir":
        passed = profile.final_year or semester >= profile.semester_akhir
    else:
        passed = semester >= int(str(field.value))

    if passed:
        return CriterionResult(
            "min_semester", "pass", "semester_ok", requirement, profile_value
        )
    return CriterionResult(
        "min_semester",
        "fail",
        "semester_low",
        requirement,
        profile_value,
        "wait_semester",
    )


def _major_matches(profile_major: str, accepted: str) -> bool:
    profile_key = canonical_major(profile_major)
    accepted_key = canonical_major(accepted)
    if profile_key is not None and accepted_key is not None:
        if profile_key == accepted_key:
            return True
        return same_group(profile_major, accepted)
    return fold(profile_major).strip() == fold(accepted).strip()


def check_major(profile: Profile, req: JobRequirements) -> CriterionResult:
    field = req.accepted_majors
    requirement = _requirement_text(field)
    profile_value = profile.program_name or ""

    if field.status == "ambigu":
        return CriterionResult(
            "accepted_majors",
            "unknown",
            "requirement_ambiguous",
            requirement,
            profile_value,
        )
    if not _stated(field) or not isinstance(field.value, list) or not field.value:
        return CriterionResult(
            "accepted_majors",
            "unknown",
            "requirement_not_stated",
            requirement,
            profile_value,
        )
    if not profile.program_name:
        return CriterionResult(
            "accepted_majors",
            "unknown",
            "profile_missing",
            requirement,
            profile_value,
            "complete_profile",
        )

    if any(_major_matches(profile.program_name, str(item)) for item in field.value):
        return CriterionResult(
            "accepted_majors", "pass", "major_ok", requirement, profile_value
        )
    return CriterionResult(
        "accepted_majors",
        "fail",
        "major_mismatch",
        requirement,
        profile_value,
        "choose_other_posting",
    )


def check_gpa(profile: Profile, req: JobRequirements) -> CriterionResult:
    field = req.min_gpa
    requirement = _requirement_text(field)
    profile_value = "" if profile.gpa is None else f"{profile.gpa:g}"

    if field.status == "ambigu":
        if not isinstance(field.value, (int, float)) or field.value < 0 or field.value > 4:
            return CriterionResult(
                "min_gpa",
                "unknown",
                "gpa_scale_unknown",
                requirement,
                profile_value,
            )
        return CriterionResult(
            "min_gpa",
            "unknown",
            "requirement_ambiguous",
            requirement,
            profile_value,
        )
    if not _stated(field):
        return CriterionResult(
            "min_gpa",
            "unknown",
            "requirement_not_stated",
            requirement,
            profile_value,
        )
    if not isinstance(field.value, (int, float)) or field.value < 0 or field.value > 4:
        return CriterionResult(
            "min_gpa",
            "unknown",
            "gpa_scale_unknown",
            requirement,
            profile_value,
        )
    if profile.gpa is None:
        return CriterionResult(
            "min_gpa",
            "unknown",
            "profile_missing",
            requirement,
            profile_value,
            "complete_profile",
        )

    if profile.gpa >= float(field.value):
        return CriterionResult("min_gpa", "pass", "gpa_ok", requirement, profile_value)
    return CriterionResult(
        "min_gpa",
        "fail",
        "gpa_low",
        requirement,
        profile_value,
        "consider_other_posting",
    )


def _document_key(value: str) -> str:
    return normalize_document(value) or fold(value).strip()


def check_documents(profile: Profile, req: JobRequirements) -> list[CriterionResult]:
    """One criterion per required document (`document:<tipe>`)."""
    field = req.required_documents
    requirement = _requirement_text(field)

    if not _stated(field) or not isinstance(field.value, list) or not field.value:
        return [
            CriterionResult(
                "document",
                "unknown",
                "requirement_not_stated",
                requirement,
                "",
            )
        ]

    required: list[str] = []
    for item in field.value:
        key = _document_key(str(item))
        if key and key not in required:
            required.append(key)

    if profile.documents_owned is None:
        return [
            CriterionResult(
                f"document:{doc}",
                "unknown",
                "profile_missing",
                requirement,
                "",
                "complete_profile",
            )
            for doc in required
        ]

    owned = {_document_key(item) for item in profile.documents_owned}
    results: list[CriterionResult] = []
    for doc in required:
        if doc in owned:
            results.append(
                CriterionResult(
                    f"document:{doc}",
                    "pass",
                    "doc_ok",
                    requirement,
                    doc,
                )
            )
        else:
            results.append(
                CriterionResult(
                    f"document:{doc}",
                    "fail",
                    "doc_missing",
                    requirement,
                    "",
                    DOCUMENT_ACTIONS.get(doc, "prepare_document"),
                )
            )
    return results


def hard_checks(profile: Profile, req: JobRequirements) -> list[CriterionResult]:
    """All hard criteria in display order (semester, major, GPA, documents)."""
    return [
        check_semester(profile, req),
        check_major(profile, req),
        check_gpa(profile, req),
        *check_documents(profile, req),
    ]
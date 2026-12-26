"""Eligibility service: load profile + posting, run the engine, record the run."""

from __future__ import annotations

import uuid
from dataclasses import asdict
from typing import Any

from internsync_ai.eligibility import EligibilityResult, Profile, evaluate
from internsync_ai.eligibility.weights import Weights, load_weights
from internsync_ai.models import JobRequirements
from pydantic import ValidationError

from app.db import SupabaseAdmin
from app.errors import ProblemError


def profile_from_row(row: dict[str, Any] | None) -> Profile:
    """Map a `profiles` row to the engine's profile; no name or university."""
    if row is None:
        return Profile()

    documents = row.get("documents_owned")
    documents_owned: tuple[str, ...] | None
    if isinstance(documents, list):
        documents_owned = tuple(str(item) for item in documents)
    else:
        documents_owned = None

    skills = row.get("skills")
    interests = row.get("interests")
    gpa = row.get("gpa")
    semester = row.get("semester")

    return Profile(
        semester=int(semester) if semester is not None else None,
        final_year=bool(row.get("final_year", False)),
        gpa=float(gpa) if gpa is not None else None,
        program_name=str(row["program_name"]) if row.get("program_name") else None,
        documents_owned=documents_owned,
        skills=tuple(str(item) for item in skills) if isinstance(skills, list) else (),
        interests=(
            tuple(str(item) for item in interests)
            if isinstance(interests, list)
            else ()
        ),
    )


def profile_snapshot(profile: Profile) -> dict[str, Any]:
    """What we store in `eligibility_runs.profile_snapshot` (no personal data)."""
    return {
        "semester": profile.semester,
        "semester_akhir": profile.semester_akhir,
        "final_year": profile.final_year,
        "gpa": profile.gpa,
        "program_name": profile.program_name,
        "documents_owned": list(profile.documents_owned or []),
        "skills": list(profile.skills),
        "interests": list(profile.interests),
    }


def result_payload(result: EligibilityResult) -> dict[str, Any]:
    return {
        "overall": result.overall,
        "skill_score": result.skill_score,
        "engine_version": result.engine_version,
        "criteria": [asdict(criterion) for criterion in result.criteria],
        "skill_breakdown": [asdict(item) for item in result.skill_breakdown],
    }


class EligibilityService:
    def __init__(
        self,
        *,
        admin: SupabaseAdmin | None,
        weights: Weights | None = None,
    ) -> None:
        self._admin = admin
        self._weights = weights

    async def run(
        self, posting_id: uuid.UUID, user_id: uuid.UUID
    ) -> dict[str, Any]:
        if self._admin is None:
            raise ProblemError(
                503, "internal_error", "Service unavailable", "Penyimpanan belum siap."
            )

        posting = await self._admin.select_one(
            "postings",
            params={"id": f"eq.{posting_id}", "user_id": f"eq.{user_id}"},
        )
        if posting is None:
            raise ProblemError(404, "not_found", "Not found", "Lowongan tidak ditemukan.")

        try:
            requirements = JobRequirements.model_validate(posting.get("requirements"))
        except ValidationError as exc:
            raise ProblemError(
                422,
                "validation_error",
                "Validation error",
                "Syarat lowongan tidak valid.",
            ) from exc

        profile_row = await self._admin.select_one(
            "profiles", params={"user_id": f"eq.{user_id}"}
        )
        profile = profile_from_row(profile_row)
        weights = self._weights if self._weights is not None else load_weights()
        result = evaluate(profile, requirements, weights)
        payload = result_payload(result)

        rows = await self._admin.insert(
            "eligibility_runs",
            [
                {
                    "user_id": str(user_id),
                    "posting_id": str(posting_id),
                    "profile_snapshot": profile_snapshot(profile),
                    "result": payload,
                    "engine_version": result.engine_version,
                }
            ],
        )
        return {"run_id": rows[0]["id"], "posting_id": str(posting_id), **payload}
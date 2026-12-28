"""Extraction confirmation: corrections → postings in one transaction (docs/10 3.9)."""

from __future__ import annotations

import uuid
from datetime import date
from typing import Any

from internsync_ai.models import JOB_REQUIREMENT_FIELDS, Field, JobRequirements
from internsync_ai.preprocess.hash import text_hash as compute_text_hash
from pydantic import ValidationError

from app.db import SupabaseAdmin, SupabaseError
from app.errors import ProblemError
from app.guest_ticket import GuestTickets
from app.schemas.extraction import ConfirmRequest, Correction, GuestConfirmRequest

STORED_TEXT_CONSENT = "store_posting_text"
DATE_FIELDS = ("deadline", "start_date")


def apply_corrections(
    result: dict[str, Any], corrections: list[Correction]
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Apply user edits to the extracted fields and return an audit trail.

    A corrected field is user-confirmed: status `ditemukan` (or `tidak_disebutkan`
    when cleared), confidence 1.0, and the old evidence is dropped because it
    quoted the old value.
    """
    try:
        requirements = JobRequirements.model_validate(result)
    except ValidationError as exc:
        raise ProblemError(
            422, "validation_error", "Validation error", "Hasil ekstraksi tidak valid."
        ) from exc

    audit: list[dict[str, Any]] = []
    for correction in corrections:
        name = correction.field
        if name not in JOB_REQUIREMENT_FIELDS:
            raise ProblemError(
                422, "validation_error", "Validation error", f"Bidang tidak dikenal: {name}."
            )
        old_value = getattr(requirements, name).value
        value = correction.new_value

        if name in DATE_FIELDS and value is not None:
            if not isinstance(value, str):
                raise ProblemError(
                    422, "validation_error", "Validation error", f"{name} harus YYYY-MM-DD."
                )
            try:
                date.fromisoformat(value)
            except ValueError as exc:
                raise ProblemError(
                    422, "validation_error", "Validation error", f"{name} harus YYYY-MM-DD."
                ) from exc

        confirmed = Field[Any](
            value=value,
            status="ditemukan" if value is not None else "tidak_disebutkan",
            confidence=1.0,
            evidence=[],
        )
        candidate = requirements.model_copy(update={name: confirmed})
        try:
            requirements = JobRequirements.model_validate(
                candidate.model_dump(mode="json")
            )
        except ValidationError as exc:
            raise ProblemError(
                422,
                "validation_error",
                "Validation error",
                f"Nilai tidak valid untuk bidang {name}.",
            ) from exc

        audit.append({"field": name, "old_value": old_value, "new_value": value})

    return requirements.model_dump(mode="json"), audit


def _value(result: dict[str, Any], name: str) -> Any:
    field = result.get(name)
    if isinstance(field, dict):
        return field.get("value")
    return None


def _as_text(value: Any) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def _posting_deadline(result: dict[str, Any]) -> date | None:
    raw = _value(result, "deadline")
    if not isinstance(raw, str):
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError:
        return None


class ConfirmService:
    """Writes extraction confirmation rows through the `confirm_extraction` RPC."""

    def __init__(
        self, *, admin: SupabaseAdmin | None, tickets: GuestTickets | None
    ) -> None:
        self._admin = admin
        self._tickets = tickets

    def _require_admin(self) -> SupabaseAdmin:
        if self._admin is None:
            raise ProblemError(
                503, "internal_error", "Service unavailable", "Penyimpanan belum siap."
            )
        return self._admin

    async def confirm_user(
        self, extraction_id: uuid.UUID, user_id: uuid.UUID, request: ConfirmRequest
    ) -> uuid.UUID:
        admin = self._require_admin()
        stored = await admin.select_one(
            "extractions",
            params={"id": f"eq.{extraction_id}", "user_id": f"eq.{user_id}"},
        )
        if stored is None:
            raise ProblemError(404, "not_found", "Not found", "Ekstraksi tidak ditemukan.")
        if stored.get("status") == "confirmed":
            raise ProblemError(409, "conflict", "Conflict", "Ekstraksi sudah dikonfirmasi.")

        result, audit = apply_corrections(dict(stored.get("result") or {}), request.corrections)
        digest = str(stored.get("text_hash") or "")
        source_type = str(stored.get("source_type") or "text")
        source_text = await self._source_text(
            user_id, request.source_text, digest, source_type=source_type
        )

        return await self._persist(
            admin,
            user_id=user_id,
            extraction_id=extraction_id,
            result=result,
            audit=audit,
            request=request,
            source_text=source_text,
            doc_kind=str(stored.get("doc_kind") or "lowongan"),
            source_type=source_type,
            source_ref=stored.get("source_ref"),
            text_hash=digest,
            pipeline_version=str(stored.get("pipeline_version") or "0.1.0"),
        )

    async def confirm_guest(
        self, user_id: uuid.UUID, request: GuestConfirmRequest
    ) -> uuid.UUID:
        if self._tickets is None:
            raise ProblemError(
                503, "internal_error", "Service unavailable", "Tiket tamu belum siap."
            )
        admin = self._require_admin()
        payload = self._tickets.decode(request.ticket)

        raw_result = payload.get("result")
        if not isinstance(raw_result, dict):
            raise ProblemError(422, "validation_error", "Validation error", "Isi tiket kosong.")
        digest = str(payload.get("text_hash") or "")
        if not digest:
            raise ProblemError(
                422,
                "validation_error",
                "Validation error",
                "Tiket lama tanpa hash; ulangi ekstraksi sebelum menyimpan.",
            )

        result, audit = apply_corrections(raw_result, request.corrections)
        source_type = str(payload.get("source_type") or "text")
        source_text = await self._source_text(
            user_id, request.source_text, digest, source_type=source_type
        )

        return await self._persist(
            admin,
            user_id=user_id,
            extraction_id=None,
            result=result,
            audit=audit,
            request=request,
            source_text=source_text,
            doc_kind=str(payload.get("doc_kind") or "lowongan"),
            source_type=source_type,
            source_ref=payload.get("source_ref"),
            text_hash=digest,
            pipeline_version=str(payload.get("pipeline_version") or "0.1.0"),
        )

    async def _source_text(
        self,
        user_id: uuid.UUID,
        provided: str | None,
        expected_hash: str,
        *,
        source_type: str = "text",
    ) -> str | None:
        """Store raw text only with consent and only if it matches the extraction.

        Poster (`source_type="image"`) hashes binary image bytes, not text, so any
        client-supplied `source_text` is safely ignored instead of failing with 422.
        """
        if source_type == "image" or provided is None or not provided.strip():
            return None
        if compute_text_hash(provided) != expected_hash:
            raise ProblemError(
                422,
                "validation_error",
                "Validation error",
                "source_text tidak cocok dengan teks yang diekstrak.",
            )
        if not await self._consent_granted(user_id, STORED_TEXT_CONSENT):
            return None
        return provided

    async def _consent_granted(self, user_id: uuid.UUID, purpose: str) -> bool:
        admin = self._require_admin()
        row = await admin.select_one(
            "consents",
            params={
                "user_id": f"eq.{user_id}",
                "purpose": f"eq.{purpose}",
                "order": "created_at.desc",
            },
        )
        return bool(row and row.get("granted"))

    async def _persist(
        self,
        admin: SupabaseAdmin,
        *,
        user_id: uuid.UUID,
        extraction_id: uuid.UUID | None,
        result: dict[str, Any],
        audit: list[dict[str, Any]],
        request: ConfirmRequest,
        source_text: str | None,
        doc_kind: str,
        source_type: str,
        source_ref: Any,
        text_hash: str,
        pipeline_version: str,
    ) -> uuid.UUID:
        deadline = _posting_deadline(result)
        params: dict[str, Any] = {
            "p_user_id": str(user_id),
            "p_extraction_id": str(extraction_id) if extraction_id else None,
            "p_result": result,
            "p_corrections": audit,
            "p_title": _as_text(_value(result, "position")),
            "p_company": _as_text(_value(result, "company")),
            "p_job_type": request.job_type,
            "p_deadline": deadline.isoformat() if deadline else None,
            "p_source_text": source_text,
            "p_doc_kind": doc_kind,
            "p_source_type": source_type,
            "p_source_ref": source_ref,
            "p_text_hash": text_hash,
            "p_pipeline_version": pipeline_version,
        }
        try:
            posting_id = await admin.rpc("confirm_extraction", params)
        except SupabaseError as exc:
            raise _map_rpc_error(str(exc)) from exc
        return uuid.UUID(str(posting_id))


def _map_rpc_error(message: str) -> ProblemError:
    if "already_confirmed" in message:
        return ProblemError(409, "conflict", "Conflict", "Ekstraksi sudah dikonfirmasi.")
    if "not_found" in message:
        return ProblemError(404, "not_found", "Not found", "Ekstraksi tidak ditemukan.")
    if "missing_" in message or "invalid_" in message:
        return ProblemError(
            422, "validation_error", "Validation error", "Data konfirmasi tidak lengkap."
        )
    return ProblemError(503, "internal_error", "Service unavailable", "Konfirmasi gagal disimpan.")
"""Request and response models for the extraction endpoints (docs/05 §2)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

MAX_TEXT_CHARS = 30_000
MAX_IMAGE_BYTES = 5 * 1024 * 1024
# Base64 expands 3 bytes -> 4 chars (+ small padding margin).
MAX_IMAGE_BASE64_CHARS = 7_000_000


class ExtractionRequest(BaseModel):
    doc_kind: Literal["lowongan", "panduan"] = "lowongan"
    source_type: Literal["text", "url", "image"] = "text"
    text: str = ""
    url: str | None = None
    image_path: str | None = None
    image_base64: str | None = None
    image_mime: Literal["image/png", "image/jpeg", "image/webp"] | None = None
    save: bool = True

    @field_validator("text")
    @classmethod
    def _length(cls, value: str) -> str:
        if len(value) > MAX_TEXT_CHARS:
            raise ValueError("teks melebihi 30.000 karakter")
        return value

    @field_validator("image_base64")
    @classmethod
    def _image_length(cls, value: str | None) -> str | None:
        if value is not None and len(value) > MAX_IMAGE_BASE64_CHARS:
            raise ValueError("ukuran poster melebihi batas 5 MB")
        return value


class ExtractionAccepted(BaseModel):
    id: uuid.UUID
    status: Literal["queued", "running", "needs_review", "confirmed", "failed"]
    pipeline_version: str
    cost_usd: float = 0.0
    latency_ms: int | None = None
    result: dict[str, Any] | None = None
    # Sementara khusus source_type="url" agar klien bisa menyorot bukti & mengirim
    # source_text sah saat konfirmasi; tidak ditulis ke DB sebelum konfirmasi.
    extracted_text: str | None = None


class ExtractionRef(BaseModel):
    """Same shape, but for a guest: a signed ticket instead of a database id."""

    ticket: str
    status: Literal["needs_review"] = "needs_review"
    pipeline_version: str
    cost_usd: float = 0.0
    latency_ms: int | None = None
    result: dict[str, Any] | None = None
    guest_remaining: int | None = None
    extracted_text: str | None = None


class ExtractionStored(BaseModel):
    id: UUID
    user_id: UUID | None
    doc_kind: str
    source_type: str
    source_ref: str | None
    text_hash: str
    status: str
    pipeline_version: str
    result: dict[str, Any] | None
    cost_usd: float
    latency_ms: int | None
    error_code: str | None
    created_at: datetime


class ExtractionDetail(BaseModel):
    extraction: ExtractionStored
    eligibility_allowed: bool = Field(
        default=False, description="True hanya bila status sudah `confirmed`."
    )
    posting_id: UUID | None = Field(
        default=None,
        description="ID lowongan pada tabel postings bila ekstraksi sudah `confirmed`.",
    )


JobType = Literal["mandiri", "wajib_kuliah", "program_resmi", "tidak_jelas"]


class Correction(BaseModel):
    field: str = Field(min_length=1)
    new_value: Any = None


class ConfirmRequest(BaseModel):
    corrections: list[Correction] = Field(default_factory=list, max_length=17)
    job_type: JobType = "tidak_jelas"
    # Opsional: hanya disimpan ke postings.source_text bila consent
    # `store_posting_text` aktif dan hash-nya cocok dengan teks yang diekstrak.
    source_text: str | None = Field(default=None, max_length=MAX_TEXT_CHARS)
    # Opsional (opt-in, default mati): bagikan ringkasan lowongan publik (0 PII)
    # ke katalog `opportunity_feed` untuk Eksplor Magang (ADR 0016 / G2.1).
    share_to_community: bool = False


class GuestConfirmRequest(ConfirmRequest):
    ticket: str = Field(min_length=10)


class ManualConfirmRequest(ConfirmRequest):
    """Authenticated manual entry from Lembar Bedah fallback (no JWT ticket required)."""

    doc_kind: Literal["lowongan"] = "lowongan"


class ConfirmResponse(BaseModel):
    posting_id: UUID
    shared_to_community: bool = False
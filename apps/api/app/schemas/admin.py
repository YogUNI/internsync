"""Pydantic schemas for internal INTERNSYNC team admin endpoints (ADR 0019 / docs/21)."""

from __future__ import annotations

import re
import uuid
from datetime import date, datetime
from typing import Any, Literal
from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator, model_validator

OpportunityDomain = Literal[
    "teknologi",
    "data",
    "desain",
    "pemasaran",
    "keuangan",
    "sdm",
    "bisnis",
    "hukum",
    "teknik",
    "lainnya",
]

OpportunityWorkMode = Literal["remote", "hybrid", "onsite", "tidak_disebutkan"]
OpportunityProgramType = Literal[
    "mandiri", "wajib_kuliah", "program_resmi", "tidak_jelas"
]
OpportunitySourceType = Literal["curated", "community_optin", "google_cse"]

_SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def _validate_http_url(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Tautan sumber harus berupa URL http:// atau https:// yang valid.")
    return cleaned


def _clean_string_list(values: list[str] | None, *, max_items: int = 20) -> list[str]:
    if not values:
        return []
    out: list[str] = []
    seen: set[str] = set()
    for raw in values:
        item = raw.strip()
        if not item:
            continue
        key = item.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(item[:80])
        if len(out) >= max_items:
            break
    return out


class OpportunityCreateRequest(BaseModel):
    slug: str | None = Field(default=None, max_length=120)
    title: str = Field(min_length=2, max_length=180)
    company: str = Field(min_length=2, max_length=160)
    domain: OpportunityDomain = "lainnya"
    location: str = Field(default="Indonesia", min_length=2, max_length=120)
    work_mode: OpportunityWorkMode = "tidak_disebutkan"
    program_type: OpportunityProgramType = "mandiri"
    min_semester: int | None = Field(default=None, ge=1, le=14)
    min_gpa: float | None = Field(default=None, ge=0.0, le=4.0)
    duration_months: float | None = Field(default=None, gt=0.0, le=24.0)
    majors: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    required_documents: list[str] = Field(default_factory=lambda: ["cv"])
    deadline: date | None = None
    source_platform: str = Field(default="Portal Resmi", min_length=2, max_length=80)
    source_url: str | None = Field(default=None, max_length=500)
    source_type: OpportunitySourceType = "curated"
    description: str = Field(min_length=10, max_length=4000)
    is_active: bool = True

    @field_validator("title", "company", "location", "source_platform", "description")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Bidang ini tidak boleh kosong.")
        return cleaned

    @field_validator("slug")
    @classmethod
    def _validate_slug(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if not cleaned:
            return None
        if not _SLUG_RE.match(cleaned):
            raise ValueError("Slug hanya boleh huruf kecil, angka, dan tanda hubung (-).")
        return cleaned

    @field_validator("source_url")
    @classmethod
    def _check_url(cls, value: str | None) -> str | None:
        return _validate_http_url(value)

    @field_validator("majors", "skills", "required_documents")
    @classmethod
    def _clean_lists(cls, value: list[str]) -> list[str]:
        return _clean_string_list(value)


class OpportunityUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=180)
    company: str | None = Field(default=None, min_length=2, max_length=160)
    domain: OpportunityDomain | None = None
    location: str | None = Field(default=None, min_length=2, max_length=120)
    work_mode: OpportunityWorkMode | None = None
    program_type: OpportunityProgramType | None = None
    min_semester: int | None = Field(default=None, ge=1, le=14)
    min_gpa: float | None = Field(default=None, ge=0.0, le=4.0)
    duration_months: float | None = Field(default=None, gt=0.0, le=24.0)
    majors: list[str] | None = None
    skills: list[str] | None = None
    required_documents: list[str] | None = None
    deadline: date | None = None
    source_platform: str | None = Field(default=None, min_length=2, max_length=80)
    source_url: str | None = Field(default=None, max_length=500)
    source_type: OpportunitySourceType | None = None
    description: str | None = Field(default=None, min_length=10, max_length=4000)
    is_active: bool | None = None

    @field_validator("title", "company", "location", "source_platform", "description")
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Bidang ini tidak boleh kosong.")
        return cleaned

    @field_validator("source_url")
    @classmethod
    def _check_url(cls, value: str | None) -> str | None:
        return _validate_http_url(value)

    @field_validator("majors", "skills", "required_documents")
    @classmethod
    def _clean_optional_lists(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return _clean_string_list(value)


class OpportunityDraftRequest(BaseModel):
    text: str = Field(default="", max_length=20000)
    source_url: str | None = Field(default=None, max_length=500)

    @field_validator("source_url")
    @classmethod
    def _check_url(cls, value: str | None) -> str | None:
        return _validate_http_url(value)

    @model_validator(mode="after")
    def _require_text_or_url(self) -> OpportunityDraftRequest:
        if not self.text.strip() and not self.source_url:
            raise ValueError("Isi teks lowongan atau tautan publik terlebih dahulu.")
        return self


class OpportunityLinkCheckRequest(BaseModel):
    opportunity_ids: list[uuid.UUID] | None = Field(default=None, max_length=25)
    limit: int = Field(default=20, ge=1, le=25)


class OpportunityBulkImportRequest(BaseModel):
    items: list[dict[str, Any]] = Field(min_length=1, max_length=100)
    dry_run: bool = False
    skip_duplicates: bool = True


AnnouncementTone = Literal["info", "warn"]


def _validate_cta_href(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if (
        cleaned.startswith("/")
        and not cleaned.startswith("//")
        and "\\" not in cleaned
        and not any(ord(ch) < 32 or ord(ch) == 127 for ch in cleaned)
    ):
        return cleaned
    parsed = urlparse(cleaned)
    if parsed.scheme in {"http", "https"} and parsed.netloc:
        return cleaned
    raise ValueError(
        "Tautan tombol harus berupa rute internal (/lowongan) atau URL http(s):// yang valid."
    )


class AnnouncementCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    body: str = Field(min_length=5, max_length=320)
    tone: AnnouncementTone = "info"
    cta_label: str | None = Field(default=None, max_length=40)
    cta_href: str | None = Field(default=None, max_length=300)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_active: bool = True

    @field_validator("title", "body")
    @classmethod
    def _strip_req_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Bidang ini tidak boleh kosong.")
        return cleaned

    @field_validator("cta_label")
    @classmethod
    def _strip_cta_label(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if len(cleaned) < 2:
            raise ValueError("Label tombol minimal 2 karakter.")
        return cleaned

    @field_validator("cta_href")
    @classmethod
    def _check_cta_href(cls, value: str | None) -> str | None:
        return _validate_cta_href(value)

    @model_validator(mode="after")
    def _check_window(self) -> AnnouncementCreateRequest:
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("Waktu berakhir harus lebih lambat dari waktu mulai.")
        return self


class AnnouncementUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=120)
    body: str | None = Field(default=None, min_length=5, max_length=320)
    tone: AnnouncementTone | None = None
    cta_label: str | None = Field(default=None, max_length=40)
    cta_href: str | None = Field(default=None, max_length=300)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_active: bool | None = None

    @field_validator("title", "body")
    @classmethod
    def _strip_opt_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Bidang ini tidak boleh kosong.")
        return cleaned

    @field_validator("cta_label")
    @classmethod
    def _strip_opt_cta_label(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if len(cleaned) < 2:
            raise ValueError("Label tombol minimal 2 karakter.")
        return cleaned

    @field_validator("cta_href")
    @classmethod
    def _check_opt_cta_href(cls, value: str | None) -> str | None:
        return _validate_cta_href(value)

    @model_validator(mode="after")
    def _check_opt_window(self) -> AnnouncementUpdateRequest:
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("Waktu berakhir harus lebih lambat dari waktu mulai.")
        return self


class AdminTeamRevokeRequest(BaseModel):
    user_id: uuid.UUID

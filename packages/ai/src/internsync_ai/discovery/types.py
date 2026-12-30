"""Typed data models for deterministic internship discovery & matching (ADR 0016)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from typing import Literal

MatchLabel = Literal["sangat_cocok", "cocok", "perlu_siapkan", "jelajahi"]
MajorFit = Literal["exact", "group", "open", "mismatch", "unknown"]
ThresholdFit = Literal["ok", "below", "open", "unknown"]
RadarPlatform = Literal["instagram", "tiktok", "x", "linkedin", "glints", "dealls"]

VALID_DOMAINS: tuple[str, ...] = (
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
)

DOMAIN_LABELS: dict[str, str] = {
    "teknologi": "Teknologi & Software",
    "data": "Data & Analitik",
    "desain": "Desain & Kreatif",
    "pemasaran": "Pemasaran & Komunikasi",
    "keuangan": "Keuangan & Akuntansi",
    "sdm": "SDM & Psikologi",
    "bisnis": "Bisnis & Operasional",
    "hukum": "Hukum & Kepatuhan",
    "teknik": "Teknik & Rekayasa",
    "lainnya": "Lintas Bidang",
}


@dataclass(frozen=True)
class OpportunityRecord:
    """Normalized public opportunity item (0 PII)."""

    id: str
    slug: str
    title: str
    company: str
    domain: str
    location: str = "Indonesia"
    work_mode: str = "tidak_disebutkan"
    program_type: str = "mandiri"
    min_semester: int | None = None
    min_gpa: float | None = None
    duration_months: float | None = None
    majors: tuple[str, ...] = ()
    skills: tuple[str, ...] = ()
    required_documents: tuple[str, ...] = ("cv",)
    deadline: date | None = None
    source_platform: str = "INTERNSYNC"
    source_url: str | None = None
    source_type: str = "curated"
    description: str = ""


@dataclass(frozen=True)
class StudentDiscoveryProfile:
    """Non-PII academic snapshot used exclusively for local deterministic ranking."""

    program_name: str | None = None
    semester: int | None = None
    gpa: float | None = None
    interests: tuple[str, ...] = ()
    skills: tuple[str, ...] = ()
    documents_owned: tuple[str, ...] = ()
    final_year: bool = False

    @property
    def is_populated(self) -> bool:
        return bool(
            (self.program_name and self.program_name.strip())
            or self.semester is not None
            or self.gpa is not None
            or self.skills
            or self.interests
        )


@dataclass(frozen=True)
class MatchBreakdown:
    """Explainable deterministic match score (0-100) without any LLM."""

    score: int
    label: MatchLabel
    reasons: tuple[str, ...] = ()
    matched_skills: tuple[str, ...] = ()
    missing_skills: tuple[str, ...] = ()
    major_fit: MajorFit = "unknown"
    semester_fit: ThresholdFit = "unknown"
    gpa_fit: ThresholdFit = "unknown"


@dataclass(frozen=True)
class RankedOpportunity:
    opportunity: OpportunityRecord
    match: MatchBreakdown | None = None
    keyword_score: float = 0.0


@dataclass(frozen=True)
class RadarLink:
    """1-click external search shortcut generated deterministically without PII."""

    platform: RadarPlatform
    label: str
    query: str
    url: str
    extra_tags: tuple[str, ...] = field(default_factory=tuple)

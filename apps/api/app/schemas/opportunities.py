"""Response schemas for GET /v1/opportunities (ADR 0016 / G2.2)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

MatchLabelOut = Literal["sangat_cocok", "cocok", "perlu_siapkan", "jelajahi"]
MajorFitOut = Literal["exact", "group", "open", "mismatch", "unknown"]
ThresholdFitOut = Literal["ok", "below", "open", "unknown"]
SourceTypeOut = Literal["curated", "community_optin", "google_cse"]
RadarPlatformOut = Literal["instagram", "tiktok", "x", "linkedin", "glints", "dealls"]


class MatchBreakdownOut(BaseModel):
    score: int = Field(ge=0, le=100)
    label: MatchLabelOut
    reasons: list[str] = Field(default_factory=list)
    matched_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    major_fit: MajorFitOut = "unknown"
    semester_fit: ThresholdFitOut = "unknown"
    gpa_fit: ThresholdFitOut = "unknown"


class OpportunityItemOut(BaseModel):
    id: str
    slug: str
    title: str
    company: str
    domain: str
    location: str
    work_mode: str
    program_type: str
    min_semester: int | None = None
    min_gpa: float | None = None
    duration_months: float | None = None
    majors: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    required_documents: list[str] = Field(default_factory=list)
    deadline: str | None = None
    source_platform: str
    source_url: str | None = None
    source_type: SourceTypeOut
    description: str
    match: MatchBreakdownOut | None = None
    keyword_score: float = 0.0


class RadarLinkOut(BaseModel):
    platform: RadarPlatformOut
    label: str
    query: str
    url: str


class OpportunitiesResponse(BaseModel):
    items: list[OpportunityItemOut] = Field(default_factory=list)
    total: int = 0
    radar_links: list[RadarLinkOut] = Field(default_factory=list)
    sources_used: list[str] = Field(default_factory=list)
    google_cse_active: bool = False
    profile_applied: bool = False
    from_cache: bool = False

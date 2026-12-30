"""Deterministic profile-to-opportunity matching and keyword ranking (ADR 0016 / G2.2).

Strictly obeys Golden Rules #1 and #3: 0 LLM calls, 0 external network, 100% explainable.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from datetime import date

from internsync_ai.normalize.text import fold
from internsync_ai.skills.taxonomy import (
    canonical_major,
    canonical_skill,
    major_group,
    same_group,
)

from .types import (
    DOMAIN_LABELS,
    MajorFit,
    MatchBreakdown,
    MatchLabel,
    OpportunityRecord,
    RankedOpportunity,
    StudentDiscoveryProfile,
    ThresholdFit,
)

_TOKEN_RE = re.compile(r"[a-z0-9+#/.]+")

# Domain keywords used to align student interests with opportunity domain
_DOMAIN_HINTS: dict[str, tuple[str, ...]] = {
    "teknologi": (
        "software",
        "frontend",
        "backend",
        "fullstack",
        "web",
        "mobile",
        "developer",
        "programmer",
        "coding",
        "qa",
        "it",
        "cyber",
        "cloud",
        "teknologi",
    ),
    "data": (
        "data",
        "analyst",
        "analytics",
        "science",
        "machine learning",
        "ai",
        "statistika",
        "bi",
        "business intelligence",
    ),
    "desain": (
        "ui",
        "ux",
        "ui/ux",
        "desain",
        "design",
        "dkv",
        "grafis",
        "video",
        "motion",
        "kreatif",
        "illustrator",
        "figma",
    ),
    "pemasaran": (
        "marketing",
        "pemasaran",
        "social media",
        "sosmed",
        "media sosial",
        "content",
        "copywriting",
        "seo",
        "pr",
        "humas",
        "public relations",
        "komunikasi",
        "brand",
        "e-commerce",
    ),
    "keuangan": (
        "akuntansi",
        "accounting",
        "finance",
        "keuangan",
        "pajak",
        "tax",
        "audit",
        "perbankan",
        "bank",
    ),
    "sdm": ("hr", "hrd", "sdm", "human resources", "people", "rekrutmen", "psikologi", "talent"),
    "bisnis": (
        "bisnis",
        "business",
        "product",
        "project",
        "operasional",
        "operations",
        "supply chain",
        "sales",
        "manajemen",
    ),
    "hukum": ("hukum", "legal", "compliance", "kepatuhan", "kontrak"),
    "teknik": ("teknik", "engineering", "manufaktur", "industri", "energi", "mesin", "elektro"),
}

_QUERY_SYNONYMS: dict[str, tuple[str, ...]] = {
    "wfh": ("remote", "wfh"),
    "daring": ("remote", "daring"),
    "wfo": ("onsite", "wfo"),
    "uiux": ("ui/ux", "ui", "ux"),
    "sosmed": ("social", "media", "sosial"),
    "humas": ("public", "relations", "pr"),
    "ilkom": ("ilmu", "komunikasi"),
    "dkv": ("desain", "komunikasi", "visual"),
    "ti": ("teknik", "informatika"),
    "si": ("sistem", "informasi", "informatika"),
    "hr": ("human", "resources", "sdm"),
    "hrd": ("human", "resources", "sdm"),
    "fe": ("frontend", "react"),
    "be": ("backend", "api"),
    "da": ("data", "analyst"),
    "ds": ("data", "science"),
}

_STOP_QUERY_TOKENS = frozenset({"magang", "intern", "internship", "loker", "lowongan", "di", "dan"})


def _norm_set(values: Sequence[str], *, canonicalize_skill: bool = False) -> list[str]:
    seen: list[str] = []
    for raw in values:
        cleaned = fold(raw).strip()
        if not cleaned:
            continue
        key = canonical_skill(cleaned) if canonicalize_skill else cleaned
        final = key or cleaned
        if final not in seen:
            seen.append(final)
    return seen


def _major_score(
    opportunity: OpportunityRecord, profile: StudentDiscoveryProfile
) -> tuple[int, MajorFit, str | None]:
    if not opportunity.majors:
        return 22, "open", "Terbuka lintas jurusan"
    if not profile.program_name or not profile.program_name.strip():
        return 14, "unknown", None

    student_raw = fold(profile.program_name)
    student_canon = canonical_major(student_raw) or student_raw

    for opp_major in opportunity.majors:
        opp_raw = fold(opp_major)
        opp_canon = canonical_major(opp_raw) or opp_raw
        if student_canon == opp_canon or student_raw == opp_raw:
            return 30, "exact", "Jurusan cocok langsung"

    for opp_major in opportunity.majors:
        if same_group(student_raw, opp_major):
            return 23, "group", "Jurusan satu rumpun"

    # Secondary check: student's major group aligns directly with opportunity domain
    s_group = major_group(student_raw)
    if s_group and s_group == opportunity.domain:
        return 20, "group", "Sesuai rumpun bidang"

    return 4, "mismatch", None


def _skills_and_interest_score(
    opportunity: OpportunityRecord, profile: StudentDiscoveryProfile
) -> tuple[int, tuple[str, ...], tuple[str, ...], str | None]:
    opp_skills = _norm_set(opportunity.skills, canonicalize_skill=True)
    student_skills = _norm_set(profile.skills, canonicalize_skill=True)
    student_interests = _norm_set(profile.interests, canonicalize_skill=False)

    # Check domain alignment from student interests
    interest_bonus = 0
    domain_words = _DOMAIN_HINTS.get(opportunity.domain, ())
    opp_blob = fold(f"{opportunity.title} {opportunity.description} {opportunity.domain}")
    for intr in student_interests:
        if intr in opp_blob or any(w in intr or intr in w for w in domain_words):
            interest_bonus = 5
            break

    if not opp_skills:
        # Fallback when opportunity has no structured skills list (e.g. live CSE result)
        hits = [sk for sk in student_skills if sk in opp_blob]
        base = min(30, 16 + len(hits) * 5) + interest_bonus
        fallback_reason = (
            f"{len(hits)} keterampilanmu disebut di lowongan"
            if hits
            else ("Selaras dengan minatmu" if interest_bonus else None)
        )
        return min(35, base), tuple(hits[:6]), (), fallback_reason

    matched = [sk for sk in opp_skills if sk in student_skills]
    missing = [sk for sk in opp_skills if sk not in student_skills]
    ratio = len(matched) / len(opp_skills)
    pts = round(ratio * 30) + interest_bonus
    reason: str | None = None
    if matched:
        reason = f"{len(matched)}/{len(opp_skills)} keterampilan cocok"
    elif interest_bonus > 0:
        reason = f"Sesuai minat {DOMAIN_LABELS.get(opportunity.domain, opportunity.domain)}"
    return min(35, pts), tuple(matched), tuple(missing), reason


def _semester_score(
    opportunity: OpportunityRecord, profile: StudentDiscoveryProfile
) -> tuple[int, ThresholdFit, str | None]:
    if opportunity.min_semester is None:
        return 15, "open", None
    if profile.final_year:
        return 15, "ok", "Semester memenuhi syarat"
    if profile.semester is None:
        return 8, "unknown", None
    if profile.semester >= opportunity.min_semester:
        return 15, "ok", f"Semester {profile.semester} memenuhi"
    if profile.semester == opportunity.min_semester - 1:
        return 7, "below", None
    return 2, "below", None


def _gpa_score(
    opportunity: OpportunityRecord, profile: StudentDiscoveryProfile
) -> tuple[int, ThresholdFit, str | None]:
    if opportunity.min_gpa is None:
        return 10, "open", None
    if profile.gpa is None:
        return 5, "unknown", None
    if profile.gpa + 1e-6 >= opportunity.min_gpa:
        return 10, "ok", "IPK memenuhi syarat"
    if profile.gpa + 0.15 >= opportunity.min_gpa:
        return 5, "below", None
    return 1, "below", None


def _readiness_score(
    opportunity: OpportunityRecord,
    profile: StudentDiscoveryProfile,
    *,
    today: date,
) -> tuple[int, str | None]:
    req_docs = _norm_set(opportunity.required_documents)
    owned_docs = set(_norm_set(profile.documents_owned))
    if not req_docs:
        doc_pts = 6
    elif not owned_docs:
        doc_pts = 3
    else:
        matched_docs = sum(1 for d in req_docs if d in owned_docs)
        doc_pts = round((matched_docs / len(req_docs)) * 6)

    if opportunity.deadline is not None and opportunity.deadline < today:
        return max(0, doc_pts - 15), "Tenggat mungkin sudah lewat"
    return doc_pts + 4, None


def _label_for(score: int) -> MatchLabel:
    if score >= 78:
        return "sangat_cocok"
    if score >= 58:
        return "cocok"
    if score >= 38:
        return "perlu_siapkan"
    return "jelajahi"


def score_opportunity(
    opportunity: OpportunityRecord,
    profile: StudentDiscoveryProfile,
    *,
    today: date | None = None,
) -> MatchBreakdown:
    """Compute a 0-100 deterministic profile compatibility breakdown."""
    ref_today = today or date.today()
    major_pts, major_fit, major_reason = _major_score(opportunity, profile)
    skill_pts, matched_skills, missing_skills, skill_reason = _skills_and_interest_score(
        opportunity, profile
    )
    sem_pts, sem_fit, sem_reason = _semester_score(opportunity, profile)
    gpa_pts, gpa_fit, gpa_reason = _gpa_score(opportunity, profile)
    ready_pts, ready_reason = _readiness_score(opportunity, profile, today=ref_today)

    raw_total = major_pts + skill_pts + sem_pts + gpa_pts + ready_pts
    if opportunity.deadline is not None and opportunity.deadline < ref_today:
        raw_total = min(raw_total, 35)
    score = max(0, min(100, raw_total))

    reasons = [r for r in (ready_reason, major_reason, skill_reason, sem_reason, gpa_reason) if r]
    if not reasons:
        reasons = ["Eksplorasi lintas bidang yang bisa kamu pelajari"]

    return MatchBreakdown(
        score=score,
        label=_label_for(score),
        reasons=tuple(reasons[:3]),
        matched_skills=matched_skills,
        missing_skills=missing_skills,
        major_fit=major_fit,
        semester_fit=sem_fit,
        gpa_fit=gpa_fit,
    )


def _expand_query_tokens(query: str) -> list[str]:
    raw_tokens = _TOKEN_RE.findall(fold(query))
    meaningful = [t for t in raw_tokens if t not in _STOP_QUERY_TOKENS]
    tokens = meaningful or raw_tokens
    expanded: list[str] = []
    for tok in tokens:
        if tok not in expanded:
            expanded.append(tok)
        for syn in _QUERY_SYNONYMS.get(tok, ()):
            if syn not in expanded:
                expanded.append(syn)
    return expanded


def keyword_relevance(opportunity: OpportunityRecord, query: str) -> float:
    """Deterministic multi-field keyword relevance score (`0.0` when no token matches)."""
    cleaned = fold(query).strip()
    if not cleaned:
        return 0.0

    tokens = _expand_query_tokens(cleaned)
    if not tokens:
        return 0.0

    title = fold(opportunity.title)
    company = fold(opportunity.company)
    domain_blob = fold(f"{opportunity.domain} {DOMAIN_LABELS.get(opportunity.domain, '')}")
    majors_blob = fold(" ".join(opportunity.majors))
    skills_blob = fold(" ".join(opportunity.skills))
    loc_blob = fold(f"{opportunity.location} {opportunity.work_mode} {opportunity.source_platform}")
    desc_blob = fold(opportunity.description)

    score = 0.0
    if cleaned in title:
        score += 5.0
    elif cleaned in company:
        score += 3.5

    for tok in tokens:
        if tok in title:
            score += 3.0
        if tok in skills_blob or tok in majors_blob:
            score += 2.5
        if tok in company or tok in domain_blob:
            score += 2.0
        if tok in loc_blob:
            score += 1.5
        if tok in desc_blob:
            score += 1.0
    return round(score, 2)


def rank_opportunities(
    opportunities: Sequence[OpportunityRecord],
    *,
    profile: StudentDiscoveryProfile | None = None,
    query: str = "",
    domain: str | None = None,
    work_mode: str | None = None,
    source_type: str | None = None,
    today: date | None = None,
) -> list[RankedOpportunity]:
    """Filter and deterministically rank opportunities for a student or guest."""
    ref_today = today or date.today()
    clean_query = query.strip()
    clean_domain = fold(domain).strip() if domain else ""
    clean_mode = fold(work_mode).strip() if work_mode else ""
    clean_source = fold(source_type).strip() if source_type else ""
    use_profile = profile is not None and profile.is_populated

    ranked: list[RankedOpportunity] = []
    for opp in opportunities:
        if clean_domain and clean_domain != "all" and fold(opp.domain) != clean_domain:
            continue
        if clean_mode and clean_mode != "all" and fold(opp.work_mode) != clean_mode:
            continue
        if clean_source and clean_source != "all" and fold(opp.source_type) != clean_source:
            continue

        kw_score = keyword_relevance(opp, clean_query) if clean_query else 0.0
        if clean_query and kw_score <= 0.0:
            continue

        breakdown = (
            score_opportunity(opp, profile, today=ref_today)
            if use_profile and profile is not None
            else None
        )
        ranked.append(
            RankedOpportunity(
                opportunity=opp,
                match=breakdown,
                keyword_score=kw_score,
            )
        )

    source_priority = {"curated": 2, "community_optin": 1, "google_cse": 0}

    def _sort_key(item: RankedOpportunity) -> tuple[float, int, int, str]:
        match_score = item.match.score if item.match is not None else 0
        if clean_query:
            combined = item.keyword_score * 6.0 + (match_score * 0.4)
            return (
                -combined,
                -match_score,
                -source_priority.get(item.opportunity.source_type, 0),
                item.opportunity.slug,
            )
        return (
            -float(match_score),
            -source_priority.get(item.opportunity.source_type, 0),
            0 if item.opportunity.deadline is None else 1,
            item.opportunity.slug,
        )

    ranked.sort(key=_sort_key)
    return ranked

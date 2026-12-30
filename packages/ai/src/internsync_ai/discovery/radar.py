"""Smart Keyword Radar Links generator (ADR 0016 / G2.2).

Generates legal 1-click search links to Indonesian internship channels & social media
without scraping login-walls and without ever embedding student PII.
"""

from __future__ import annotations

from urllib.parse import quote_plus

from .types import DOMAIN_LABELS, RadarLink, StudentDiscoveryProfile

_DOMAIN_RADAR_KEYWORDS: dict[str, str] = {
    "teknologi": "software developer",
    "data": "data analyst",
    "desain": "ui ux design",
    "pemasaran": "digital marketing",
    "keuangan": "finance accounting",
    "sdm": "human resources",
    "bisnis": "business development",
    "hukum": "legal",
    "teknik": "engineering",
    "lainnya": "mahasiswa",
}


def _resolve_radar_keyword(
    *,
    query: str,
    profile: StudentDiscoveryProfile | None,
    domain: str | None,
) -> str:
    cleaned_q = " ".join(query.strip().split())
    if cleaned_q:
        return cleaned_q[:80]
    if domain and domain in _DOMAIN_RADAR_KEYWORDS:
        return _DOMAIN_RADAR_KEYWORDS[domain]
    if profile is not None:
        if profile.interests:
            first_interest = " ".join(profile.interests[0].strip().split())
            if first_interest:
                return first_interest[:60]
        if profile.program_name and profile.program_name.strip():
            return " ".join(profile.program_name.strip().split())[:60]
        if profile.skills:
            first_skill = " ".join(profile.skills[0].strip().split())
            if first_skill:
                return first_skill[:60]
    return "mahasiswa indonesia"


def build_smart_radar_links(
    *,
    query: str = "",
    profile: StudentDiscoveryProfile | None = None,
    domain: str | None = None,
    work_mode: str | None = None,
) -> list[RadarLink]:
    """Return 6 legal 1-click search shortcuts across social media and job portals."""
    keyword = _resolve_radar_keyword(query=query, profile=profile, domain=domain)
    mode_suffix = ""
    if work_mode in ("remote", "hybrid", "onsite"):
        mode_suffix = f" {work_mode}"

    has_intern_word = "magang" in keyword.lower() or "intern" in keyword.lower()
    base_term = keyword if has_intern_word else f"magang {keyword}"
    full_query = f"{base_term}{mode_suffix}".strip()
    portal_keyword = f"{keyword}{mode_suffix}".strip()

    tags: tuple[str, ...] = tuple(
        t
        for t in (
            DOMAIN_LABELS.get(domain, "") if domain else "",
            work_mode if work_mode in ("remote", "hybrid", "onsite") else "",
        )
        if t
    )

    ig_q = f'site:instagram.com "lowongan magang" {portal_keyword}'
    return [
        RadarLink(
            platform="glints",
            label="Cari di Glints Magang",
            query=portal_keyword,
            url=f"https://glints.com/id/lowongan-kerja?jobTypes=INTERNSHIP&keyword={quote_plus(portal_keyword)}",
            extra_tags=tags,
        ),
        RadarLink(
            platform="dealls",
            label="Cari di Dealls Magang",
            query=portal_keyword,
            url=f"https://dealls.com/loker?employmentTypes=internship&search={quote_plus(portal_keyword)}",
            extra_tags=tags,
        ),
        RadarLink(
            platform="linkedin",
            label="Cari di LinkedIn Jobs",
            query=full_query,
            url=f"https://www.linkedin.com/jobs/search/?keywords={quote_plus(full_query)}&location=Indonesia",
            extra_tags=tags,
        ),
        RadarLink(
            platform="instagram",
            label="Radar Postingan Instagram",
            query=full_query,
            url=f"https://www.google.com/search?q={quote_plus(ig_q)}",
            extra_tags=tags,
        ),
        RadarLink(
            platform="tiktok",
            label="Radar Video TikTok",
            query=f"lowongan {full_query}",
            url=f"https://www.tiktok.com/search?q={quote_plus('lowongan ' + full_query)}",
            extra_tags=tags,
        ),
        RadarLink(
            platform="x",
            label="Radar Loker X (Twitter)",
            query=f"lowongan {full_query}",
            url=f"https://x.com/search?q={quote_plus('lowongan ' + full_query)}&f=live",
            extra_tags=tags,
        ),
    ]

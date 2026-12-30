"""Unit tests for deterministic internship discovery, profile matching, and radar links (G2.2)."""

from __future__ import annotations

from datetime import date

from internsync_ai.discovery import (
    OpportunityRecord,
    StudentDiscoveryProfile,
    build_smart_radar_links,
    keyword_relevance,
    rank_opportunities,
    score_opportunity,
)


def _sample_opportunities() -> list[OpportunityRecord]:
    return [
        OpportunityRecord(
            id="1",
            slug="telkom-software-intern",
            title="Software Engineer Intern",
            company="PT Telkom Indonesia",
            domain="teknologi",
            location="Jakarta",
            work_mode="hybrid",
            min_semester=5,
            min_gpa=3.0,
            majors=("teknik informatika", "rekayasa perangkat lunak"),
            skills=("javascript", "react", "git", "rest api"),
            required_documents=("cv", "transkrip"),
            deadline=date(2027, 3, 1),
            source_platform="Magenta BUMN",
            source_url="https://magenta.bumn.go.id/",
            source_type="curated",
            description="Pengembangan aplikasi web React dan REST API.",
        ),
        OpportunityRecord(
            id="2",
            slug="paragon-marketing-intern",
            title="Digital Marketing Intern",
            company="ParagonCorp",
            domain="pemasaran",
            location="Jakarta Selatan",
            work_mode="remote",
            min_semester=5,
            min_gpa=3.0,
            majors=("ilmu komunikasi", "manajemen", "pemasaran"),
            skills=("digital marketing", "copywriting", "social media management", "canva"),
            required_documents=("cv", "portofolio"),
            deadline=date(2027, 3, 15),
            source_platform="Karir Resmi",
            source_url="https://career.paragon-innovation.com/",
            source_type="curated",
            description="Mengelola kampanye media sosial dan copywriting.",
        ),
        OpportunityRecord(
            id="3",
            slug="pwc-tax-intern",
            title="Tax & Accounting Intern",
            company="PwC Indonesia",
            domain="keuangan",
            location="Jakarta Selatan",
            work_mode="onsite",
            min_semester=6,
            min_gpa=3.2,
            majors=("akuntansi", "perpajakan"),
            skills=("akuntansi", "perpajakan", "excel"),
            required_documents=("cv", "transkrip"),
            deadline=date(2026, 1, 1),  # expired
            source_platform="Karir Resmi",
            source_url="https://www.pwc.com/id/en/careers.html",
            source_type="curated",
            description="Konsultasi perpajakan dan akuntansi korporasi.",
        ),
    ]


def test_score_opportunity_rewards_matching_major_skills_and_thresholds() -> None:
    opps = _sample_opportunities()
    cs_student = StudentDiscoveryProfile(
        program_name="Sistem Informasi",  # alias -> teknik informatika
        semester=6,
        gpa=3.55,
        interests=("software engineering",),
        skills=("react", "javascript", "git", "rest api"),
        documents_owned=("cv", "transkrip"),
    )

    tech_match = score_opportunity(opps[0], cs_student, today=date(2026, 12, 30))
    mkt_match = score_opportunity(opps[1], cs_student, today=date(2026, 12, 30))

    assert tech_match.score >= 90
    assert tech_match.label == "sangat_cocok"
    assert tech_match.major_fit == "exact"
    assert tech_match.semester_fit == "ok"
    assert tech_match.gpa_fit == "ok"
    assert set(tech_match.matched_skills) == {"javascript", "react", "git", "rest api"}
    assert tech_match.missing_skills == ()

    assert mkt_match.score < tech_match.score
    assert mkt_match.major_fit == "mismatch"


def test_score_opportunity_recognizes_same_major_group_and_non_it_student() -> None:
    opps = _sample_opportunities()
    pr_student = StudentDiscoveryProfile(
        program_name="Hubungan Internasional",  # same rumpun 'sosial' as ilmu komunikasi
        semester=5,
        gpa=3.15,
        interests=("pemasaran digital",),
        skills=("copywriting", "canva"),
        documents_owned=("cv",),
    )

    mkt_match = score_opportunity(opps[1], pr_student, today=date(2026, 12, 30))
    assert mkt_match.major_fit == "group"
    assert mkt_match.score >= 65
    assert mkt_match.label in ("cocok", "sangat_cocok")
    assert "copywriting" in mkt_match.matched_skills
    assert "digital marketing" in mkt_match.missing_skills


def test_expired_deadline_is_demoted_deterministically() -> None:
    opps = _sample_opportunities()
    acc_student = StudentDiscoveryProfile(
        program_name="Akuntansi",
        semester=7,
        gpa=3.70,
        skills=("akuntansi", "perpajakan", "excel"),
        documents_owned=("cv", "transkrip"),
    )

    expired_match = score_opportunity(opps[2], acc_student, today=date(2026, 12, 30))
    assert expired_match.score <= 35
    assert expired_match.label == "jelajahi"
    assert any("lewat" in r.lower() for r in expired_match.reasons)


def test_rank_opportunities_filters_by_keyword_synonyms_and_modes() -> None:
    opps = _sample_opportunities()
    # Synonym 'wfh' matches work_mode='remote'
    wfh_hits = rank_opportunities(opps, query="marketing wfh", today=date(2026, 12, 30))
    assert len(wfh_hits) == 1
    assert wfh_hits[0].opportunity.slug == "paragon-marketing-intern"
    assert wfh_hits[0].keyword_score > 0

    # Domain filter + work_mode filter
    tech_only = rank_opportunities(
        opps, domain="teknologi", work_mode="hybrid", today=date(2026, 12, 30)
    )
    assert [r.opportunity.slug for r in tech_only] == ["telkom-software-intern"]

    # Guest mode leaves match=None cleanly
    guest_all = rank_opportunities(opps, profile=None, today=date(2026, 12, 30))
    assert len(guest_all) == 3
    assert all(r.match is None for r in guest_all)


def test_keyword_relevance_is_zero_for_unrelated_terms() -> None:
    opps = _sample_opportunities()
    assert keyword_relevance(opps[0], "dokter hewan") == 0.0
    assert keyword_relevance(opps[0], "Telkom React") > 5.0


def test_build_smart_radar_links_generates_six_legal_urls_without_pii() -> None:
    profile = StudentDiscoveryProfile(
        program_name="Ilmu Komunikasi",
        semester=5,
        gpa=3.85,
        interests=("social media",),
        skills=("copywriting",),
    )
    links = build_smart_radar_links(
        query="",
        profile=profile,
        domain="pemasaran",
        work_mode="remote",
    )
    assert len(links) == 6
    platforms = {link.platform for link in links}
    assert platforms == {"glints", "dealls", "linkedin", "instagram", "tiktok", "x"}
    for link in links:
        assert link.url.startswith("https://")
        assert "3.85" not in link.url
        assert "remote" in link.url.lower()
        assert "marketing" in link.url.lower()

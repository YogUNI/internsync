"""Tier 1 extraction tests over 15 fixtures (docs/10 3.3)."""

from __future__ import annotations

from datetime import date

import pytest

from internsync_ai.models import JOB_REQUIREMENT_FIELDS
from internsync_ai.tier1_rules.rules import tier1, tier1_requirements
from tests.fixtures.regression_postings import REGRESSION_POSTINGS
from tests.fixtures.tier1_postings import POSTINGS

TODAY = date(2026, 12, 16)


@pytest.mark.parametrize("posting", POSTINGS, ids=[str(p["name"]) for p in POSTINGS])
def test_expected_fields(posting: dict[str, object]) -> None:
    text = str(posting["text"])
    fields = tier1(text, today=TODAY)

    for name, expected in dict(posting["expected"]).items():
        field = fields[name]
        assert field.value == expected, (posting["name"], name, field.value)
        assert field.status in ("ditemukan", "ambigu")
        assert field.evidence, (posting["name"], name)

    for name in posting.get("missing", []):
        field = fields[name]
        assert field.value is None, (posting["name"], name, field.value)
        assert field.status == "tidak_disebutkan"

    for name in posting.get("ambiguous", []):
        assert fields[name].status == "ambigu", (posting["name"], name)


@pytest.mark.parametrize("posting", POSTINGS, ids=[str(p["name"]) for p in POSTINGS])
def test_evidence_offsets_match_source(posting: dict[str, object]) -> None:
    text = str(posting["text"])
    fields = tier1(text, today=TODAY)

    assert list(fields) == list(JOB_REQUIREMENT_FIELDS)
    for name, field in fields.items():
        for evidence in field.evidence:
            assert evidence.start is not None and evidence.end is not None
            assert text[evidence.start : evidence.end] == evidence.quote, (
                posting["name"],
                name,
                evidence,
            )


def test_empty_text_returns_all_missing() -> None:
    requirements = tier1_requirements("", today=TODAY)
    for name in JOB_REQUIREMENT_FIELDS:
        field = getattr(requirements, name)
        assert field.value is None
        assert field.status == "tidak_disebutkan"
        assert field.evidence == []


def test_preferred_skills_not_mixed_into_required() -> None:
    text = "Menguasai Figma.\nDiutamakan Canva."
    fields = tier1(text, today=TODAY)
    assert fields["required_skills"].value == ["figma"]
    assert fields["preferred_skills"].value == ["canva"]


def test_company_falls_back_to_legal_name() -> None:
    text = "Kami PT Maju Bersama membuka magang."
    fields = tier1(text, today=TODAY)
    assert fields["company"].value == "PT Maju Bersama"


def test_ambiguous_deadline_is_flagged() -> None:
    fields = tier1("Batas akhir: 20 Des", today=TODAY)
    assert fields["deadline"].status == "ambigu"
    assert fields["deadline"].value == "2026-12-20"


def test_contact_trims_sentence_period_and_skills_ignore_major_names() -> None:
    text = (
        "Jurusan Desain Komunikasi Visual atau Ilmu Komunikasi; "
        "menguasai Figma (nilai tambah: Canva). "
        "Kirim ke karir@kreatifdigital.id."
    )
    fields = tier1(text, today=TODAY)
    assert fields["contact"].value == "karir@kreatifdigital.id"
    assert fields["required_skills"].value == ["figma"]
    assert fields["preferred_skills"].value == ["canva"]


def test_benefit_certificate_is_not_counted_as_required_document() -> None:
    text = (
        "Berkas & Benefit:\n"
        "- CV terbaru\n"
        "- Portofolio karya\n"
        "- Benefit: Uang saku bulanan & sertifikat magang\n"
    )
    fields = tier1(text, today=TODAY)
    assert fields["required_documents"].value == ["cv", "portofolio"]


def test_work_mode_online_registration_does_not_override_onsite() -> None:
    onsite_with_online_apply = (
        "Pendaftaran online melalui formulir website. "
        "Tahap wawancara online, penempatan WFO di kantor Jakarta."
    )
    fields = tier1(onsite_with_online_apply, today=TODAY)
    assert fields["work_mode"].value == "onsite"

    apply_only_online = "Pendaftaran online dibuka untuk semua mahasiswa. Seleksi online."
    fields_apply = tier1(apply_only_online, today=TODAY)
    assert fields_apply["work_mode"].status == "tidak_disebutkan"

    remote_work = "Sistem kerja: full online (magang secara online dari mana saja)."
    fields_remote = tier1(remote_work, today=TODAY)
    assert fields_remote["work_mode"].value == "remote"


def test_duration_excludes_age_and_experience_and_prefers_hinted_line() -> None:
    text = (
        "Syarat:\n"
        "- Usia maksimal 24 tahun\n"
        "- Pengalaman organisasi minimal 1 tahun\n"
        "- Evaluasi 1 bulan pertama\n"
        "- Durasi magang: 6 bulan\n"
    )
    fields = tier1(text, today=TODAY)
    assert fields["duration_months"].status == "ditemukan"
    assert fields["duration_months"].value == 6.0
    assert fields["duration_months"].confidence == 0.9

    noise_only = "Usia maksimal 25 tahun dengan pengalaman 2 tahun di organisasi kampus."
    fields_noise = tier1(noise_only, today=TODAY)
    assert fields_noise["duration_months"].status == "tidak_disebutkan"


def test_start_date_ignores_registration_open_phrase() -> None:
    text = (
        "Pendaftaran mulai dibuka 10 Januari 2027.\n"
        "Mulai magang: 1 Februari 2027."
    )
    fields = tier1(text, today=TODAY)
    assert fields["start_date"].value == "2027-02-01"


@pytest.mark.parametrize("posting", REGRESSION_POSTINGS, ids=lambda p: str(p["name"]))
def test_regression_postings_outside_golden(posting: dict[str, object]) -> None:
    text = str(posting["text"])
    fields = tier1(text, today=TODAY)

    for name, expected in dict(posting["expected"]).items():
        actual = fields[name]
        assert actual.status == "ditemukan", f"{name} should be ditemukan: {actual}"
        assert actual.value == expected, f"{name}: got {actual.value!r}, expected {expected!r}"
        assert actual.evidence, f"{name} must carry evidence"
        for ev in actual.evidence:
            assert ev.start is not None and ev.end is not None
            assert text[ev.start : ev.end] == ev.quote

    for name in posting.get("missing", []):
        assert fields[name].status == "tidak_disebutkan", f"{name} should stay tidak_disebutkan"

"""Regression tests for Audit Batch 3 AI pipeline, normalizers, eligibility, and plan fixes."""

from __future__ import annotations

from datetime import date

import pytest

from internsync_ai import pipeline
from internsync_ai.eligibility import Profile, evaluate
from internsync_ai.eligibility.hard import check_gpa
from internsync_ai.llm import FakeLLMClient, LLMResult
from internsync_ai.models import Evidence, Field, JobRequirements
from internsync_ai.normalize.documents import normalize_document
from internsync_ai.normalize.ipk import parse_min_gpa
from internsync_ai.normalize.semester import parse_min_semester
from internsync_ai.plan.generator import generate
from internsync_ai.plan.types import PlanPosting, PlanTask
from internsync_ai.preprocess.fetch_url import _looks_like_login
from internsync_ai.preprocess.pii import redact_pii
from internsync_ai.tier1_rules.rules import tier1_requirements
from internsync_ai.tier3_llm.verify import quote_is_supported


@pytest.mark.asyncio
async def test_pipeline_preserves_min_semester_akhir() -> None:
    """Batch 3 P0-08: min_semester='akhir' must never be wiped out by normalize_field."""
    text = (
        "Posisi: Data Analyst Intern\n"
        "Perusahaan: PT Nusantara Digital\n"
        "Syarat: Mahasiswa tingkat akhir jurusan Statistika.\n"
    )
    res = await pipeline.run(text)
    assert res.requirements.min_semester.status == "ditemukan"
    assert res.requirements.min_semester.value == "akhir"
    assert res.pipeline_version.startswith("r1+ner:none+llm:none+p:")


@pytest.mark.asyncio
async def test_pipeline_redacts_pii_before_tier3_llm_while_keeping_tier1_contact() -> None:
    """Batch 3 P0-09: email/phone/NIM/NIK must be redacted before Tier 3 LLM sees the text."""
    text = (
        "Lowongan Magang UI/UX Designer di PT Karya Anak Bangsa.\n"
        "Hubungi hr@karyabangsa.id atau 0812-3456-7890.\n"
        "Contoh NIM: 2023123456 dan NIK 3171012345678901.\n"
    )
    fake = FakeLLMClient(
        [
            LLMResult(
                text='{"position":{"value":"UI/UX Designer","status":"ditemukan","confidence":0.95,'
                '"evidence":[{"quote":"UI/UX Designer"}]}}',
                model="gemini-3.5-flash-lite",
                input_tokens=100,
                output_tokens=40,
            )
        ]
    )
    res = await pipeline.run(text, client=fake, budget_ok=True)
    assert res.requirements.contact.value == "hr@karyabangsa.id"
    assert len(fake.calls) == 1
    sent_payload = str(fake.calls[0])
    assert "hr@karyabangsa.id" not in sent_payload
    assert "0812-3456-7890" not in sent_payload
    assert "2023123456" not in sent_payload
    assert "3171012345678901" not in sent_payload
    assert "[EMAIL]" in sent_payload
    assert "[TELEPON]" in sent_payload


def test_pii_redacts_hyphenated_and_spaced_phone_numbers() -> None:
    assert "[TELEPON]" in redact_pii("WA: 0812-3456-7890")
    assert "[TELEPON]" in redact_pii("Telp: +62 812 3456 7890")


def test_fetch_url_login_detector_does_not_flag_termasuk() -> None:
    assert _looks_like_login("Lowongan magang ini termasuk uang saku dan sertifikat.") is False
    assert _looks_like_login("Silakan masuk untuk melihat detail lowongan ini.") is True


def test_required_documents_normalizer_and_multiline_tier1() -> None:
    assert normalize_document("surat_pengantar") == "surat_pengantar"
    assert normalize_document("CV terbaru") == "cv"
    assert normalize_document("Academic transcript") == "transkrip"
    assert normalize_document("Foto selfie bebas") is None

    text = (
        "Berkas yang wajib dilampirkan:\n"
        "- CV terbaru\n"
        "- Portofolio desain\n"
        "- Transkrip nilai sementara\n"
        "- Sertifikat K3 (bila ada)\n"
    )
    req = tier1_requirements(text)
    assert req.required_documents.status == "ditemukan"
    assert req.required_documents.value == ["cv", "portofolio", "transkrip"]


def test_english_gpa_and_semester_normalizers() -> None:
    gpa = parse_min_gpa("Minimum GPA 3.25 out of 4.00")
    assert gpa.status == "ditemukan"
    assert gpa.value == 3.25

    sem_akhir = parse_min_semester("Open for final-year undergraduate students")
    assert sem_akhir.status == "ditemukan"
    assert sem_akhir.value == "akhir"

    sem_smt = parse_min_semester("Syarat min. smt 5")
    assert sem_smt.status == "ditemukan"
    assert sem_smt.value == 5


def test_verify_rejects_oversized_fabricated_quote_wrapping_short_text() -> None:
    short_text = "Magang Desain"
    fabricated = Evidence(
        quote=(
            "Magang Desain grafis dengan gaji 10 juta rupiah dan tiket pesawat gratis "
            "ke luar negeri"
        )
    )
    assert quote_is_supported(fabricated, short_text) is False


def test_eligibility_handles_ambiguous_gpa_scale_unknown() -> None:
    req = JobRequirements()
    req.min_gpa = parse_min_gpa("IPK minimal 85/100")
    assert req.min_gpa.status == "ambigu"
    result = check_gpa(Profile(gpa=3.5), req)
    assert result.status == "unknown"
    assert result.reason_code == "gpa_scale_unknown"


def test_plan_generator_covers_all_8_documents_and_done_is_not_urgent() -> None:
    req = JobRequirements()
    req.required_documents = Field(
        value=["cv", "surat_rekomendasi", "ktm"],
        status="ditemukan",
        confidence=0.95,
        evidence=[Evidence(quote="CV, surat rekomendasi, KTM")],
    )
    elig = evaluate(Profile(documents_owned=()), req)
    done_task = PlanTask(
        title="Cek ulang syarat lowongan",
        description=None,
        due_date=date(2026, 12, 27),
        status="done",
        source="template",
        template_key="cek_syarat",
        sort_order=0,
        urgent=True,
    )
    tasks = generate(
        posting=PlanPosting(deadline=date(2026, 12, 28), job_type="mandiri"),
        eligibility=elig,
        existing=[done_task],
        today=date(2026, 12, 26),
    )
    keys = {t.template_key for t in tasks}
    assert "document:surat_rekomendasi" in keys
    assert "document:ktm" in keys
    assert "document:cv" in keys
    # siapkan_cv is deduplicated when document:cv gap is present
    assert "siapkan_cv" not in keys
    cek = next(t for t in tasks if t.template_key == "cek_syarat")
    assert cek.status == "done"
    assert cek.urgent is False

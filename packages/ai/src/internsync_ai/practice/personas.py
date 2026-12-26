"""Personas, rubric parts, and posting-aware question banks (docs/07 §5)."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from .types import PersonaInfo, Scenario

PERSONAS: dict[Scenario, PersonaInfo] = {
    "wawancara": PersonaInfo(name="Pewawancara HR", voice="id-ID"),
    "sidang": PersonaInfo(name="Dosen penguji", voice="id-ID"),
    "presentasi": PersonaInfo(name="Audiens penanya", voice="id-ID"),
}

RUBRIC_PARTS: dict[Scenario, tuple[str, ...]] = {
    "wawancara": ("situasi", "tugas", "aksi", "hasil"),
    "sidang": ("pertanyaan", "metode", "hasil", "keterbatasan"),
    "presentasi": ("pesan", "bukti", "ajakan", "penutup"),
}

DEFAULT_QUESTION_BANKS: dict[Scenario, tuple[str, ...]] = {
    "wawancara": (
        "Halo! Ceritakan singkat kenapa kamu tertarik melamar posisi magang ini dan "
        "pengalaman apa yang paling relevan?",
        "Ceritakan satu proyek atau kegiatan kampus saat kamu menghadapi kendala besar "
        "dan bagaimana cara kamu menyelesaikannya?",
        "Jika nanti kamu menerima kritik atas hasil kerjamu di minggu pertama magang, "
        "langkah konkret apa yang akan kamu lakukan?",
    ),
    "sidang": (
        "Selamat datang di sesi sidang. Jelaskan secara ringkas masalah utama dan "
        "pertanyaan penelitian dari tugas akhirmu.",
        "Mengapa kamu memilih metode tersebut dibanding alternatif lain, dan bagaimana "
        "cara kamu memastikan hasilnya valid?",
        "Apa temuan paling penting dari penelitianmu serta keterbatasan utama yang perlu "
        "diperhatikan pembaca?",
    ),
    "presentasi": (
        "Silakan mulai. Dalam satu menit, apa masalah utama yang kamu angkat dan "
        "mengapa audiens perlu peduli sekarang?",
        "Bukti atau data paling kuat apa yang mendukung usulanmu agar kami yakin "
        "solusi ini benar-benar berjalan?",
        "Setelah presentasi ini selesai, tindakan konkret apa yang kamu harapkan kami "
        "lakukan sebagai langkah berikutnya?",
    ),
}


def persona_for(scenario: Scenario) -> PersonaInfo:
    return PERSONAS[scenario]


def rubric_parts_for(scenario: Scenario) -> tuple[str, ...]:
    return RUBRIC_PARTS[scenario]


def _extract_req_value(requirements: Mapping[str, Any], key: str) -> Any:
    entry = requirements.get(key)
    if isinstance(entry, Mapping):
        if entry.get("status") == "tidak_disebutkan":
            return None
        return entry.get("value")
    return entry


def posting_context_from_row(posting: Mapping[str, Any] | None) -> dict[str, Any] | None:
    """Extract only safe posting fields (never profile/PII) for interview context."""
    if not posting:
        return None
    requirements = posting.get("requirements")
    req_map: Mapping[str, Any] = requirements if isinstance(requirements, Mapping) else {}

    title = str(posting.get("title") or _extract_req_value(req_map, "position") or "").strip()
    company = str(posting.get("company") or _extract_req_value(req_map, "company") or "").strip()
    field_area = str(_extract_req_value(req_map, "field_area") or "").strip()
    raw_skills = _extract_req_value(req_map, "required_skills")
    skills = (
        [str(s).strip() for s in raw_skills if str(s).strip()][:5]
        if isinstance(raw_skills, list)
        else []
    )
    if not (title or company or field_area or skills):
        return None
    return {
        "position": title or None,
        "company": company or None,
        "field_area": field_area or None,
        "required_skills": skills,
    }


def build_question_bank(
    scenario: Scenario,
    posting_context: Mapping[str, Any] | None = None,
) -> list[str]:
    """Return 3 core questions, tailored to the posting when available for wawancara."""
    if scenario != "wawancara" or not posting_context:
        return list(DEFAULT_QUESTION_BANKS[scenario])

    position = str(posting_context.get("position") or "posisi magang ini").strip()
    company = str(posting_context.get("company") or "").strip()
    raw_skills = posting_context.get("required_skills")
    skills = (
        [str(s).strip() for s in raw_skills if str(s).strip()]
        if isinstance(raw_skills, list)
        else []
    )

    place = f" di {company}" if company else ""
    q1 = (
        f"Halo! Apa yang membuat kamu tertarik melamar sebagai {position}{place}, "
        "dan pengalaman apa yang paling relevan?"
    )
    if skills:
        skill_hint = ", ".join(skills[:2])
        q2 = (
            f"Posisi ini membutuhkan {skill_hint}. Ceritakan satu proyek nyata saat kamu "
            "memakai keterampilan itu beserta hasil konkretnya."
        )
    else:
        q2 = DEFAULT_QUESTION_BANKS["wawancara"][1]
    q3 = (
        f"Jika diterima sebagai {position}{place}, tantangan terbesar apa yang kamu "
        "perkirakan muncul di bulan pertama dan bagaimana mengatasinya?"
    )
    return [q1, q2, q3]

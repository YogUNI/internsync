"""Personas, rubric parts, and multi-domain posting-aware question banks (docs/07 §5, MAT-13)."""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any, Literal

from .types import PersonaInfo, Scenario

DomainCluster = Literal[
    "teknologi_data",
    "desain_kreatif",
    "komunikasi_marketing",
    "bisnis_keuangan_hr",
    "umum",
]

PERSONAS: dict[Scenario, PersonaInfo] = {
    "wawancara": PersonaInfo(name="Pewawancara HR", voice="id-ID"),
    "sidang": PersonaInfo(name="Dosen penguji", voice="id-ID"),
    "presentasi": PersonaInfo(name="Audiens penanya", voice="id-ID"),
}

RUBRIC_PARTS: dict[Scenario, tuple[str, ...]] = {
    "wawancara": ("situasi", "tugas", "aksi", "hasil"),
    "sidang": ("pertanyaan", "metode", "hasil", "keterbatasan"),
    "presentasi": ("pesan", "bukti", "ajakan"),
}

SCENARIO_QUESTION_SETS: dict[Scenario, tuple[tuple[str, str, str], ...]] = {
    "wawancara": (
        (
            "Halo! Ceritakan singkat kenapa kamu tertarik melamar posisi magang ini dan "
            "pengalaman apa yang paling relevan?",
            "Ceritakan satu proyek atau kegiatan kampus saat kamu menghadapi kendala besar "
            "dan bagaimana cara kamu menyelesaikannya?",
            "Jika nanti kamu menerima kritik atas hasil kerjamu di minggu pertama magang, "
            "langkah konkret apa yang akan kamu lakukan?",
        ),
        (
            "Halo! Dari latar belakang kuliah dan kegiatanmu sejauh ini, kontribusi apa yang "
            "paling siap kamu bawa saat mulai magang?",
            "Pernahkah kamu harus membagi waktu antara beberapa tenggat sekaligus? "
            "Bagaimana caramu menentukan prioritas dan hasilnya seperti apa?",
            "Bayangkan kamu diberi tugas baru yang belum pernah kamu pelajari di kelas. "
            "Bagaimana langkah pertamamu untuk mengejar ketertinggalan?",
        ),
        (
            "Halo! Apa target belajarmu selama masa magang ini dan mengapa tim kami cocok "
            "dengan rencana tersebut?",
            "Ceritakan pengalaman bekerja dalam tim saat terjadi perbedaan pendapat. "
            "Peran apa yang kamu ambil agar keputusan tetap berjalan?",
            "Jika satu hari sebelum tenggat kamu menyadari ada bagian tugas yang belum beres, "
            "bagaimana caramu berkomunikasi dengan mentor atau atasan?",
        ),
    ),
    "sidang": (
        (
            "Selamat datang di sesi sidang. Jelaskan secara ringkas masalah utama dan "
            "pertanyaan penelitian dari tugas akhirmu.",
            "Mengapa kamu memilih metode tersebut dibanding alternatif lain, dan bagaimana "
            "cara kamu memastikan hasilnya valid?",
            "Apa temuan paling penting dari penelitianmu serta keterbatasan utama yang perlu "
            "diperhatikan pembaca?",
        ),
        (
            "Selamat datang di ruang sidang. Apa celah penelitian atau masalah nyata yang "
            "mendorongmu mengangkat topik tugas akhir ini?",
            "Bagaimana proses pengumpulan data atau pengujian sistem yang kamu jalankan, "
            "dan kendala metodologis apa yang sempat muncul?",
            "Jika penelitian ini dilanjutkan oleh peneliti berikutnya, bagian mana yang paling "
            "perlu diperbaiki dan apa manfaat praktis utamanya?",
        ),
        (
            "Silakan mulai. Dalam satu menit, apa kontribusi utama tugas akhirmu dan siapa "
            "pihak yang paling diuntungkan dari hasilnya?",
            "Bagaimana cara kamu mengukur keberhasilan atau keakuratan hasil penelitianmu "
            "secara objektif?",
            "Asumsi atau batasan ruang lingkup apa yang paling memengaruhi temuanmu, dan "
            "bagaimana kamu menjelaskannya secara jujur?",
        ),
    ),
    "presentasi": (
        (
            "Silakan mulai. Dalam satu menit, apa masalah utama yang kamu angkat dan "
            "mengapa audiens perlu peduli sekarang?",
            "Bukti atau data paling kuat apa yang mendukung usulanmu agar kami yakin "
            "solusi ini benar-benar berjalan?",
            "Setelah presentasi ini selesai, tindakan konkret apa yang kamu harapkan kami "
            "lakukan sebagai langkah berikutnya?",
        ),
        (
            "Selamat datang. Jika audiens hanya mengingat satu pesan inti dari presentasimu "
            "hari ini, pesan apa yang ingin kamu tanamkan?",
            "Contoh nyata, angka, atau studi kasus apa yang membuktikan bahwa pendekatanmu "
            "lebih efektif dibanding cara yang sudah ada?",
            "Apa risiko utama dari usulanmu, dan dukungan spesifik apa yang kamu butuhkan "
            "dari audiens untuk memulainya?",
        ),
        (
            "Silakan sampaikan pembukaanmu. Situasi apa yang sedang terjadi saat ini dan "
            "dampak apa yang muncul jika tidak segera ditangani?",
            "Bagaimana alur solusi yang kamu tawarkan bekerja secara ringkas, serta hasil "
            "terukur apa yang sudah atau akan dicapai?",
            "Langkah pertama apa yang bisa langsung dieksekusi dalam dua minggu ke depan "
            "jika usulanmu disetujui hari ini?",
        ),
    ),
}

# Backward-compatible primary bank per scenario
DEFAULT_QUESTION_BANKS: dict[Scenario, tuple[str, ...]] = {
    scenario: sets[0] for scenario, sets in SCENARIO_QUESTION_SETS.items()
}

_DOMAIN_KEYWORDS: tuple[tuple[DomainCluster, tuple[str, ...]], ...] = (
    (
        "teknologi_data",
        (
            "software",
            "frontend",
            "front end",
            "backend",
            "back end",
            "fullstack",
            "full stack",
            "web developer",
            "mobile",
            "android",
            "ios",
            "flutter",
            "react",
            "next.js",
            "nextjs",
            "typescript",
            "python",
            "golang",
            "java",
            "laravel",
            "fastapi",
            "devops",
            "cloud",
            "qa",
            "quality assurance",
            "tester",
            "cyber",
            "security",
            "data analyst",
            "data science",
            "data engineer",
            "data",
            "machine learning",
            "deep learning",
            "sql",
            "tableau",
            "power bi",
            "programmer",
            "developer",
            "engineer",
            "informatika",
            "sistem informasi",
            "teknologi",
            "it ",
        ),
    ),
    (
        "desain_kreatif",
        (
            "ui/ux",
            "ui ux",
            "ux",
            "ui designer",
            "product design",
            "graphic design",
            "desain grafis",
            "desain",
            "design",
            "dkv",
            "visual",
            "figma",
            "illustrator",
            "photoshop",
            "video editor",
            "video",
            "premiere",
            "after effects",
            "motion",
            "animasi",
            "multimedia",
            "kreatif",
            "creative",
            "fotografi",
            "arsitektur",
        ),
    ),
    (
        "komunikasi_marketing",
        (
            "public relations",
            "humas",
            "komunikasi",
            "communication",
            "marketing",
            "pemasaran",
            "digital marketing",
            "social media",
            "sosial media",
            "content",
            "konten",
            "copywriting",
            "copywriter",
            "seo",
            "sem",
            "brand",
            "campaign",
            "event",
            "jurnalistik",
            "journalist",
            "media",
            "kol",
            "community",
            "pr",
        ),
    ),
    (
        "bisnis_keuangan_hr",
        (
            "bisnis",
            "business",
            "finance",
            "keuangan",
            "akuntansi",
            "accounting",
            "pajak",
            "tax",
            "audit",
            "human resource",
            "hrd",
            "hris",
            "rekrutmen",
            "recruitment",
            "talent",
            "people",
            "operasional",
            "operations",
            "supply chain",
            "logistik",
            "procurement",
            "legal",
            "hukum",
            "administrasi",
            "sales",
            "account executive",
            "konsultan",
            "consulting",
            "manajemen",
            "management",
            "product manager",
            "hr",
        ),
    ),
)

DOMAIN_WAWANCARA_TEMPLATES: dict[DomainCluster, tuple[tuple[str, str], ...]] = {
    "teknologi_data": (
        (
            "Ceritakan satu bug, kegagalan query, atau kendala teknis tersulit di proyek "
            "kampusmu. Bagaimana kamu melacak akar masalahnya dan memverifikasi perbaikannya?",
            "Jika nanti diterima sebagai {position}{place} dan diminta membaca kode atau "
            "pipeline data yang dokumentasinya minim, bagaimana langkahmu memahami alurnya?",
        ),
        (
            "Ceritakan proyek pengembangan atau analisis data yang paling kamu banggakan. "
            "Keputusan teknis apa yang kamu ambil dan dampak terukurnya apa?",
            "Saat tenggat rilis atau laporan data di {position}{place} sangat ketat, "
            "bagaimana caramu menjaga kualitas pengujian tanpa melewatkan detail kritis?",
        ),
    ),
    "desain_kreatif": (
        (
            "Ceritakan satu karya desain atau proyek kreatif di portofoliomu. Bagaimana kamu "
            "menerjemahkan kebutuhan pengguna atau brief awal menjadi hasil visual akhir?",
            "Jika sebagai {position}{place} desainmu mendapat revisi besar dari tim lain "
            "menjelang tenggat, bagaimana caramu menyikapinya agar kualitas tetap terjaga?",
        ),
        (
            "Ceritakan pengalaman saat kamu harus menjaga konsistensi visual di beberapa "
            "media atau layar sekaligus. Alat dan proses apa yang kamu pakai?",
            "Bagaimana cara kamu mengumpulkan masukan pengguna atau audiens untuk "
            "memastikan karya yang kamu buat sebagai {position}{place} benar-benar efektif?",
        ),
    ),
    "komunikasi_marketing": (
        (
            "Ceritakan satu kampanye, tulisan, atau konten yang pernah kamu rancang. "
            "Siapa target audiensnya dan bagaimana kamu mengukur keberhasilannya?",
            "Jika sebagai {position}{place} performa konten atau kampanye turun dari target, "
            "data apa yang pertama kamu periksa dan perbaikan apa yang akan kamu usulkan?",
        ),
        (
            "Ceritakan pengalamanmu berkoordinasi dengan banyak pihak untuk sebuah acara, "
            "rilis media, atau publikasi. Kendala komunikasi apa yang muncul dan solusimu?",
            "Bagaimana kamu menyesuaikan gaya bahasa pesan brand agar tetap relevan dengan "
            "audiens saat bertugas sebagai {position}{place}?",
        ),
    ),
    "bisnis_keuangan_hr": (
        (
            "Ceritakan pengalamanmu menyusun analisis, laporan, atau operasional kegiatan "
            "yang menuntut ketelitian tinggi. Bagaimana kamu mencegah kesalahan data?",
            "Jika sebagai {position}{place} kamu menemukan ketidaksesuaian angka atau "
            "proses kerja yang kurang efisien, bagaimana caramu menyampaikannya ke tim?",
        ),
        (
            "Ceritakan situasi saat kamu harus meyakinkan atau bernegosiasi dengan pihak "
            "lain di organisasi atau proyek. Argumen apa yang membuat keputusan berjalan?",
            "Bagaimana caramu mengatur prioritas saat harus menangani beberapa kebutuhan "
            "pemangku kepentingan sekaligus sebagai {position}{place}?",
        ),
    ),
    "umum": (
        (
            "Ceritakan satu proyek atau kegiatan kampus saat kamu menghadapi kendala besar "
            "dan bagaimana cara kamu menyelesaikannya?",
            "Jika diterima sebagai {position}{place}, tantangan terbesar apa yang kamu "
            "perkirakan muncul di bulan pertama dan bagaimana mengatasinya?",
        ),
        (
            "Ceritakan satu tugas tim di mana kamu harus belajar keterampilan baru dalam "
            "waktu singkat. Langkah apa yang kamu lakukan dan apa hasilnya?",
            "Jika nanti kamu menerima masukan kritis atas pekerjaanmu sebagai "
            "{position}{place}, bagaimana cara kamu menindaklanjutinya secara konkret?",
        ),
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
    """Extract only safe posting fields (never user account data/PII) for interview context."""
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


def _keyword_matches(haystack: str, keyword: str) -> bool:
    kw = keyword.strip().lower()
    if not kw:
        return False
    # Short acronyms (pr, hr, qa, ui, ux, it, ai, ml, seo, sem, kol, dkv) need word boundaries.
    if len(kw) <= 3 and kw.isalpha():
        return re.search(rf"\b{re.escape(kw)}\b", haystack) is not None
    return kw in haystack


def detect_domain(posting_context: Mapping[str, Any] | None) -> DomainCluster:
    """Deterministically map posting title/field/skills into one of 5 domain clusters."""
    if not posting_context:
        return "umum"

    parts: list[str] = []
    for key in ("position", "field_area"):
        val = posting_context.get(key)
        if isinstance(val, str) and val.strip():
            parts.append(val.strip().lower())
    raw_skills = posting_context.get("required_skills")
    if isinstance(raw_skills, list):
        parts.extend(str(item).strip().lower() for item in raw_skills if str(item).strip())

    haystack = " ".join(parts)
    if not haystack:
        return "umum"

    best_domain: DomainCluster = "umum"
    best_score = 0
    for domain, keywords in _DOMAIN_KEYWORDS:
        score = sum(1 for kw in keywords if _keyword_matches(haystack, kw))
        if score > best_score:
            best_score = score
            best_domain = domain
    return best_domain


def build_question_bank(
    scenario: Scenario,
    posting_context: Mapping[str, Any] | None = None,
    *,
    variant: int = 0,
) -> list[str]:
    """Return 3 core questions, tailored by domain & posting for wawancara and varied by variant."""
    idx = max(0, int(variant))

    if scenario != "wawancara" or not posting_context:
        sets = SCENARIO_QUESTION_SETS[scenario]
        return list(sets[idx % len(sets)])

    position = str(posting_context.get("position") or "posisi magang ini").strip()
    company = str(posting_context.get("company") or "").strip()
    raw_skills = posting_context.get("required_skills")
    skills = (
        [str(s).strip() for s in raw_skills if str(s).strip()]
        if isinstance(raw_skills, list)
        else []
    )
    domain = detect_domain(posting_context)
    domain_sets = DOMAIN_WAWANCARA_TEMPLATES[domain]
    q2_domain, q3_template = domain_sets[idx % len(domain_sets)]

    place = f" di {company}" if company else ""
    if idx % 2 == 0:
        q1 = (
            f"Halo! Apa yang membuat kamu tertarik melamar sebagai {position}{place}, "
            "dan pengalaman apa yang paling relevan?"
        )
    else:
        q1 = (
            f"Halo! Dari latar belakang kuliah dan proyekmu sejauh ini, kekuatan apa yang "
            f"paling membuatmu siap menjalani peran {position}{place}?"
        )

    if skills and idx % 2 == 0:
        skill_hint = ", ".join(skills[:2])
        q2 = (
            f"Posisi ini membutuhkan {skill_hint}. Ceritakan satu proyek nyata saat kamu "
            "memakai keterampilan itu beserta hasil konkretnya."
        )
    else:
        q2 = q2_domain

    q3 = q3_template.format(position=position, place=place)
    return [q1, q2, q3]

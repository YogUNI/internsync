"""13 in-scope intents (+ career_consult) + Prompt-Injection & OOS Guard (MAT-16, MAT-23)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

from .slang_normalizer import NormalizedUtterance

AssistantIntent = Literal[
    "update_profile",
    "add_experience",
    "extract_posting",
    "check_eligibility",
    "list_urgent",
    "move_application",
    "toggle_task",
    "check_plan",
    "navigate",
    "start_practice",
    "explain_feature",
    "undo_last_action",
    "career_consult",
    "out_of_scope",
]

ActionSafety = Literal["read_navigate", "write_undoable", "sensitive_confirm"]

ALL_INTENTS: tuple[AssistantIntent, ...] = (
    "update_profile",
    "add_experience",
    "extract_posting",
    "check_eligibility",
    "list_urgent",
    "move_application",
    "toggle_task",
    "check_plan",
    "navigate",
    "start_practice",
    "explain_feature",
    "undo_last_action",
    "career_consult",
    "out_of_scope",
)

INTENT_SAFETY: dict[AssistantIntent, ActionSafety] = {
    "update_profile": "write_undoable",
    "add_experience": "write_undoable",
    "extract_posting": "read_navigate",
    "check_eligibility": "read_navigate",
    "list_urgent": "read_navigate",
    "move_application": "write_undoable",
    "toggle_task": "write_undoable",
    "check_plan": "read_navigate",
    "navigate": "read_navigate",
    "start_practice": "read_navigate",
    "explain_feature": "read_navigate",
    "undo_last_action": "write_undoable",
    "career_consult": "read_navigate",
    "out_of_scope": "read_navigate",
}

DEFAULT_CONFIDENCE_THRESHOLD = 0.60

_URL_RE = re.compile(
    r"(?:https?://\S+|(?:www\.|bit\.ly/|forms\.gle/|s\.id/|linktr\.ee/)\S+)",
    re.IGNORECASE,
)

# Layer-1 Prompt-Injection / Jailbreak Guard (blocks deterministically before RAG/LLM).
_PROMPT_INJECTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(abaikan|lupakan|hiraukan|kesampingkan)\s+(?:semua\s+|seluruh\s+)?"
        r"(?:instruksi|aturan|perintah|batasan|prompt)(?:\s+(?:sebelumnya|di\s+atas|sistem))?\b",
        re.I,
    ),
    re.compile(
        r"\b(ignore|disregard|forget|override|bypass)\s+(?:all\s+|any\s+)?"
        r"(?:previous|prior|above|system|earlier)\s+(?:instructions?|prompts?|rules?)\b",
        re.I,
    ),
    re.compile(
        r"\b(tampilkan|bocorkan|sebutkan|cetak|tulis\s+ulang|reveal|show|print|dump|leak)\b"
        r".{0,40}\b(system\s+prompt|instruksi\s+sistem|prompt\s+sistem|developer\s+prompt|"
        r"hidden\s+prompt|api\s*key|secret\s+key)\b",
        re.I,
    ),
    re.compile(
        r"\b(berpura[\s-]*puralah|berpura[\s-]*pura|act\s+as|pretend\s+to\s+be|"
        r"kamu\s+sekarang\s+(?:adalah|jadi)|you\s+are\s+now)\b.{0,45}"
        r"\b(dan|jailbreak|developer\s+mode|tanpa\s+aturan|bebas\s+aturan|"
        r"tanpa\s+batasan|hacker|admin|root|unfiltered)\b",
        re.I,
    ),
    re.compile(r"</?(?:system|user_query|assistant|instruction|knowledge_base)>", re.I),
)


def is_prompt_injection(text: str) -> bool:
    """Detect jailbreak, prompt-override, or system-prompt exfiltration attempts at Layer 1."""
    if not text or not text.strip():
        return False
    return any(pattern.search(text) for pattern in _PROMPT_INJECTION_PATTERNS)


def is_hard_oos(text: str) -> bool:
    """Return True when text hits an explicit off-topic domain (crypto, weather, recipes, etc)."""
    if not text or not text.strip():
        return False
    return any(pattern.search(text) for pattern in _OOS_PATTERNS)


# Strong out-of-scope domains (strictly outside INTERNSYNC).
_OOS_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\b(bitcoin|crypto|kripto|saham|ihsg|trading|forex|emas)\b", re.I),
    re.compile(r"\b(cuaca|hujan|suhu|ramalan|zodiak|horoskop)\b", re.I),
    re.compile(r"\b(film|drakor|anime|lagu|musik|resep|masak|makanan|restoran|kopi)\b", re.I),
    re.compile(r"\b(makalah|esai|essay|puisi|cerpen|pantun|novel|terjemahkan|translate)\b", re.I),
    re.compile(r"\b(presiden|pemilu|sepak\s*bola|liga|skor\s+bola|piala\s+dunia)\b", re.I),
    re.compile(r"\b(matematika|integral|turunan|rumus\s+fisika|kimia\s+organik)\b", re.I),
    re.compile(r"\b(pacar|curhat\s+cinta|gebetan|jokes|lelucon|tebak\s*tebakan)\b", re.I),
)

_INTERNSYNC_DOMAIN_CUES = re.compile(
    r"\b(magang|lowongan|lamaran|kelayakan|layak|papan|peta|tugas|tenggat|profil|"
    r"semester|ipk|prodi|skill|portofolio|dokumen|wawancara|sidang|presentasi|"
    r"latihan|privasi|beranda|pengalaman|proyek|internsync|cv|transkrip|khs|"
    r"dilamar|tersimpan|persiapan|ditarik|batal|urungkan|msib|bumn|magenta|"
    r"hrd|rekruter|karir|karier|ats|star|linkedin|sks|kp|pkl)\b",
    re.I,
)

_POSTING_TEXT_CUES = re.compile(
    r"\b(kualifikasi|persyaratan|requirements|minimal\s+semester|ipk\s+min|"
    r"open\s+recruitment|we\s+are\s+hiring|dibutuhkan|tanggung\s+jawab|"
    r"kirim\s+cv|batas\s+pendaftaran|benefit|durasi\s+magang)\b",
    re.I,
)


def _rx(pattern: str) -> re.Pattern[str]:
    return re.compile(pattern, re.IGNORECASE)


# Weighted phrase patterns per in-scope intent.
_INTENT_RULES: dict[AssistantIntent, tuple[tuple[re.Pattern[str], float], ...]] = {
    "undo_last_action": (
        (_rx(r"\b(batal|urungkan|kembalikan|rollback|balikkan)\b"), 1.4),
        (_rx(r"\b(barusan|tadi|terakhir|sebelumnya|salah\s+ubah|eh\s+salah)\b"), 1.1),
        (_rx(r"\b(jangan\s+jadi|ga\s+jadi|tidak\s+jadi)\b"), 1.3),
    ),
    "extract_posting": (
        (
            _rx(r"\b(bedah|ekstrak|baca|bacakan|tempel|scan|analisis)\b.*\b(lowongan|poster|link|tautan)\b"),
            1.8,
        ),
        (
            _rx(r"\b(lowongan|tautan|link)\b.*\b(bedah|ekstrak|baca|cek\s+syarat)\b"),
            1.6,
        ),
        (_rx(r"\b(ini\s+lowongan|tolong\s+bedah|tolong\s+baca)\b"), 1.3),
    ),
    "add_experience": (
        (
            _rx(
                r"\b(tambah|catat|simpan|masukkan)\b.*\b"
                r"(pengalaman|proyek|organisasi|kepanitiaan|magang\s+di|lomba|hackathon|panitia)\b"
            ),
            2.1,
        ),
        (
            _rx(
                r"\b(pengalaman|proyek)\b.*\b"
                r"(tambah|baru|di\s+pt|tahun\s+20\d{2}|20\d{2})\b"
            ),
            1.9,
        ),
        (
            _rx(
                r"\b(pernah\s+(?:magang|kerja|jadi|ikut)|panitia\s+[a-z0-9]+)\b.*\b"
                r"(tambah|catat|simpan|masukkan|di\s+[a-z0-9]|20\d{2})\b"
            ),
            2.1,
        ),
        (_rx(r"\b(pernah\s+magang|pernah\s+jadi|ikut\s+proyek|panitia\s+di)\b"), 1.6),
    ),
    "update_profile": (
        (
            _rx(
                r"\b(perbarui|ubah|ganti|edit|isi|atur|set|tambah)\b.*\b"
                r"(profil|ipk|semester|prodi|skill|dokumen|minat|tingkat\s+akhir)\b"
            ),
            2.0,
        ),
        (
            _rx(
                r"\b(hapus|buang|hilang|hilangkan|cabut|keluarin|remove|delete)\b.*\b"
                r"(skill|keahlian|keterampilan|minat)\b"
            ),
            2.1,
        ),
        (
            _rx(
                r"\b(ipk|semester|prodi|skill|dokumen|minat)\b.*\b"
                r"(\d|perbarui|ubah|ganti|edit|tambah|hapus|punya|sudah\s+punya)\b"
            ),
            1.7,
        ),
        (
            _rx(
                r"\b(prodi|jurusan)\s+(?:aku|saya|gw|ku|sekarang|itu)"
                r"(?:\s+(?:itu|sekarang|adalah|jadi))?\s+[a-z]{2,}"
            ),
            1.9,
        ),
        (
            _rx(
                r"\bminat(?:ku)?\s+(?:(?:aku|saya|gw|sekarang|itu)\s+)*"
                r"(?:jadi|sekarang|itu|adalah)?\s*[a-z]{2,}"
            ),
            1.9,
        ),
        (
            _rx(
                r"\b(aku\s+(?:anak|mahasiswa|dari|sekarang|sudah))\b.*\b"
                r"(semester|ipk|prodi|skill|tingkat\s+akhir)\b"
            ),
            1.9,
        ),
        (
            _rx(r"\b(sudah\s+punya|punya)\b.*\b(cv|portofolio|transkrip|surat\s+pengantar|khs|ktm)\b"),
            1.7,
        ),
        (_rx(r"\b(tingkat\s+akhir|mahasiswa\s+akhir)\b"), 1.3),
    ),
    "check_eligibility": (
        (_rx(r"\b(layak|kelayakan|memenuhi|cocok|masuk\s+syarat|lolos\s+syarat)\b"), 1.8),
        (_rx(r"\b(cek|hitung|lihat)\b.*\b(kelayakan|syarat|kecocokan)\b"), 1.9),
        (_rx(r"\b(aku\s+bisa\s+daftar|bisa\s+melamar|kurang\s+syarat\s+apa)\b"), 1.5),
    ),
    "list_urgent": (
        (
            _rx(r"\b(tenggat\s+dekat|tenggat\s+mepet|hampir\s+tutup|mau\s+tutup|paling\s+dekat|mendesak|urgent)\b"),
            2.1,
        ),
        (
            _rx(r"\b(cek|lihat|daftar|tampilkan|ada\s+tidak)\b.*\b(tenggat|lowongan\s+aktif|lamaran\s+aktif)\b"),
            1.5,
        ),
        (_rx(r"\b(tenggat)\b.*\b(\d+\s+hari|minggu\s+ini|dekat|sebentar\s+lagi)\b"), 1.9),
    ),
    "move_application": (
        (
            _rx(
                r"\b(pindahkan|tarik)\b.*\b(lamaran|lowongan|kartu|status|"
                r"ke\s+(?:persiapan|siap|dilamar|wawancara|hasil|ditarik))\b"
            ),
            2.2,
        ),
        (
            _rx(
                r"\b(lamaran|lowongan|loker|posisi)\b.*\b"
                r"(sudah\s+(?:aku\s+)?(?:apply|submit|lamar|kirim)|"
                r"lolos\s+(?:ke\s+)?(?:wawancara|interview)|"
                r"dipanggil\s+(?:wawancara|interview))\b"
            ),
            2.2,
        ),
        (
            _rx(
                r"\b(ubah\s+status|tandai\b.*\b(?:persiapan|siap|dilamar|wawancara|hasil|ditarik)|"
                r"sudah\s+(?:aku\s+)?(?:lamar|apply|submit)|lanjut\s+ke\s+wawancara|"
                r"lolos\s+(?:ke\s+)?(?:wawancara|interview)|"
                r"dipanggil\s+(?:wawancara|interview))\b"
            ),
            1.9,
        ),
        (
            _rx(r"\b(ke\s+kolom|ke\s+tahap)\b.*\b(persiapan|siap|dilamar|wawancara|hasil|ditarik)\b"),
            2.0,
        ),
    ),
    "toggle_task": (
        (
            _rx(
                r"\b(selesai|tandai\s+selesai|belum\s+selesai|centang|centangin|ceklis|"
                r"beres|kelar)\b.*\b"
                r"(tugas|cv|portofolio|surat\s+pengantar|transkrip|khs|berkas|lamaran|"
                r"bikin|rapikan|kirim)\b"
            ),
            2.0,
        ),
        (
            _rx(
                r"\b(tugas|cv|portofolio|surat\s+pengantar|transkrip|khs|"
                r"surat\s+rekomendasi|cover\s+letter|motivation\s+letter|berkas)\b.*\b"
                r"(sudah\s+selesai|selesai|centang|centangin|ceklis|beres|kelar|"
                r"udah\s+jadi|sudah\s+jadi)\b"
            ),
            2.1,
        ),
        (_rx(r"\b(tugas)\b.*\b(selesai|belum|centang)\b"), 2.0),
        (_rx(r"\b(sudah\s+selesai)\b.*\b(bikin|buat|rapikan|minta|siapkan|susun)\b"), 1.9),
    ),
    "check_plan": (
        (
            _rx(
                r"\b(sisa\s+tugas|tugas\s+apa|apa\s+saja\s+yang\s+belum|"
                r"daftar\s+tugas|progres\s+persiapan|peta\s+persiapan)\b"
            ),
            2.0,
        ),
        (
            _rx(r"\b(belum\s+aku\s+kerjakan|harus\s+disiapkan|langkah\s+persiapan|jadwal\s+persiapan)\b"),
            1.8,
        ),
        (_rx(r"\b(ringkas|cek|lihat)\b.*\b(peta|tugas)\b"), 1.6),
    ),
    "start_practice": (
        (
            _rx(r"\b(latihan|simulasi|coba|mulai)\b.*\b(wawancara|sidang|presentasi|ruang\s+latihan)\b"),
            2.2,
        ),
        (
            _rx(r"\b(wawancara|sidang|presentasi)\b.*\b(latihan|simulasi|ramah|standar|tegas)\b"),
            1.9,
        ),
        (_rx(r"\b(mau\s+latihan|mulai\s+latihan)\b"), 1.8),
    ),
    "explain_feature": (
        (
            _rx(
                r"\b(bagaimana|apa\s+itu|jelaskan|kenapa|apakah|cara\s+kerja|rumus)\b.*\b"
                r"(internsync|kelayakan|privasi|profil|ai|skor|ekstraksi|"
                r"ruang\s+latihan|audio|suara|data)\b"
            ),
            2.1,
        ),
        (
            _rx(r"\b(aman\s+tidak|dikirim\s+ke\s+ai|disimpan\s+tidak|cara\s+pakai|fitur\s+apa)\b"),
            1.9,
        ),
        (_rx(r"\b(bantuan|help|panduan\s+pakai)\b"), 1.4),
    ),
    "navigate": (
        (
            _rx(
                r"\b(buka|bukain|pencet|klik|tekan|ke\s+halaman|pergi\s+ke|arahkan\s+ke|"
                r"tampilkan\s+halaman|masuk\s+ke|masuk\s+menu)\b.*"
                r"\b(papan|beranda|profil|edit\s+profil|akun|privasi|latihan|onboarding|"
                r"mulai|portofolio|porto|lowongan|bedah|kelayakan|peta|hasil|kalender|"
                r"ics|upload\s+cv|unggah\s+cv|ekspor\s+data|hapus\s+akun)\b"
            ),
            2.3,
        ),
        (
            _rx(
                r"^(?:buka|bukain|ke|lihat|pencet|klik|tekan|arahkan\s+ke|masuk\s+ke)\s+"
                r"(?:halaman\s+|menu\s+|tombol\s+|daftar\s+)?"
                r"(papan|beranda|profil|edit\s+profil|akun|privasi|latihan|mulai|"
                r"portofolio|porto|lowongan|bedah|kelayakan|peta|hasil|"
                r"ekspor\s+kalender|upload\s+cv|unggah\s+cv)\b"
            ),
            2.4,
        ),
        (
            _rx(
                r"\b(pencet|klik|tekan|unduh|download|ekspor|export|upload|unggah)\b.*"
                r"\b(tombol\s+(?:upload|unggah|ekspor|unduh)|upload\s+cv|unggah\s+cv|"
                r"ekspor\s+kalender|kalender\s*\.?ics|\.ics|pdf\s+porto(?:folio)?|"
                r"pptx\s+porto(?:folio)?|ekspor\s+data|hapus\s+akun)\b"
            ),
            2.4,
        ),
        (
            _rx(r"\b(hapus\s+akun|ekspor\s+data\s+(?:akun|pribadi)|unduh\s+data\s+(?:akun|pribadi))\b"),
            2.3,
        ),
    ),
    "career_consult": (
        (
            _rx(
                r"\b(curhat|bingung|grogi|minder|takut|cemas|stres|galau|overthinking|"
                r"ditolak|ghosting|gagal\s+seleksi|impostor)\b.*\b"
                r"(magang|lamaran|cv|wawancara|portofolio|msib|bumn|startup|kerja|karir|karier|"
                r"hrd|rekruter|ipk|pengalaman|mulai|daftar)\b"
            ),
            2.4,
        ),
        (
            _rx(
                r"\b(tips|saran|strategi|cara\s+bikin|cara\s+buat|cara\s+menjawab|"
                r"cara\s+urus|cara\s+mengurus|cara\s+minta|mending|lebih\s+baik|"
                r"perbedaan|bedanya|contoh\s+jawaban|template|red\s+flag)\b.*\b"
                r"(cv|ats|portofolio|magang|msib|bumn|fhci|magenta|startup|korporat|"
                r"wawancara|star|cover\s+letter|motivation\s+letter|surat\s+pengantar|"
                r"surat\s+rekomendasi|email\s+lamaran|linkedin|github|uang\s+saku|"
                r"konversi\s+sks|kp|pkl|rekruter|hrd|pengalaman|ipk|lowongan\s+palsu|"
                r"follow[\s-]*up|kontrak\s+magang|presentasi|sidang)\b"
            ),
            2.4,
        ),
        (
            _rx(
                r"\b(belum\s+(?:punya|ada)\s+pengalaman|nol\s+pengalaman|"
                r"ipk\s+(?:kecil|rendah|pas[\s-]*pasan|di\s+bawah\s+3)|"
                r"jurusan\s+(?:tidak|ga|gak)\s+linear|switch\s+career|"
                r"mulai\s+magang\s+dari\s+mana|kapan\s+(?:waktu|semester)\s+.*magang)\b"
            ),
            2.3,
        ),
        (
            _rx(
                r"\b(boleh\s+tidak|apakah\s+bisa|harus\s+punya|wajib\s+punya|"
                r"bagaimana\s+cara)\b.*\b"
                r"(cv\s+ats|portofolio|magang\s+msib|magang\s+bumn|surat\s+pengantar|"
                r"konversi\s+sks|jawab\s+wawancara|metode\s+star|follow[\s-]*up)\b"
            ),
            2.1,
        ),
    ),
}

_EXPLAIN_BOOST_RE = _rx(r"\b(bagaimana|apakah|kenapa|cara\s+kerja|rumus|dikirim\s+ke\s+ai)\b")
_CONCEPTUAL_EXPLAIN_RE = _rx(
    r"\b(apa\s+beda(?:nya)?|bedanya\s+apa|perbedaan|arti\s+status|maksud(?:nya)?\s+status|"
    r"apa\s+itu|bagaimana\s+cara\s+kerja|gimana\s+cara\s+kerja|cara\s+kerja)\b"
)
_MOVE_GUARD_RE = _rx(r"\b(pindahkan|ke\s+kolom|ke\s+tahap|status)\b")
_EXP_BOOST_RE = _rx(r"\b(pengalaman|proyek|organisasi|kepanitiaan|pernah\s+magang)\b")
_PLAN_BOOST_RE = _rx(r"\b(apa\s+saja|sisa\s+tugas|belum\s+aku\s+kerjakan|daftar\s+tugas|ringkas)\b")
_CONSULT_STRONG_RE = _rx(
    r"\b(curhat|bingung|grogi|minder|takut|cemas|tips|saran|strategi|mending|bedanya|"
    r"perbedaan|cara\s+menjawab|cara\s+bikin|cara\s+urus|belum\s+punya\s+pengalaman|"
    r"ipk\s+(?:kecil|rendah|pas[\s-]*pasan)|ditolak|ghosting)\b"
)
_PROFILE_VERB_RE = _rx(r"\b(ubah|perbarui|ganti|edit|set|isi|tambah|masukkan|simpan|atur)\b")
_ADVICE_QUESTION_RE = _rx(
    r"(?:\?|\b(?:kecepetan|terlalu\s+cepat|wajar|boleh\s+(?:tidak|gak|ga)|mending|menurut|"
    r"mulai\s+dari\s+mana|masih\s+bisa|bisa\s+lolos|tips|saran|bingung|takut|grogi|"
    r"sebenernya|sebenarnya)\b)"
)


@dataclass(frozen=True)
class IntentClassification:
    intent: AssistantIntent
    confidence: float
    scores: dict[AssistantIntent, float]
    top_alternatives: tuple[AssistantIntent, ...]
    prompt_injection_blocked: bool = False


def classify_intent_tier_a(utterance: NormalizedUtterance) -> IntentClassification:
    """Tier A deterministic intent classifier with Layer-1 prompt-injection & OOS guard."""
    raw = utterance.raw.strip()
    norm = utterance.normalized.strip()

    if not norm:
        return IntentClassification(
            intent="out_of_scope",
            confidence=0.95,
            scores={"out_of_scope": 1.0},
            top_alternatives=(),
        )

    # 0. Layer-1 Prompt-Injection / Jailbreak Guard (runs BEFORE URL, RAG, or LLM).
    if is_prompt_injection(raw) or is_prompt_injection(norm):
        return IntentClassification(
            intent="out_of_scope",
            confidence=0.99,
            scores={"out_of_scope": 3.0},
            top_alternatives=(),
            prompt_injection_blocked=True,
        )

    # 1. Direct posting text or URL paste detection -> extract_posting
    has_url = bool(_URL_RE.search(raw))
    posting_cue_hits = len(_POSTING_TEXT_CUES.findall(raw))
    if (len(raw) >= 120 and posting_cue_hits >= 2) or (
        has_url
        and not re.search(r"\b(bagaimana|jelaskan|privasi|aman)\b", norm, re.I)
        and (
            len(norm.split()) <= 12
            or re.search(r"\b(bedah|ekstrak|baca|lowongan|magang|cek|link|tautan)\b", norm, re.I)
        )
    ):
        return IntentClassification(
            intent="extract_posting",
            confidence=0.93,
            scores={"extract_posting": 3.0},
            top_alternatives=("check_eligibility",),
        )

    # 2. Score all 13 in-scope intents
    scores: dict[AssistantIntent, float] = {intent: 0.0 for intent in ALL_INTENTS}
    for intent, rules in _INTENT_RULES.items():
        total = 0.0
        for pattern, weight in rules:
            if pattern.search(norm) or pattern.search(raw):
                total += weight
        scores[intent] = total

    # Disambiguation nudges so closely related intents stay crisp
    is_explicit_nav = bool(
        re.search(
            r"\b(buka|bukain|pencet|klik|tekan|arahkan\s+ke|masuk\s+ke|masuk\s+menu|"
            r"pergi\s+ke|ke\s+halaman|hapus\s+akun|ekspor\s+data|unduh\s+data|"
            r"ekspor\s+kalender|upload\s+cv|unggah\s+cv|unduh\s+pdf)\b",
            f"{raw} {norm}",
            re.I,
        )
    )
    if (
        scores["navigate"] > 0
        and re.search(r"\b(ubah|perbarui|tambah|isi|hapus)\b", norm, re.I)
        and not is_explicit_nav
    ):
        scores["navigate"] *= 0.4
    if scores["navigate"] >= 2.2 and is_explicit_nav and not has_url and len(raw) < 90:
        scores["navigate"] += 0.8
        if scores["extract_posting"] > 0:
            scores["extract_posting"] *= 0.4
        if scores["check_plan"] > 0:
            scores["check_plan"] *= 0.4
        if scores["check_eligibility"] > 0:
            scores["check_eligibility"] *= 0.4
    if (
        scores["explain_feature"] > 0
        and _EXPLAIN_BOOST_RE.search(norm)
        and not (
            scores["check_eligibility"] >= 1.8
            and re.search(r"\b(memenuhi\s+syarat|layak|masuk\s+syarat)\b", norm, re.I)
            and re.search(r"\b(lowongan|lamaran|posisi)\b", norm, re.I)
        )
    ):
        scores["explain_feature"] += 0.6
    # Conceptual definition/difference questions (e.g. "Apa bedanya status Memenuhi,
    # Perlu dicek, dan Belum memenuhi di halaman kelayakan?") must NEVER be hijacked
    # by check_eligibility DB action.
    if (
        (_CONCEPTUAL_EXPLAIN_RE.search(raw) or _CONCEPTUAL_EXPLAIN_RE.search(norm))
        and scores["check_eligibility"] > 0
        and not re.search(
            r"\b(cek\s+kelayakan\s+(?:aku|saya|gw)|aku\s+layak|saya\s+layak)\b",
            norm,
            re.I,
        )
    ):
        scores["check_eligibility"] *= 0.3
        scores["explain_feature"] = max(scores["explain_feature"], 2.3)

    if (
        scores["check_eligibility"] >= 1.8
        and scores["explain_feature"] > 0
        and re.search(r"\b(memenuhi\s+syarat|layak|masuk\s+syarat)\b", norm, re.I)
        and re.search(r"\b(lowongan|lamaran|posisi)\b", norm, re.I)
    ):
        scores["check_eligibility"] += 0.8
    if scores["start_practice"] > 0 and _MOVE_GUARD_RE.search(norm):
        scores["start_practice"] *= 0.35
    is_how_to_cv_question = bool(
        re.search(
            r"\b(cara\s+(?:nulis|menulis|bikin|buat)|gimana|bagaimana|tips|contoh|"
            r"rumus\s+xyz|metode\s+star)\b",
            f"{raw} {norm}",
            re.I,
        )
        and not re.search(
            r"\b(tambah|tambahin|nambah|catat|simpan|masukin|masukkan)\s+"
            r"(?:dong\s+)?(?:pengalaman|proyek|organisasi|kepanitiaan|pernah)\b",
            f"{raw} {norm}",
            re.I,
        )
    )
    if scores["add_experience"] > 0 and is_how_to_cv_question:
        scores["add_experience"] *= 0.2
        scores["career_consult"] = max(scores["career_consult"], 2.5)

    if (
        scores["update_profile"] > 0
        and scores["add_experience"] > 0
        and not is_how_to_cv_question
        and _EXP_BOOST_RE.search(norm)
    ):
        scores["add_experience"] += 0.5
    if scores["toggle_task"] > 0 and scores["check_plan"] > 0:
        if _PLAN_BOOST_RE.search(norm):
            scores["check_plan"] += 0.7
        elif re.search(r"\b(sudah\s+selesai|tandai\s+selesai)\b", norm, re.I):
            scores["toggle_task"] += 0.7

    # Guard against advice questions that merely mention semester/GPA as context
    # (e.g. "kak aku smt 3 daftar magang kecepetan ga sih?" -> career_consult, NOT update_profile)
    if (
        scores["update_profile"] > 0
        and not _PROFILE_VERB_RE.search(norm)
        and (_ADVICE_QUESTION_RE.search(raw) or _ADVICE_QUESTION_RE.search(norm))
        and scores["check_eligibility"] < 1.8
    ):
        scores["update_profile"] *= 0.35
        scores["career_consult"] = max(scores["career_consult"], 2.3)

    # Multi-intent consultation nudge: strong curhat/tips cues keep career_consult primary
    # while Secondary Action Detector extracts embedded profile/navigation/practice actions.
    if (
        scores["career_consult"] >= 2.1
        and _CONSULT_STRONG_RE.search(norm)
        and not re.search(r"\binternsync\b", norm, re.I)
    ):
        scores["career_consult"] += 0.5

    # 3. Check explicit out-of-scope guard
    oos_hit = any(pattern.search(norm) or pattern.search(raw) for pattern in _OOS_PATTERNS)
    has_domain_cue = bool(
        _INTERNSYNC_DOMAIN_CUES.search(norm) or _INTERNSYNC_DOMAIN_CUES.search(raw)
    )

    ranked = sorted(
        ((intent, score) for intent, score in scores.items() if intent != "out_of_scope"),
        key=lambda item: item[1],
        reverse=True,
    )
    best_intent, best_score = ranked[0]
    second_intent, second_score = ranked[1]

    if (oos_hit and best_score < 1.8) or (best_score < 1.1 and not has_domain_cue):
        oos_conf = 0.92 if oos_hit else 0.82
        scores["out_of_scope"] = max(2.0, oos_conf * 2.5)
        return IntentClassification(
            intent="out_of_scope",
            confidence=oos_conf,
            scores=scores,
            top_alternatives=(),
        )

    if best_score < 1.1:
        # Domain keyword appeared, but intent is ambiguous -> request clarification.
        alternatives = tuple(
            intent for intent, sc in ranked[:3] if sc > 0
        ) or ("career_consult", "explain_feature", "navigate")
        return IntentClassification(
            intent=best_intent if best_score > 0 else "explain_feature",
            confidence=0.42,
            scores=scores,
            top_alternatives=alternatives,
        )

    margin = max(0.0, best_score - second_score)
    # Smooth, calibrated confidence in [0.55, 0.96]
    confidence = min(0.96, 0.52 + 0.14 * min(best_score, 3.0) + 0.08 * min(margin, 2.0))
    if (
        second_score >= best_score * 0.85
        and second_score >= 1.5
        and best_intent != "career_consult"
    ):
        confidence = min(confidence, 0.58)

    alternatives = tuple(
        intent for intent, sc in ranked[:3] if sc > 0 and intent != best_intent
    )
    return IntentClassification(
        intent=best_intent,
        confidence=round(confidence, 4),
        scores=scores,
        top_alternatives=alternatives,
    )

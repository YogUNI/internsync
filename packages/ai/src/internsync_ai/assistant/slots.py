"""Deterministic slot extraction backed by schema/skills_taxonomy.yaml (MAT-16)."""

from __future__ import annotations

import re
from functools import lru_cache
from typing import Any

from internsync_ai.normalize.text import fold
from internsync_ai.taxonomy import load_taxonomy

from .intents import AssistantIntent
from .slang_normalizer import NormalizedUtterance

_URL_RE = re.compile(
    r"(?:https?://\S+|(?:www\.|bit\.ly/|forms\.gle/|s\.id/|linktr\.ee/)\S+)",
    re.IGNORECASE,
)
_DAYS_RE = re.compile(r"\b(\d{1,2})\s*hari\b", re.IGNORECASE)
_PERIOD_RE = re.compile(
    r"\b((?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)[a-z]*"
    r"(?:\s*\d{4})?\s*(?:-|–|sampai|sd|s/d|hingga)\s*"
    r"(?:(?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)[a-z]*"
    r"(?:\s*\d{4})?|sekarang|now)"
    r"|(?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)[a-z]*\s*\d{4}"
    r"|\d{4}\s*(?:-|–|sampai|sd|s/d|hingga)\s*(?:\d{4}|sekarang|now)"
    r"|(?:tahun\s+)?20\d{2})\b",
    re.IGNORECASE,
)

_PRESERVE_COMPOUND_MAJORS: tuple[str, ...] = (
    "manajemen bisnis",
    "manajemen pemasaran",
    "manajemen operasional",
    "manajemen sumber daya manusia",
    "rekayasa perangkat lunak",
    "ilmu komputer",
    "sistem komputer",
    "akuntansi keuangan",
)

_PRESERVE_SPECIFIC_SKILLS: frozenset[str] = frozenset(
    {
        "postgresql",
        "mysql",
        "mongodb",
        "sqlite",
        "mariadb",
        "redis",
        "next.js",
        "nuxt.js",
        "vue.js",
        "node.js",
        "express.js",
        "react.js",
        "tailwind css",
        "fastapi",
        "django",
        "laravel",
        "flutter",
        "docker",
        "kubernetes",
        "supabase",
        "prisma",
    }
)

_INDONESIAN_NUM_WORDS: dict[str, int] = {
    "satu": 1,
    "dua": 2,
    "tiga": 3,
    "empat": 4,
    "lima": 5,
    "enam": 6,
    "tujuh": 7,
    "delapan": 8,
    "sembilan": 9,
    "sepuluh": 10,
}

_GPA_FROM_TO_RE = re.compile(
    r"\b(?:ipk|gpa)\b[^.!?\n]{0,40}?\bdari\s+([0-4](?:[.,]\d{1,2})?)\s+"
    r"(?:ke|jadi|menjadi|->|sampai)\s+([0-4](?:[.,]\d{1,2})?)\b",
    re.IGNORECASE,
)
_GPA_FORWARD_DEC_RE = re.compile(
    r"\b(?:ipk|gpa)\b(?:\s+(?!semester\b|smt\b|smstr\b|sem\b)[a-z]+){0,6}"
    r"\s*(?:=|:)?\s*([0-4][.,]\d{1,2})\b",
    re.IGNORECASE,
)
_GPA_FORWARD_INT_RE = re.compile(
    r"\b(?:ipk|gpa)\b(?:\s+(?!semester\b|smt\b|smstr\b|sem\b|hari\b)[a-z]+){0,4}"
    r"\s*(?:=|:)?\s*([0-4])(?![.,]\d|\s*(?:hari|semester|smt|skill|proyek|tahun))\b",
    re.IGNORECASE,
)
_GPA_REVERSED_DEC_RE = re.compile(
    r"(?<!semester\s)(?<!smt\s)\b([0-4][.,]\d{1,2})\b"
    r"(?:\s+(?!semester\b|smt\b)[a-z]+){0,4}\s+(?:ipk|gpa)\b",
    re.IGNORECASE,
)

_SEM_NUM_PAT = r"(\d{1,2}|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)"
_SEMESTER_FROM_TO_RE = re.compile(
    rf"\bdari\s+(?:semester|smt|smstr|sem)\s+{_SEM_NUM_PAT}\s+"
    rf"(?:ke|jadi|menjadi|->)\s+(?:(?:semester|smt|smstr|sem)\s+)?{_SEM_NUM_PAT}\b",
    re.IGNORECASE,
)
_SEMESTER_FROM_TO_ALT_RE = re.compile(
    rf"\b(?:semester|smt|smstr|sem)\b[^.!?\n]{{0,35}}?\bdari\s+{_SEM_NUM_PAT}\s+"
    rf"(?:ke|jadi|menjadi|->)\s+{_SEM_NUM_PAT}\b",
    re.IGNORECASE,
)
_SEMESTER_FORWARD_RE = re.compile(
    rf"\b(?:semester|smt|smstr|sem)\b(?:\s+(?!ipk\b|gpa\b)[a-z]+){{0,6}}"
    rf"\s*(?:=|:)?\s*{_SEM_NUM_PAT}(?![.,]\d)\b",
    re.IGNORECASE,
)

_LIST_STOP_WORDS = frozenset(
    {
        "dan",
        "sama",
        "sm",
        "dengan",
        "atau",
        "serta",
        "dong",
        "bro",
        "kak",
        "min",
        "ya",
        "yaa",
        "nih",
        "sih",
        "aja",
        "saja",
        "aku",
        "saya",
        "gw",
        "gue",
        "ku",
        "profil",
        "profilku",
        "dari",
        "ke",
        "di",
        "jadi",
        "menjadi",
        "sekarang",
        "itu",
        "ini",
        "baru",
        "juga",
        "lagi",
        "tolong",
        "skill",
        "skills",
        "keahlian",
        "keterampilan",
        "minat",
        "minatku",
        "hapus",
        "buang",
        "hilang",
        "hilangkan",
        "hilangin",
        "tambah",
        "tambahin",
        "nambah",
        "ganti",
        "ubah",
        "perbarui",
        "edit",
    }
)


def _parse_small_int(token: str) -> int | None:
    low = token.strip().lower()
    if low.isdigit():
        return int(low)
    return _INDONESIAN_NUM_WORDS.get(low)


def _extract_gpa(raw: str, norm: str) -> float | None:
    for src in (norm, raw):
        m = _GPA_FROM_TO_RE.search(src)
        if m:
            val = float(m.group(2).replace(",", "."))
            if 0.0 <= val <= 4.0:
                return round(val, 2)
    for src in (norm, raw):
        m = _GPA_FORWARD_DEC_RE.search(src)
        if m:
            val = float(m.group(1).replace(",", "."))
            if 0.0 <= val <= 4.0:
                return round(val, 2)
    for src in (norm, raw):
        m = _GPA_REVERSED_DEC_RE.search(src)
        if m:
            val = float(m.group(1).replace(",", "."))
            if 0.0 <= val <= 4.0:
                return round(val, 2)
    for src in (norm, raw):
        m = _GPA_FORWARD_INT_RE.search(src)
        if m:
            val = float(m.group(1))
            if 0.0 <= val <= 4.0:
                return round(val, 2)
    return None


def _extract_semester(raw: str, norm: str) -> int | None:
    for src in (norm, raw):
        m1 = _SEMESTER_FROM_TO_RE.search(src)
        if m1:
            val = _parse_small_int(m1.group(2))
            if val is not None and 1 <= val <= 14:
                return val
        m2 = _SEMESTER_FROM_TO_ALT_RE.search(src)
        if m2:
            val = _parse_small_int(m2.group(2))
            if val is not None and 1 <= val <= 14:
                return val
    for src in (norm, raw):
        fwd = _SEMESTER_FORWARD_RE.search(src)
        if fwd:
            val = _parse_small_int(fwd.group(1))
            if val is not None and 1 <= val <= 14:
                return val
    return None


def _split_freeform_items(segment: str) -> list[str]:
    cleaned = re.sub(r"\b(?:dari|ke|di)\s+profil(?:ku|mu|nya)?\b", " ", segment, flags=re.I)
    cleaned = re.sub(
        r"\b(?:dong|bro+|kak+|min|ya+|nih|sih|aja|tolong|please|pls)\b",
        " ",
        cleaned,
        flags=re.I,
    ).rstrip("?!.")
    parts = re.split(
        r"\s*(?:,|&|\bdan\b|\bsama\b|\bsm\b|\bdengan\b|\bserta\b|\batau\b)\s*",
        cleaned,
        flags=re.I,
    )
    out: list[str] = []
    seen: set[str] = set()
    for part in parts:
        toks = [
            t
            for t in part.strip().lower().strip(":=- ").split()
            if t and t not in _LIST_STOP_WORDS
        ]
        if not toks or len(toks) > 4:
            continue
        item = " ".join(toks)
        if len(item) < 2 or len(item) > 40 or item in seen:
            continue
        seen.add(item)
        out.append(item)
    return out

_DOCUMENT_ALIASES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("cv", ("cv", "curriculum vitae", "resume")),
    ("portofolio", ("portofolio", "portfolio")),
    ("transkrip", ("transkrip", "transkrip nilai", "khs")),
    ("surat_pengantar", ("surat pengantar", "surat pengantar kampus", "surat rekomendasi kampus")),
    ("surat_rekomendasi", ("surat rekomendasi", "rekomendasi dosen")),
    ("ktm", ("ktm", "kartu tanda mahasiswa")),
    ("sertifikat", ("sertifikat",)),
    ("surat_aktif", ("surat aktif", "surat keterangan aktif")),
)

_STATUS_ALIASES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("withdrawn", ("ditarik", "tarik lamaran", "tarik")),
    ("result", ("hasil", "diterima", "ditolak", "offering")),
    ("interview", ("wawancara", "interview", "lolos wawancara", "dipanggil wawancara")),
    (
        "applied",
        (
            "dilamar",
            "sudah dilamar",
            "sudah melamar",
            "sudah lamar",
            "sudah aku lamar",
            "sudah apply",
            "sudah aku apply",
            "sudah submit",
            "apply",
            "submit",
        ),
    ),
    ("ready", ("siap", "siap dilamar", "siap kirim")),
    ("preparing", ("persiapan", "disiapkan")),
    ("saved", ("tersimpan", "simpan")),
)

_ROUTE_ALIASES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("/akun#edit-profil", ("edit profil", "ubah profil")),
    ("/akun#keamanan", ("keamanan",)),
    ("/akun", ("profil", "akun", "pengaturan akun")),
    ("/bedah", ("bedah lowongan", "bedah", "ekstrak lowongan")),
    ("/kelayakan", ("kelayakan", "cek kelayakan")),
    ("/peta", ("peta persiapan", "peta", "roadmap")),
    ("/hasil", ("lembar bedah", "hasil bedah", "hasil")),
    ("/portofolio", ("portofolio", "portfolio", "porto")),
    ("/lowongan", ("lowongan", "eksplor magang", "daftar lowongan")),
    ("/papan", ("papan", "papan lamaran", "kanban", "board")),
    ("/latihan", ("latihan", "ruang latihan")),
    ("/privasi", ("privasi", "kebijakan privasi")),
    ("/mulai", ("onboarding", "mulai", "lengkapi profil")),
    ("/beranda", ("beranda", "home", "dashboard")),
)

_COLLOQUIAL_MAJOR_ALIASES: tuple[tuple[str, str], ...] = (
    ("teknik informatika", "teknik informatika"),
    ("informatika", "teknik informatika"),
    ("ilkom", "ilmu komunikasi"),
    ("dkv", "desain komunikasi visual"),
    ("ti", "teknik informatika"),
    ("if", "teknik informatika"),
    ("si", "sistem informasi"),
    ("hi", "hubungan internasional"),
)

_TOPIC_ALIASES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("privasi", ("privasi", "dikirim ke ai", "data pribadi", "aman", "audio", "suara", "disimpan")),
    ("kelayakan", ("kelayakan", "rumus", "skor", "hitung", "syarat mutlak", "deterministik")),
    ("ekstraksi", ("ekstraksi", "bedah", "kutipan", "poster", "tautan", "tidak disebutkan")),
    ("peta", ("peta", "kalender", "ics", "panduan kampus", "jadwal mundur")),
    ("latihan", ("ruang latihan", "latihan", "star", "tempo", "penguji")),
    ("cara_kerja", ("cara kerja", "cara pakai", "fitur", "internsync")),
)


@lru_cache(maxsize=1)
def _taxonomy_terms() -> tuple[tuple[tuple[str, str], ...], tuple[tuple[str, str], ...]]:
    """Build sorted (longest-first) phrase -> canonical key tables from skills_taxonomy.yaml."""
    raw = load_taxonomy()
    skill_pairs: list[tuple[str, str]] = []
    major_pairs: list[tuple[str, str]] = []

    for row in raw.get("skills", []):
        if not isinstance(row, dict) or not row.get("key"):
            continue
        key = str(row["key"]).strip()
        skill_pairs.append((fold(key), key))
        for alias in row.get("aliases", []) or []:
            folded = fold(str(alias))
            if folded:
                skill_pairs.append((folded, key))

    for row in raw.get("majors", []):
        if not isinstance(row, dict) or not row.get("key"):
            continue
        key = str(row["key"]).strip()
        major_pairs.append((fold(key), key))
        for alias in row.get("aliases", []) or []:
            folded = fold(str(alias))
            if folded:
                major_pairs.append((folded, key))

    for alias_phrase, target_key in _COLLOQUIAL_MAJOR_ALIASES:
        major_pairs.append((alias_phrase, target_key))

    # Deduplicate and sort longest-first so multi-word terms win over short substrings.
    dedup_skills = sorted(dict(skill_pairs).items(), key=lambda item: len(item[0]), reverse=True)
    dedup_majors = sorted(dict(major_pairs).items(), key=lambda item: len(item[0]), reverse=True)
    return tuple(dedup_skills), tuple(dedup_majors)


def _contains_phrase(haystack: str, phrase: str) -> bool:
    if not phrase:
        return False
    escaped = re.escape(phrase)
    return re.search(rf"(?<![a-z0-9.]){escaped}(?![a-z0-9.])", haystack) is not None


def _extract_majors_and_skills(
    text: str,
    *,
    excluded_canonicals: frozenset[str] = frozenset(),
) -> tuple[str | None, list[str]]:
    folded = fold(text)
    skill_terms, major_terms = _taxonomy_terms()

    matched_major: str | None = None
    remaining = folded
    for compound_major in _PRESERVE_COMPOUND_MAJORS:
        if _contains_phrase(folded, compound_major):
            matched_major = compound_major
            remaining = re.sub(
                rf"(?<![a-z0-9]){re.escape(compound_major)}(?![a-z0-9])", " ", remaining
            )
            break

    if matched_major is None:
        for phrase, canonical in major_terms:
            # Guard ultra-short 2-letter acronyms (like "ti", "si", "hi", "pr") behind major cues
            if len(phrase) <= 2 and not re.search(
                rf"\b(?:prodi|jurusan|anak|mahasiswa|dari|kuliah)\b(?:\s+[a-z]+){{0,3}}\s+{re.escape(phrase)}\b",
                folded,
            ):
                continue
            if _contains_phrase(folded, phrase):
                matched_major = canonical
                remaining = re.sub(
                    rf"(?<![a-z0-9]){re.escape(phrase)}(?![a-z0-9])", " ", remaining
                )
                break

    matched_skills: list[str] = []
    seen: set[str] = set(excluded_canonicals)
    masked_canonicals: set[str] = set(excluded_canonicals)
    for phrase, canonical in skill_terms:
        if canonical in masked_canonicals:
            continue
        # Guard bare 1-2 char skills like "r", "c", "go", "js" unless explicitly in skill context
        if len(phrase) <= 2 and not re.search(
            rf"\b(?:skill|keahlian|pakai|menguasai|bahasa)\b.*(?<![a-z0-9.]){re.escape(phrase)}(?![a-z0-9.])",
            remaining,
        ):
            continue
        if _contains_phrase(remaining, phrase):
            kept = phrase if phrase in _PRESERVE_SPECIFIC_SKILLS else canonical
            if kept not in seen:
                seen.add(kept)
                matched_skills.append(kept)
            masked_canonicals.add(canonical)
            remaining = re.sub(
                rf"(?<![a-z0-9.]){re.escape(phrase)}(?![a-z0-9.])", " ", remaining
            )

    return matched_major, matched_skills


def _extract_documents(text: str) -> list[str]:
    folded = fold(text)
    docs: list[str] = []
    for code, aliases in _DOCUMENT_ALIASES:
        if any(_contains_phrase(folded, alias) for alias in aliases):
            docs.append(code)
    return docs


_POSTING_POINTER_WORDS = frozenset(
    {
        "ini",
        "tadi",
        "barusan",
        "terakhir",
        "aku",
        "saya",
        "kamu",
        "yang",
        "apa",
        "saja",
        "lowongan",
        "loker",
        "lowker",
        "lamaran",
        "posisi",
        "magang",
    }
)
_POSTING_QUERY_RE = re.compile(
    r"\b(?:lowongan|loker|lowker|lamaran|posisi|buat|untuk)\s+"
    r"(?:(?:lowongan|loker|lowker|lamaran|posisi)\s+)?"
    r"([a-z0-9][a-z0-9\s&/-]{1,40}?)"
    r"(?=\s+(?:ke|jadi|menjadi|sudah|udh|udah|belum|blm|tadi|barusan|terakhir|ini|"
    r"tidak|gak|ga|nggak|ya|dong|nih|sih|bro|pindahkan|pindahin|geserin|di\s+papan|pada)\b"
    r"|[,?.!]|$)",
    re.IGNORECASE,
)


def _extract_posting_query(raw: str, norm: str) -> str | None:
    for source in (raw, norm):
        match = _POSTING_QUERY_RE.search(source)
        if not match:
            continue
        candidate = re.sub(r"\s+", " ", match.group(1)).strip(" ,?.!").lower()
        # Strip leading wrapper words if nested (e.g. "untuk lowongan frontend intern")
        candidate = re.sub(r"^(?:lowongan|loker|lowker|lamaran|posisi)\s+", "", candidate)
        if not candidate or candidate in _POSTING_POINTER_WORDS:
            continue
        return candidate

    if re.search(r"\b(tadi|barusan|terakhir|ini)\b", norm):
        return "latest"
    return None


def extract_slots(utterance: NormalizedUtterance, intent: AssistantIntent) -> dict[str, Any]:
    """Extract typed, deterministic slots for the predicted intent."""
    raw = utterance.raw.strip()
    norm = utterance.normalized.strip()

    if intent == "update_profile":
        slots: dict[str, Any] = {}
        sem_val = _extract_semester(raw, norm)
        if sem_val is not None:
            slots["semester"] = sem_val
        gpa_val = _extract_gpa(raw, norm)
        if gpa_val is not None:
            slots["gpa"] = gpa_val
        if re.search(r"\b(tingkat\s+akhir|mahasiswa\s+akhir|semester\s+akhir)\b", norm, re.I):
            slots["final_year"] = True

        removed_skills: list[str] = []
        removed_set: set[str] = set()
        cleaned_raw = raw
        remove_match = re.search(
            r"\b(?:hapus|buang|hilang|hilangkan|hilangin|cabut|keluarin|delete|remove)\b"
            r"(?:\s+(?:skill|skills|keahlian|keterampilan))?\s+([^.!?\n;]+)",
            raw,
            re.I,
        )
        if remove_match and re.search(
            r"\b(skill|skills|keahlian|keterampilan|dari\s+profil)\b", raw, re.I
        ):
            seg = re.sub(
                r"\b(?:tambah|nambah|tambahin|semester|smt|ipk|prodi|minat)\b.*$",
                "",
                remove_match.group(1),
                flags=re.I,
            )
            skill_terms, _ = _taxonomy_terms()
            seg_fold = fold(seg)
            for phrase, canonical in skill_terms:
                if canonical in removed_set:
                    continue
                if _contains_phrase(seg_fold, phrase):
                    removed_set.add(canonical)
                    removed_skills.append(canonical)
            for tok in _split_freeform_items(seg):
                if tok not in removed_set:
                    removed_set.add(tok)
                    removed_skills.append(tok)
            cleaned_raw = cleaned_raw.replace(remove_match.group(0), " ")
        if removed_skills:
            slots["skills_remove"] = removed_skills

        interests_match = re.search(
            r"\bminat(?:ku|nya)?\b"
            r"(?:\s+(?:aku|saya|gw|gue|sekarang|itu|jadi|menjadi|ke|adalah|=|:)){0,4}"
            r"\s+([^.!?\n;]+)",
            raw,
            re.I,
        )
        if interests_match:
            tail = re.sub(
                r"\b(?:semester|smt|ipk|gpa|prodi|jurusan|skill|keahlian|dokumen)\b.*$",
                "",
                interests_match.group(1),
                flags=re.I,
            )
            parsed_interests = _split_freeform_items(tail)
            if parsed_interests:
                slots["interests_add"] = parsed_interests
                if not re.search(r"\b(skill|keahlian|keterampilan)\b", raw, re.I):
                    cleaned_raw = cleaned_raw.replace(interests_match.group(0), " ")

        skill_terms, _ = _taxonomy_terms()
        skill_lookup = dict(skill_terms)
        explicit_skills: list[str] = []
        masked_canonicals: set[str] = set(removed_set)

        add_skill_match = re.search(
            r"\b(?:tambah|tambahin|nambah|nambahin|masukin|masukkan|punya|isi)\s+"
            r"(?:skill|skills|keahlian|keterampilan)\s+([^;?!\n]+)",
            raw,
            re.I,
        )
        if add_skill_match:
            seg = re.sub(
                r"\b(?:semester|smt|ipk|gpa|prodi|jurusan|minat|dokumen|hapus|buang)\b.*$",
                "",
                add_skill_match.group(1),
                flags=re.I,
            )
            for tok in _split_freeform_items(seg):
                kept = (
                    tok
                    if tok in _PRESERVE_SPECIFIC_SKILLS
                    else skill_lookup.get(tok, tok)
                )
                if kept not in explicit_skills and kept not in removed_set:
                    explicit_skills.append(kept)
                mapped_parent = skill_lookup.get(tok)
                if mapped_parent:
                    masked_canonicals.add(mapped_parent)
                masked_canonicals.add(kept)
                cleaned_raw = re.sub(
                    rf"(?<![a-z0-9.]){re.escape(tok)}(?![a-z0-9.])",
                    " ",
                    cleaned_raw,
                    flags=re.I,
                )

        major, extra_skills = _extract_majors_and_skills(
            f"{cleaned_raw} {norm if cleaned_raw == raw else ''}",
            excluded_canonicals=frozenset(masked_canonicals),
        )
        if major:
            slots["program_name"] = major
        filtered_skills = [
            *explicit_skills,
            *[s for s in extra_skills if s not in explicit_skills and s not in removed_set],
        ]
        if filtered_skills:
            slots["skills_add"] = filtered_skills
        docs = _extract_documents(norm)
        if docs:
            slots["documents_add"] = docs
        return slots

    if intent == "add_experience":
        slots = {}
        period_match = _PERIOD_RE.search(raw)
        if period_match:
            slots["period"] = re.sub(r"^tahun\s+", "", period_match.group(1), flags=re.I).strip()
        if re.search(r"\b(proyek|project|projek)\b", norm):
            slots["kind"] = "proyek"
        elif re.search(r"\b(organisasi|himpunan|hmj|bem|ukm|panitia|kepanitiaan)\b", norm):
            slots["kind"] = "organisasi"
        elif re.search(r"\b(lomba|kompetisi|hackathon|pkm)\b", norm):
            slots["kind"] = "lomba"
        else:
            slots["kind"] = "magang"

        org_match = re.search(
            r"\b(?:di|at|pada)\s+([A-Za-z0-9.&'\-\s]{2,45}?)"
            r"(?=\s+(?:gw|gue|aku|saya|pernah|pada|selama|dari|jan|feb|mar|apr|mei|"
            r"jun|jul|agu|sep|okt|nov|des|tahun|20\d{2}|masukin|masukkan|tambah|"
            r"catat|dong|bro|ya)|,|$)",
            raw,
            re.I,
        )
        if org_match:
            slots["organization"] = org_match.group(1).strip(" ,.")

        role_match = re.search(
            r"\b(?:pengalaman|proyek|pernah\s+jadi|sebagai|magang|panitia)\s+"
            r"([A-Za-z0-9/&\-\s]{2,45}?)"
            r"(?=\s+(?:di|at|pada|tahun|20\d{2}|jan|feb|mar|apr|mei|jun|jul|agu|"
            r"sep|okt|nov|des|masukin|masukkan|tambah|catat|dong|bro|ya)|,|$)",
            raw,
            re.I,
        )
        if role_match:
            role_val = role_match.group(1).strip(" ,.")
            if role_val.lower() not in {"baru", "aku", "di", "dong", "ya", "bro"}:
                slots["role"] = role_val
        return slots

    if intent == "extract_posting":
        url_match = _URL_RE.search(raw)
        if url_match:
            return {"source_type": "url", "url": url_match.group(0).rstrip(".,);")}
        return {"source_type": "text", "text": raw}

    if intent == "list_urgent":
        days_match = _DAYS_RE.search(norm)
        days = int(days_match.group(1)) if days_match else 3
        return {"days_threshold": max(1, min(30, days))}

    if intent == "move_application":
        slots = {}
        combined_status = f"{raw.lower()} {norm}"
        for status, aliases in _STATUS_ALIASES:
            if any(_contains_phrase(combined_status, alias) for alias in aliases):
                slots["target_status"] = status
                break
        query = _extract_posting_query(raw, norm)
        if query:
            slots["posting_query"] = query
        return slots

    if intent == "toggle_task":
        slots = {"done": not bool(re.search(r"\b(belum\s+selesai|batal\s+selesai)\b", norm))}
        task_match = re.search(
            r"\b(?:selesai|tugas)\s+([a-z0-9\s&-]{2,45}?)(?:\s+(?:untuk|di\s+lowongan|lowongan)|$)",
            norm,
        )
        if task_match:
            candidate = task_match.group(1).strip()
            if candidate and candidate not in {"tugas", "ini", "yang"}:
                slots["task_query"] = candidate
        query = _extract_posting_query(raw, norm)
        if query:
            slots["posting_query"] = query
        return slots

    if intent in {"check_eligibility", "check_plan"}:
        query = _extract_posting_query(raw, norm)
        return {"posting_query": query or "latest"}

    if intent == "navigate":
        combined_nav = f"{raw.lower()} {norm}"
        if re.search(r"\b(upload\s+cv|unggah\s+cv|impor\s+cv)\b", combined_nav):
            return {"route": "/akun#edit-profil", "ui_hint": "upload_cv"}
        if re.search(
            r"\b(ekspor\s+kalender|export\s+kalender|kalender\s*\.?ics|\.ics|ekspor\s+ics)\b",
            combined_nav,
        ):
            return {"route": "/peta", "ui_hint": "export_ics"}
        if re.search(
            r"\b(unduh|download|ekspor|export)\b.*\b(pdf|pptx)\b.*\b(porto|portofolio|portfolio)\b",
            combined_nav,
        ):
            return {"route": "/portofolio", "ui_hint": "export_portfolio"}
        if re.search(
            r"\b(hapus\s+akun|ekspor\s+data|unduh\s+data|keamanan\s+akun)\b", combined_nav
        ):
            return {"route": "/akun#keamanan", "ui_hint": "account_security"}
        for route, aliases in _ROUTE_ALIASES:
            if any(_contains_phrase(combined_nav, alias) for alias in aliases):
                return {"route": route}
        return {"route": "/beranda"}

    if intent == "start_practice":
        slots = {"scenario": "wawancara"}
        if _contains_phrase(norm, "sidang"):
            slots["scenario"] = "sidang"
        elif _contains_phrase(norm, "presentasi"):
            slots["scenario"] = "presentasi"

        for style in ("ramah", "standar", "tegas"):
            if _contains_phrase(norm, style):
                slots["style"] = style
                break
        query = _extract_posting_query(raw, norm)
        if query and query != "latest":
            slots["posting_query"] = query
        return slots

    if intent == "explain_feature":
        for topic, aliases in _TOPIC_ALIASES:
            if any(_contains_phrase(norm, alias) for alias in aliases):
                return {"topic": topic}
        return {"topic": "umum"}

    return {}

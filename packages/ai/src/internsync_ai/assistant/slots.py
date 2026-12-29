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
_SEMESTER_RE = re.compile(
    r"\bsemester\s*(?:(?:aku|saya|gw|sekarang|ke)\s*)*(?:(?:jadi|menjadi|ke|=|:)\s*)?(\d{1,2})\b",
    re.IGNORECASE,
)
_GPA_RE = re.compile(
    r"\bipk\s*(?:aku|saya|gw|sekarang)?\s*(?:jadi|menjadi|ke|=|:)?\s*([0-4][.,]\d{1,2})\b",
    re.IGNORECASE,
)
_DAYS_RE = re.compile(r"\b(\d{1,2})\s*hari\b", re.IGNORECASE)
_PERIOD_RE = re.compile(
    r"\b((?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)[a-z]*\s*\d{4}"
    r"(?:\s*(?:-|sampai|sd|s/d|hingga)\s*(?:(?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)[a-z]*\s*\d{4}|sekarang|now))?"
    r"|\d{4}\s*(?:-|sampai|sd|s/d|hingga)\s*(?:\d{4}|sekarang|now))\b",
    re.IGNORECASE,
)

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
    ("interview", ("wawancara", "interview")),
    ("applied", ("dilamar", "sudah dilamar", "sudah melamar", "sudah aku lamar")),
    ("ready", ("siap", "siap dilamar", "siap kirim")),
    ("preparing", ("persiapan", "disiapkan")),
    ("saved", ("tersimpan", "simpan")),
)

_ROUTE_ALIASES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("/akun#edit-profil", ("edit profil", "ubah profil")),
    ("/akun", ("profil", "akun", "pengaturan akun", "keamanan")),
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

    existing_major_keys = {key for _, key in major_pairs}
    for alias_phrase, target_key in _COLLOQUIAL_MAJOR_ALIASES:
        if target_key in existing_major_keys:
            major_pairs.append((alias_phrase, target_key))

    # Deduplicate and sort longest-first so multi-word terms win over short substrings.
    dedup_skills = sorted(dict(skill_pairs).items(), key=lambda item: len(item[0]), reverse=True)
    dedup_majors = sorted(dict(major_pairs).items(), key=lambda item: len(item[0]), reverse=True)
    return tuple(dedup_skills), tuple(dedup_majors)


def _contains_phrase(haystack: str, phrase: str) -> bool:
    if not phrase:
        return False
    escaped = re.escape(phrase)
    return re.search(rf"(?<![a-z0-9]){escaped}(?![a-z0-9])", haystack) is not None


def _extract_majors_and_skills(text: str) -> tuple[str | None, list[str]]:
    folded = fold(text)
    skill_terms, major_terms = _taxonomy_terms()

    matched_major: str | None = None
    remaining = folded
    for phrase, canonical in major_terms:
        # Guard ultra-short 2-letter acronyms (like "ti", "si", "hi", "pr") behind major cues
        if len(phrase) <= 2 and not re.search(
            rf"\b(?:prodi|jurusan|anak|mahasiswa|dari|kuliah)\s+{re.escape(phrase)}\b",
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
    seen: set[str] = set()
    for phrase, canonical in skill_terms:
        if canonical in seen:
            continue
        # Guard bare 1-2 char skills like "r", "c", "go" unless explicitly in skill context
        if len(phrase) <= 2 and not re.search(
            rf"\b(?:skill|keahlian|pakai|menguasai|bahasa)\b.*\b{re.escape(phrase)}\b",
            remaining,
        ):
            continue
        if _contains_phrase(remaining, phrase):
            seen.add(canonical)
            matched_skills.append(canonical)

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
        sem_match = _SEMESTER_RE.search(norm)
        if sem_match:
            sem = int(sem_match.group(1))
            if 1 <= sem <= 14:
                slots["semester"] = sem
        gpa_match = _GPA_RE.search(norm) or _GPA_RE.search(raw)
        if gpa_match:
            gpa = float(gpa_match.group(1).replace(",", "."))
            if 0.0 <= gpa <= 4.0:
                slots["gpa"] = round(gpa, 2)
        if re.search(r"\b(tingkat\s+akhir|mahasiswa\s+akhir|semester\s+akhir)\b", norm, re.I):
            slots["final_year"] = True
        major, skills = _extract_majors_and_skills(f"{raw} {norm}")
        if major:
            slots["program_name"] = major
        if skills:
            slots["skills_add"] = skills
        docs = _extract_documents(norm)
        if docs:
            slots["documents_add"] = docs
        return slots

    if intent == "add_experience":
        slots = {}
        period_match = _PERIOD_RE.search(raw)
        if period_match:
            slots["period"] = period_match.group(1).strip()
        if re.search(r"\b(proyek|project|projek)\b", norm):
            slots["kind"] = "proyek"
        elif re.search(r"\b(organisasi|himpunan|hmj|bem|ukm|panitia|kepanitiaan)\b", norm):
            slots["kind"] = "organisasi"
        elif re.search(r"\b(lomba|kompetisi|hackathon|pkm)\b", norm):
            slots["kind"] = "lomba"
        else:
            slots["kind"] = "magang"

        org_match = re.search(
            r"\bdi\s+([A-Za-z0-9.&'\-\s]{2,45}?)(?:\s+(?:pada|selama|dari|jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des|\d{4})|$)",
            raw,
            re.I,
        )
        if org_match:
            slots["organization"] = org_match.group(1).strip(" ,.")

        role_match = re.search(
            r"\b(?:magang|proyek|pengalaman|jadi|sebagai)\s+([A-Za-z0-9/&\-\s]{2,45}?)(?:\s+di\b|\s+\d{4}|$)",
            raw,
            re.I,
        )
        if role_match:
            role_val = role_match.group(1).strip(" ,.")
            if role_val.lower() not in {"baru", "aku", "di"}:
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
        for status, aliases in _STATUS_ALIASES:
            if any(_contains_phrase(norm, alias) for alias in aliases):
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
        for route, aliases in _ROUTE_ALIASES:
            if any(_contains_phrase(norm, alias) for alias in aliases):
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

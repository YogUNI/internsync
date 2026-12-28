"""Tier 1 rules: high-precision regex extraction with source offsets (docs/03 §3.2)."""

from __future__ import annotations

import re
from datetime import date
from typing import Any

from internsync_ai.models import (
    JOB_REQUIREMENT_FIELDS,
    Evidence,
    Field,
    FieldStatus,
    JobRequirements,
    missing_field,
)
from internsync_ai.normalize.dates import parse_date
from internsync_ai.normalize.documents import extract_documents
from internsync_ai.normalize.duration import parse_duration
from internsync_ai.normalize.ipk import parse_min_gpa
from internsync_ai.normalize.majors import extract_majors, strip_major_mentions
from internsync_ai.normalize.semester import parse_min_semester
from internsync_ai.normalize.skills import extract_skills

_LINE = re.compile(r"[^\n]+")
_TABLE_DIVIDER = re.compile(r"^\s*\|?\s*[-:]+\s*(?:\|\s*[-:]+\s*)*\|?\s*$")
_DATE_SPAN = re.compile(
    r"\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|"
    r"\d{1,2}\s+[A-Za-z]{3,12}(?:\s+\d{2,4})?|"
    r"[A-Za-z]{3,12}\s+\d{1,2},?\s+\d{4})\b"
)

_POSITION = re.compile(
    r"(?:lowongan\s+magang|rekrutmen\s+magang|posisi|jabatan|position|role)"
    r"\s*[:\-–—|]\s*(.+)",
    re.IGNORECASE,
)
_POSITION_INLINE = re.compile(
    r"(?:we\s+are\s+hiring|hiring|membuka\s+(?:kesempatan|lowongan)\s+magang"
    r"(?:\s+untuk\s+posisi)?|untuk\s+posisi)\s*[:!\-–—]?\s*"
    r"([A-Za-z0-9/&() \-]{3,60}\b(?:Intern(?:ship)?|Trainee))\b",
    re.IGNORECASE,
)
_COMPANY_LABEL = re.compile(
    r"(?:nama\s+perusahaan|perusahaan|company|instansi|organisasi)"
    r"\s*[:\-–—|]\s*(.+)",
    re.IGNORECASE,
)
_COMPANY_NAME = re.compile(
    r"\b(PT|CV)\s+(?:[A-Z][A-Za-z0-9&.\-]*)(?:\s+[A-Z][A-Za-z0-9&.\-]*)*"
)
_LOCATION = re.compile(
    r"(?:lokasi|location|penempatan)\s*[:\-–—|]\s*(.+)", re.IGNORECASE
)
_FIELD_AREA = re.compile(
    r"(?:bidang|departemen|divisi|department)\s*[:\-–—|]\s*(.+)", re.IGNORECASE
)
_DEADLINE = re.compile(
    r"(?:application\s+deadline|batas\s+(?:akhir|pendaftaran|kirim|pengiriman|pengumpulan)"
    r"(?:\s+(?:pendaftaran|lamaran|berkas))?|deadline(?:\s+pendaftaran)?|"
    r"tenggat(?:\s+pendaftaran)?|closing\s+date|last\s+submission|paling\s+lambat|"
    r"ditutup(?:\s+pada)?|tutup|apply\s+before|close\s+on|sebelum)"
    r"\s*[:\-–—|]?\s*([^\n|;]{4,45})",
    re.IGNORECASE,
)
_START = re.compile(
    r"\b(?:tanggal\s+mulai(?:\s+magang)?|mulai\s+(?:magang|kerja|program)|"
    r"awal\s+magang|start\s+date|onboarding|mulai|start)"
    r"\s*[:\-–—|]?\s*([^\n|;]{4,45})",
    re.IGNORECASE,
)
_DURATION = re.compile(
    r"(\d{1,2}(?:[.,]\d{1,2})?(?:\s*[-–—]\s*\d{1,2}(?:[.,]\d{1,2})?)?)\s*"
    r"(bulan|months?|minggu|weeks?|tahun|years?)",
    re.IGNORECASE,
)
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_URL_CONTACT = re.compile(
    r"(?:https?://[^\s<>\"'()|]+|\b(?:bit\.ly|forms\.gle|s\.id|linktr\.ee)/[^\s<>\"'()|]+)",
    re.IGNORECASE,
)
_PHONE = re.compile(r"(?:\+62|62|0)8\d(?:[\s-]?\d){6,11}")
_WORK_MODE = (
    (re.compile(r"\bhybrid\b", re.IGNORECASE), "hybrid"),
    (
        re.compile(
            r"\b(?:remote|wfh|work\s+from\s+home|daring|full\s+online|100%\s+online|"
            r"sepenuhnya\s+online|(?:kerja|magang|pelaksanaan|sistem(?:\s+kerja)?)\s+"
            r"(?:secara\s+)?online|online\s+(?:internship|magang))\b",
            re.IGNORECASE,
        ),
        "remote",
    ),
    (
        re.compile(
            r"\b(?:onsite|on-?site|wfo|work\s+from\s+office|di\s+kantor|tatap\s+muka)\b",
            re.IGNORECASE,
        ),
        "onsite",
    ),
)
_WORK_MODE_PARENS = re.compile(
    r"\s*\(\s*(?:hybrid|onsite|on-?site|wfo|remote|wfh|daring|full\s+online|100%\s+remote)\s*\)\s*$",
    re.IGNORECASE,
)
_PURE_WORK_MODE = re.compile(
    r"^(?:hybrid|onsite|on-?site|wfo|remote|wfh|daring|100%\s+remote|full\s+online)$",
    re.IGNORECASE,
)
_DURATION_EXCLUDE = re.compile(
    r"\b(?:usia|umur|age|pengalaman|experience|berpengalaman|minimal\s+berusia|"
    r"percobaan|probation|evaluasi|berdiri|sejak|garansi|masa\s+berlaku)\b",
    re.IGNORECASE,
)
_DURATION_HINT = re.compile(
    r"\b(?:durasi|duration|selama|periode|lama\s+magang|magang|internship|kontrak\s+magang)\b",
    re.IGNORECASE,
)
_START_REGISTRATION_NOISE = re.compile(
    r"\b(?:pendaftaran\s+mulai|dibuka\s+mulai|mulai\s+dibuka|registrasi\s+mulai)\b",
    re.IGNORECASE,
)
_START_INTERNSHIP_HINT = re.compile(
    r"\b(?:mulai\s+magang|awal\s+magang|mulai\s+kerja|onboarding|tanggal\s+mulai)\b",
    re.IGNORECASE,
)
_PROGRAM_TYPE = (
    (
        re.compile(
            r"\b(wajib\s+kuliah|magang\s+wajib|memenuhi\s+tugas\s+mata\s+kuliah|mbkm)\b",
            re.IGNORECASE,
        ),
        "wajib_kuliah",
    ),
    (
        re.compile(
            r"\b(program\s+magang\s+resmi|program\s+resmi|graduate\s+program)\b",
            re.IGNORECASE,
        ),
        "program_resmi",
    ),
    (
        re.compile(r"\b(magang\s+mandiri|internship\s+mandiri)\b", re.IGNORECASE),
        "mandiri",
    ),
)
_MAJOR_HINT = re.compile(
    r"\b(?:jurusan|program\s+studi|prodi|mahasiswa|terbuka\s+untuk|"
    r"latar\s+belakang|pendidikan|fakultas|major(?:ing)?|degree|students?\s+from)\b",
    re.IGNORECASE,
)
_HEADER_SKIP_LINE = re.compile(
    r"^\s*\|?\s*(?:posisi|jabatan|position|role|perusahaan|company|"
    r"bidang|departemen|divisi|lokasi|location|penempatan|"
    r"benefit|fasilitas|kompensasi|dokumen|berkas)\s*[:\-–—|]",
    re.IGNORECASE,
)
_DOCUMENT_HINT = re.compile(
    r"(dokumen|lampirkan|berkas|kirim|submit|persyaratan|syarat)", re.IGNORECASE
)
_SKILL_HINT = re.compile(
    r"\b(?:menguasai|mahir|kemampuan|skills?|keahlian|kompetensi|syarat|"
    r"terbiasa|memahami|paham|familiar|proficient|experience\s+with|"
    r"knowledge\s+of|mampu\s+menggunakan|kualifikasi|requirements?|"
    r"qualifications?|tech\s+stack|tools)\b",
    re.IGNORECASE,
)
_SKILL_BLOCK_HEADING = re.compile(
    r"^\s*(?:keahlian|skills?|kualifikasi|requirements?|qualifications?|"
    r"persyaratan|kompetensi)\s*[:\-–—]?\s*$",
    re.IGNORECASE,
)
_PREFERRED_HINT = re.compile(
    r"(?:diutamakan|nilai\s+plus|plus\s+point|preferred|bonus|"
    r"menjadi\s+nilai\s+tambah|nilai\s+tambah|nilai\s+lebih|"
    r"nice\s+to\s+have|good\s+to\s+have|akan\s+sangat\s+membantu|"
    r"menjadi\s+keunggulan|advantage|\bplus\s*[:\-–—])",
    re.IGNORECASE,
)
_PREFERRED_BLOCK_HEADING = re.compile(
    r"^\s*(?:nilai\s+tambah|nilai\s+plus|plus\s+point|preferred(?:\s+skills?)?|"
    r"nice\s+to\s+have|diutamakan)\s*[:\-–—]?\s*$",
    re.IGNORECASE,
)


def _lines(text: str) -> list[tuple[int, str]]:
    return [(match.start(), match.group(0)) for match in _LINE.finditer(text)]


def _clean(value: str) -> str:
    return value.split("|")[0].strip(" \t.,;:-–—|")


def _clean_location(value: str) -> str:
    cleaned = _clean(value)
    cleaned = _WORK_MODE_PARENS.sub("", cleaned).strip(" \t.,;:-–—|")
    if not cleaned or _PURE_WORK_MODE.match(cleaned):
        return ""
    return cleaned


def _clean_position(value: str) -> str:
    cleaned = value.split("|")[0].split("@")[0].strip(" \t.,;:-–—|!")
    cleaned = _WORK_MODE_PARENS.sub("", cleaned).strip(" \t.,;:-–—|!")
    return cleaned


def _field(
    value: Any, text: str, start: int, end: int, confidence: float = 0.9
) -> Field[Any]:
    return Field(
        value=value,
        status="ditemukan",
        confidence=confidence,
        evidence=[Evidence(quote=text[start:end], start=start, end=end)],
    )


def _first_label(
    text: str,
    pattern: re.Pattern[str],
    *,
    cleaner: Any = _clean,
) -> Field[Any] | None:
    for offset, line in _lines(text):
        if _TABLE_DIVIDER.match(line):
            continue
        match = pattern.search(line)
        if not match:
            continue
        value = cleaner(match.group(1))
        if not value or _TABLE_DIVIDER.match(value):
            continue
        index = line.find(value, match.start(1))
        if index < 0:
            index = match.start(1)
        start = offset + index
        end = start + len(value)
        return _field(value, text, start, end)
    return None


def _position(text: str) -> Field[Any] | None:
    labeled = _first_label(text, _POSITION, cleaner=_clean_position)
    if labeled is not None:
        return labeled
    for offset, line in _lines(text):
        if _TABLE_DIVIDER.match(line):
            continue
        match = _POSITION_INLINE.search(line)
        if not match:
            continue
        value = _clean_position(match.group(1))
        if not value:
            continue
        index = line.find(value, match.start(1))
        if index < 0:
            index = match.start(1)
        start = offset + index
        end = start + len(value)
        return _field(value, text, start, end, confidence=0.85)
    return None


def _date_field(
    text: str,
    pattern: re.Pattern[str],
    *,
    today: date | None = None,
    confidence: float = 0.9,
    skip_registration_open: bool = False,
) -> Field[Any] | None:
    for offset, line in _lines(text):
        if _TABLE_DIVIDER.match(line):
            continue
        if (
            skip_registration_open
            and _START_REGISTRATION_NOISE.search(line)
            and not _START_INTERNSHIP_HINT.search(line)
        ):
            continue
        for match in pattern.finditer(line):
            phrase = _clean(match.group(1))
            if not phrase:
                continue
            parsed = parse_date(phrase, today=today)
            if parsed is None:
                date_match = _DATE_SPAN.search(phrase)
                if date_match:
                    phrase = date_match.group(0)
                    parsed = parse_date(phrase, today=today)
            if parsed is None:
                continue
            index = line.find(phrase, match.start(1))
            if index < 0:
                index = match.start(1)
            start = offset + index
            end = start + len(phrase)
            status: FieldStatus = "ambigu" if parsed.ambiguous else "ditemukan"
            return Field(
                value=parsed.value.isoformat(),
                status=status,
                confidence=0.6 if parsed.ambiguous else confidence,
                evidence=[Evidence(quote=phrase, start=start, end=end)],
            )
    return None


def _majors(text: str) -> Field[Any] | None:
    values: list[str] = []
    evidence: list[Evidence] = []
    for offset, line in _lines(text):
        if _TABLE_DIVIDER.match(line) or _HEADER_SKIP_LINE.match(line):
            continue
        if not _MAJOR_HINT.search(line):
            continue
        found = extract_majors(line)
        new_items = [item for item in found if item not in values]
        if not new_items:
            continue
        values.extend(new_items)
        stripped = line.strip()
        start = offset + line.find(stripped)
        evidence.append(Evidence(quote=stripped, start=start, end=start + len(stripped)))
    if not values:
        return None
    return Field(value=values, status="ditemukan", confidence=0.8, evidence=evidence)


def _work_mode(text: str) -> Field[Any] | None:
    for pattern, value in _WORK_MODE:
        match = pattern.search(text)
        if match:
            return _field(
                value, text, match.start(), match.end(), confidence=0.85
            )
    return None


def _program_type(text: str) -> Field[Any] | None:
    for pattern, value in _PROGRAM_TYPE:
        match = pattern.search(text)
        if match:
            return _field(value, text, match.start(), match.end(), confidence=0.85)
    return None


def _duration(text: str) -> Field[Any] | None:
    best_fallback: Field[Any] | None = None
    for offset, line in _lines(text):
        for match in _DURATION.finditer(line):
            prefix = line[max(0, match.start() - 48) : match.start()]
            if _DURATION_EXCLUDE.search(prefix):
                continue
            parsed = parse_duration(match.group(0))
            if parsed is None or parsed.months <= 0 or parsed.months > 24:
                continue
            start = offset + match.start()
            end = offset + match.end()
            has_hint = bool(_DURATION_HINT.search(line))
            conf = 0.6 if parsed.ambiguous else (0.9 if has_hint else 0.7)
            candidate = Field(
                value=parsed.months,
                status="ambigu" if parsed.ambiguous else "ditemukan",
                confidence=conf,
                evidence=[
                    Evidence(
                        quote=text[start:end],
                        start=start,
                        end=end,
                    )
                ],
            )
            if has_hint:
                return candidate
            if best_fallback is None:
                best_fallback = candidate
    return best_fallback


def _contact(text: str) -> Field[Any] | None:
    match = _EMAIL.search(text) or _URL_CONTACT.search(text) or _PHONE.search(text)
    if not match:
        return None
    raw = match.group(0)
    cleaned = raw.rstrip(".,;:!?)")
    if not cleaned:
        return None
    start = match.start()
    return _field(cleaned, text, start, start + len(cleaned), confidence=0.9)


_OPTIONAL_DOC_HINT = re.compile(
    r"\b(?:bila\s+ada|jika\s+ada|opsional|optional|nilai\s+plus)\b", re.IGNORECASE
)
_BENEFIT_LINE_HINT = re.compile(
    r"\b(?:benefit|fasilitas|kompensasi|uang\s+saku|stipend|sertifikat\s+magang)\b",
    re.IGNORECASE,
)
_BULLET_LINE = re.compile(r"^\s*(?:[-*•·]|\d+[.)])\s+")


def _documents(text: str) -> Field[Any] | None:
    """Scan document hint lines and immediately following bullet items (skipping optional)."""
    lines = _lines(text)
    values: list[str] = []
    evidence: list[Evidence] = []
    in_doc_block = False

    for offset, line in lines:
        stripped = line.strip()
        if not stripped or _TABLE_DIVIDER.match(line):
            in_doc_block = False
            continue

        is_hint = bool(_DOCUMENT_HINT.search(line))
        is_bullet = bool(_BULLET_LINE.match(line))

        if is_hint:
            in_doc_block = True
        elif in_doc_block and not is_bullet:
            in_doc_block = False

        if not (is_hint or in_doc_block):
            continue
        if _OPTIONAL_DOC_HINT.search(line) and not is_hint:
            continue
        if _BENEFIT_LINE_HINT.search(line) and not is_hint:
            continue

        line_docs = extract_documents(line)
        if not line_docs:
            continue
        new_docs = [doc for doc in line_docs if doc not in values]
        if not new_docs:
            continue
        values.extend(new_docs)
        start = offset + line.find(stripped)
        evidence.append(Evidence(quote=stripped, start=start, end=start + len(stripped)))

    if not values:
        return None
    return Field(value=values, status="ditemukan", confidence=0.8, evidence=evidence)


def _skills(text: str) -> tuple[Field[Any] | None, Field[Any] | None]:
    req_vals: list[str] = []
    req_ev: list[Evidence] = []
    pref_vals: list[str] = []
    pref_ev: list[Evidence] = []
    in_skill_block = False
    in_pref_block = False

    for offset, line in _lines(text):
        stripped = line.strip()
        if not stripped or _TABLE_DIVIDER.match(line):
            in_skill_block = False
            in_pref_block = False
            continue

        if _PREFERRED_BLOCK_HEADING.match(stripped):
            in_pref_block = True
            in_skill_block = False
            continue
        if _SKILL_BLOCK_HEADING.match(stripped):
            in_skill_block = True
            in_pref_block = False
            continue

        is_bullet = bool(_BULLET_LINE.match(line))
        if not is_bullet:
            in_skill_block = False
            in_pref_block = False

        if _HEADER_SKIP_LINE.match(line):
            continue

        cleaned_line = strip_major_mentions(line)
        start = offset + line.find(stripped)
        ev = Evidence(quote=stripped, start=start, end=start + len(stripped))

        pref_match = _PREFERRED_HINT.search(cleaned_line)
        if pref_match:
            before = cleaned_line[: pref_match.start()]
            after = cleaned_line[pref_match.end() :]
            before_skills = extract_skills(before)
            after_skills = extract_skills(after)
            is_suffix_preferred = not after.strip(" .():;-|")
            if is_suffix_preferred and before_skills and not after_skills:
                pref_hits = [
                    v for v in before_skills if v not in pref_vals and v not in req_vals
                ]
                if pref_hits:
                    pref_vals.extend(pref_hits)
                    pref_ev.append(ev)
            else:
                if before_skills and (_SKILL_HINT.search(before) or in_skill_block):
                    req_hits = [v for v in before_skills if v not in req_vals]
                    if req_hits:
                        req_vals.extend(req_hits)
                        req_ev.append(ev)
                pref_hits = [
                    v for v in after_skills if v not in pref_vals and v not in req_vals
                ]
                if pref_hits:
                    pref_vals.extend(pref_hits)
                    pref_ev.append(ev)
            continue

        if in_pref_block:
            pref_hits = [
                v
                for v in extract_skills(cleaned_line)
                if v not in pref_vals and v not in req_vals
            ]
            if pref_hits:
                pref_vals.extend(pref_hits)
                pref_ev.append(ev)
            continue

        if not (_SKILL_HINT.search(cleaned_line) or in_skill_block):
            continue
        if _MAJOR_HINT.search(line) and not _SKILL_HINT.search(cleaned_line):
            continue
        added = [v for v in extract_skills(cleaned_line) if v not in req_vals]
        if added:
            req_vals.extend(added)
            req_ev.append(ev)

    required = (
        Field(value=req_vals, status="ditemukan", confidence=0.8, evidence=req_ev)
        if req_vals
        else None
    )
    preferred = (
        Field(value=pref_vals, status="ditemukan", confidence=0.75, evidence=pref_ev)
        if pref_vals
        else None
    )
    return required, preferred


def tier1_requirements(text: str, *, today: date | None = None) -> JobRequirements:
    """Extract the fields Tier 1 can prove; everything else stays `tidak_disebutkan`."""
    requirements = JobRequirements()

    requirements.position = _position(text) or missing_field()
    requirements.company = (
        _first_label(text, _COMPANY_LABEL)
        or _contact_name(text)
        or missing_field()
    )
    requirements.location = (
        _first_label(text, _LOCATION, cleaner=_clean_location) or missing_field()
    )
    requirements.field_area = _first_label(text, _FIELD_AREA) or missing_field()

    requirements.deadline = _date_field(text, _DEADLINE, today=today) or missing_field()
    requirements.start_date = (
        _date_field(text, _START, today=today, skip_registration_open=True)
        or missing_field()
    )
    requirements.min_semester = parse_min_semester(text)
    requirements.min_gpa = parse_min_gpa(text)

    requirements.accepted_majors = _majors(text) or missing_field()

    documents = _documents(text)
    requirements.required_documents = documents or missing_field()

    required, preferred = _skills(text)
    requirements.required_skills = required or missing_field()
    requirements.preferred_skills = preferred or missing_field()

    requirements.work_mode = _work_mode(text) or missing_field()
    requirements.program_type = _program_type(text) or missing_field()
    requirements.duration_months = _duration(text) or missing_field()
    requirements.contact = _contact(text) or missing_field()

    return requirements


def _contact_name(text: str) -> Field[Any] | None:
    match = _COMPANY_NAME.search(text)
    if not match:
        return None
    value = match.group(0).strip(" .,-")
    return _field(value, text, match.start(), match.start() + len(value))


def tier1(text: str, *, today: date | None = None) -> dict[str, Field[Any]]:
    """Return every one of the 17 fields, using `tidak_disebutkan` for gaps."""
    requirements = tier1_requirements(text, today=today)
    return {name: getattr(requirements, name) for name in JOB_REQUIREMENT_FIELDS}

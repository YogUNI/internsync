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

_POSITION = re.compile(
    r"(?:posisi|jabatan|lowongan)\s*[:\-–—]\s*(.+)", re.IGNORECASE
)
_COMPANY_LABEL = re.compile(
    r"(?:nama\s+perusahaan|perusahaan|company)\s*[:\-–—]\s*(.+)", re.IGNORECASE
)
_COMPANY_NAME = re.compile(
    r"\b(PT|CV)\s+(?:[A-Z][A-Za-z0-9&.\-]*)(?:\s+[A-Z][A-Za-z0-9&.\-]*)*"
)
_LOCATION = re.compile(
    r"(?:lokasi|location|penempatan)\s*[:\-–—]\s*(.+)", re.IGNORECASE
)
_FIELD_AREA = re.compile(
    r"(?:bidang|departemen|divisi)\s*[:\-–—]\s*(.+)", re.IGNORECASE
)
_DEADLINE = re.compile(
    r"(?:batas\s+akhir|deadline|tenggat|ditutup|closing\s+date|apply\s+before)"
    r"\s*(?:pendaftaran)?\s*[:\-–—]?\s*([^\n|;]{4,40})",
    re.IGNORECASE,
)
_START = re.compile(
    r"\b(?:tanggal\s+mulai(?:\s+magang)?|mulai\s+(?:magang|kerja|program)|"
    r"awal\s+magang|start\s+date|onboarding|mulai|start)\s*[:\-–—]?\s*([^\n|;]{4,40})",
    re.IGNORECASE,
)
_DURATION = re.compile(
    r"(\d{1,2}(?:[.,]\d{1,2})?(?:\s*[-–—]\s*\d{1,2}(?:[.,]\d{1,2})?)?)\s*"
    r"(bulan|months?|minggu|weeks?|tahun|years?)",
    re.IGNORECASE,
)
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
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
    r"(jurusan|program\s+studi|prodi|mahasiswa\s+dari)", re.IGNORECASE
)
_DOCUMENT_HINT = re.compile(
    r"(dokumen|lampirkan|berkas|kirim|persyaratan|syarat)", re.IGNORECASE
)
_SKILL_HINT = re.compile(
    r"(menguasai|mahir|kemampuan|skill|keahlian|kompetensi|syarat)", re.IGNORECASE
)
_PREFERRED_HINT = re.compile(
    r"(diutamakan|nilai\s+plus|preferred|bonus|menjadi\s+nilai\s+tambah|nilai\s+tambah)",
    re.IGNORECASE,
)


def _lines(text: str) -> list[tuple[int, str]]:
    return [(match.start(), match.group(0)) for match in _LINE.finditer(text)]


def _clean(value: str) -> str:
    return value.split("|")[0].strip(" \t.,;:-–—")


def _field(
    value: Any, text: str, start: int, end: int, confidence: float = 0.9
) -> Field[Any]:
    return Field(
        value=value,
        status="ditemukan",
        confidence=confidence,
        evidence=[Evidence(quote=text[start:end], start=start, end=end)],
    )


def _first_label(text: str, pattern: re.Pattern[str]) -> Field[Any] | None:
    for offset, line in _lines(text):
        match = pattern.search(line)
        if not match:
            continue
        value = _clean(match.group(1))
        if not value:
            continue
        index = line.find(value, match.start(1))
        if index < 0:
            index = match.start(1)
        start = offset + index
        end = start + len(value)
        return _field(value, text, start, end)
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
        match = pattern.search(line)
        if not match:
            continue
        if (
            skip_registration_open
            and _START_REGISTRATION_NOISE.search(line)
            and not _START_INTERNSHIP_HINT.search(line)
        ):
            continue
        phrase = _clean(match.group(1))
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


def _scan_lines(
    text: str, hint: re.Pattern[str], extractor: Any
) -> tuple[list[str], tuple[int, int]] | None:
    for offset, line in _lines(text):
        if not hint.search(line):
            continue
        values = extractor(line)
        if values:
            start = offset + line.find(line.strip())
            return values, (start, start + len(line.strip()))
    return None


def _list_field(
    text: str, hint: re.Pattern[str], extractor: Any, confidence: float = 0.8
) -> Field[Any] | None:
    found = _scan_lines(text, hint, extractor)
    if found is None:
        return None
    values, (start, end) = found
    return _field(values, text, start, end, confidence)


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
    match = _EMAIL.search(text) or _PHONE.search(text)
    if not match:
        return None
    return _field(match.group(0), text, match.start(), match.end(), confidence=0.9)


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
        if not stripped:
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

    for offset, line in _lines(text):
        cleaned_line = strip_major_mentions(line)
        stripped = line.strip()
        start = offset + line.find(stripped)
        ev = Evidence(quote=stripped, start=start, end=start + len(stripped))

        pref_match = _PREFERRED_HINT.search(cleaned_line)
        if pref_match:
            before = cleaned_line[: pref_match.start()]
            after = cleaned_line[pref_match.end() :]
            before_skills = extract_skills(before)
            after_skills = extract_skills(after)
            is_suffix_preferred = not after.strip(" .():;-")
            if is_suffix_preferred and before_skills and not after_skills:
                pref_hits = [v for v in before_skills if v not in pref_vals]
                if pref_hits:
                    pref_vals.extend(pref_hits)
                    pref_ev.append(ev)
            else:
                if before_skills and _SKILL_HINT.search(before):
                    req_hits = [v for v in before_skills if v not in req_vals]
                    if req_hits:
                        req_vals.extend(req_hits)
                        req_ev.append(ev)
                pref_hits = [v for v in after_skills if v not in pref_vals]
                if pref_hits:
                    pref_vals.extend(pref_hits)
                    pref_ev.append(ev)
            continue

        if not _SKILL_HINT.search(cleaned_line):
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

    requirements.position = _first_label(text, _POSITION) or missing_field()
    requirements.company = (
        _first_label(text, _COMPANY_LABEL)
        or _contact_name(text)
        or missing_field()
    )
    requirements.location = _first_label(text, _LOCATION) or missing_field()
    requirements.field_area = _first_label(text, _FIELD_AREA) or missing_field()

    requirements.deadline = _date_field(text, _DEADLINE, today=today) or missing_field()
    requirements.start_date = (
        _date_field(text, _START, today=today, skip_registration_open=True)
        or missing_field()
    )
    requirements.min_semester = parse_min_semester(text)
    requirements.min_gpa = parse_min_gpa(text)

    majors = _list_field(text, _MAJOR_HINT, extract_majors)
    requirements.accepted_majors = majors or missing_field()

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
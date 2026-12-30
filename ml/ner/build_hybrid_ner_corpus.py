"""Build a clean, leak-free hybrid Indonesian NER training corpus for Notebook 01.

Combines verified public Indonesian job posting datasets (stored locally in `ml/data_raw/`):
1. `alflax77/glints-job-scraping` (Hugging Face, MIT License) — Glints Indonesia postings.
2. `Alifahza30/se-competency-indonesia-` (GitHub) — Glassdoor, Indeed, JobStreet, LinkedIn ID.

Scientific safeguards (docs/03 §3.3, docs/16 §3.5):
- 0% organization overlap with `eval/golden/golden.jsonl` (strict normalized org exclusion).
- Strict deduplication by `(normalized_org, normalized_title)` and text hash.
- Per-organization cap (`max_per_org=3`) to prevent company template overfitting.
- Balanced domain sampling across IT and non-IT fields, prioritizing internship/student roles.
- Exact character-offset span verification combining dataset ground-truth columns + Tier 1 rules.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

csv.field_size_limit(10_000_000)

_REPO_ROOT = Path(__file__).resolve().parents[2]
_AI_SRC = _REPO_ROOT / "packages" / "ai" / "src"
if str(_AI_SRC) not in sys.path:
    sys.path.insert(0, str(_AI_SRC))

from internsync_ai.preprocess import clean as clean_text  # noqa: E402
from internsync_ai.tier1_rules.rules import tier1 as extract_tier1  # noqa: E402
from internsync_ai.tier2_ner.labels import ENTITY_LABELS, FIELD_TO_ENTITY  # noqa: E402

_MOJIBAKE_MAP = {
    "â€“": "-",
    "â€”": "-",
    "â€¢": "•",
    "â€˜": "'",
    "â€™": "'",
    "â€œ": '"',
    "â€\x9d": '"',
    "Â ": " ",
    "Â": "",
}
_ORG_PREFIX_RE = re.compile(r"^(?:pt\.?|cv\.?|tbk\.?|ud\.?|yayasan|perum)\s+", re.IGNORECASE)
_NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")
_PHONE_RE = re.compile(r"(?:\+?62|0)8\d{8,12}")
_INTERN_SIGNAL_RE = re.compile(
    r"\b(?:magang|intern|internship|mahasiswa|semester|ipk|gpa|pkl|kampus\s+merdeka|msib|fresh\s*graduate|tingkat\s+akhir)\b",
    re.IGNORECASE,
)
_INDONESIAN_SIGNAL_RE = re.compile(
    r"\b(?:kualifikasi|persyaratan|minimal|mampu|jurusan|mahasiswa|magang|lamaran|pengalaman|pendidikan|lokasi|posisi|tanggung\s+jawab)\b",
    re.IGNORECASE,
)
_BENEFIT_RE = re.compile(
    r"\b(?:"
    r"uang\s+saku(?:\s+bulanan)?|"
    r"pocket\s+money|"
    r"paid\s+internship|"
    r"sertifikat(?:\s+(?:magang|resmi|intern))?|"
    r"e-?certificate|"
    r"konversi\s+sks|"
    r"mentoring(?:\s+(?:langsung|intensif|profesional))?|"
    r"surat\s+keterangan\s+magang|"
    r"tunjangan(?:\s+(?:transportasi|makan|kesehatan|kehadiran|pulsa|internet))?|"
    r"bpjs(?:\s+(?:kesehatan|ketenagakerjaan))?|"
    r"kesempatan\s+(?:karyawan\s+tetap|full[\s-]?time|diangkat)|"
    r"insentif(?:\s+kinerja)?|"
    r"uang\s+(?:makan|transport(?:asi)?)"
    r")\b",
    re.IGNORECASE,
)
_RARE_SIGNALS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\b(?:ipk|gpa)\b", re.IGNORECASE),
    re.compile(r"\b(?:semester|smt)\b", re.IGNORECASE),
    re.compile(
        r"\b(?:deadline|batas\s+(?:akhir|pendaftaran|kirim)|paling\s+lambat|ditutup|apply\s+before)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:cv|portofolio|portfolio|transkrip|khs|surat\s+pengantar|ktm)\b",
        re.IGNORECASE,
    ),
    re.compile(r"\b(?:\d+\s*bulan|\d+\s*months?)\b", re.IGNORECASE),
    re.compile(r"(?:@[\w.-]+\.[a-z]{2,}|https?://|bit\.ly|forms\.gle)", re.IGNORECASE),
    re.compile(
        r"\b(?:diutamakan|nilai\s+tambah|plus\s+point|nice\s+to\s+have|preferred)\b",
        re.IGNORECASE,
    ),
    _BENEFIT_RE,
)

# Varied natural posting layouts so IndoBERT learns content semantics, not 1 rigid template.
_HEADER_TEMPLATES: tuple[str, ...] = (
    "{title} - {company}\nLokasi: {location} | Bidang: {field}\n{body}",
    "Lowongan {title} di {company} ({location})\nKategori: {field}\n\n{body}",
    "Posisi: {title}\nPerusahaan: {company}\nPenempatan: {location}\nDivisi: {field}\n\n{body}",
    "{company} membuka posisi {title} ({field}) di {location}.\n\n{body}",
)


def _fix_mojibake(text: str) -> str:
    out = text
    for bad, good in _MOJIBAKE_MAP.items():
        if bad in out:
            out = out.replace(bad, good)
    return clean_text(out)


def normalize_org_key(org: str) -> str:
    """Strict canonical organization key for leak checking and capping."""
    cleaned = _ORG_PREFIX_RE.sub("", org.strip().casefold())
    cleaned = re.sub(r"\b(?:tbk|persero|indonesia|group|ltd|inc)\b", "", cleaned)
    return _NON_ALNUM_RE.sub(" ", cleaned).strip()


def load_golden_org_keys(golden_path: Path) -> set[str]:
    """Return both raw and canonical org keys present in Golden Set."""
    keys: set[str] = set()
    if not golden_path.is_file():
        return keys
    for line in golden_path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        item = json.loads(line)
        raw_org = str(item.get("org") or "").strip().casefold()
        if raw_org:
            keys.add(re.sub(r"\s+", " ", raw_org))
            norm = normalize_org_key(raw_org)
            if norm:
                keys.add(norm)
        # Also protect company field inside labels
        labels = item.get("labels")
        if isinstance(labels, dict):
            comp = labels.get("company")
            if isinstance(comp, dict) and comp.get("value"):
                cval = str(comp["value"]).strip().casefold()
                keys.add(re.sub(r"\s+", " ", cval))
                cnorm = normalize_org_key(cval)
                if cnorm:
                    keys.add(cnorm)
    return keys


def _is_golden_org(org: str, golden_keys: set[str]) -> bool:
    raw = re.sub(r"\s+", " ", org.strip().casefold())
    norm = normalize_org_key(org)
    return bool((raw and raw in golden_keys) or (norm and norm in golden_keys))


def _find_exact_span(
    text: str,
    needle: str,
    occupied: list[tuple[int, int]],
) -> tuple[int, int] | None:
    cand = needle.strip()
    if len(cand) < 2:
        return None
    lower_text = text.casefold()
    lower_cand = cand.casefold()
    start = 0
    while True:
        idx = lower_text.find(lower_cand, start)
        if idx < 0:
            return None
        end = idx + len(cand)
        # Respect word boundaries for short alphanumeric tokens like "R", "C", "Go", "IT"
        if len(cand) <= 4 and cand.isalnum():
            before_ok = idx == 0 or not text[idx - 1].isalnum()
            after_ok = end == len(text) or not text[end].isalnum()
            if not (before_ok and after_ok):
                start = idx + 1
                continue
        if not any(not (end <= os or idx >= oe) for os, oe in occupied):
            return idx, end
        start = idx + 1


def annotate_posting_spans(
    text: str,
    *,
    title: str,
    company: str,
    location: str,
    field_area: str,
    explicit_skills: list[str],
) -> list[dict[str, Any]]:
    """Build verified non-overlapping character spans from Tier 1 rules + dataset metadata."""
    spans: list[dict[str, Any]] = []
    occupied: list[tuple[int, int]] = []

    def _add(start: int, end: int, label: str) -> None:
        if label not in ENTITY_LABELS:
            return
        if not (0 <= start < end <= len(text)):
            return
        if any(not (end <= os or start >= oe) for os, oe in occupied):
            return
        spans.append({"start": start, "end": end, "label": label})
        occupied.append((start, end))

    # 1. Exact ground-truth metadata spans from dataset columns (highest precision for core headers)
    for value, label in (
        (title, "POSITION"),
        (company, "COMPANY"),
        (location, "LOCATION"),
        (field_area, "FIELD"),
    ):
        found = _find_exact_span(text, value, occupied)
        if found:
            _add(found[0], found[1], label)

    # 2. High-precision Tier 1 rules for all student eligibility & posting fields
    tier1_fields = extract_tier1(text)
    for field_name, field_obj in tier1_fields.items():
        entity = FIELD_TO_ENTITY.get(field_name)
        if not entity or field_obj.status != "ditemukan":
            continue
        for ev in field_obj.evidence:
            if 0 <= ev.start < ev.end <= len(text):
                _add(ev.start, ev.end, entity)
            elif ev.quote:
                found = _find_exact_span(text, ev.quote, occupied)
                if found:
                    _add(found[0], found[1], entity)

    # 3. High-precision Indonesian internship BENEFIT spans
    for match in _BENEFIT_RE.finditer(text):
        _add(match.start(), match.end(), "BENEFIT")

    # 4. Ground-truth skill tags from Glints `job_requirements` column (when present in text)
    for skill in sorted(set(explicit_skills), key=len, reverse=True):
        found = _find_exact_span(text, skill, occupied)
        if found:
            _add(found[0], found[1], "SKILL_REQUIRED")

    spans.sort(key=lambda s: s["start"])
    return spans


def _sanitize_text(text: str) -> str:
    # Mask personal mobile numbers while preserving corporate domains/URLs for CONTACT learning.
    return _PHONE_RE.sub("[nomor_disamarkan]", text)


def _compose_posting(
    *,
    idx: int,
    title: str,
    company: str,
    location: str,
    field_area: str,
    skills_list: list[str],
    body_raw: str,
) -> str:
    body = _sanitize_text(_fix_mojibake(body_raw))
    if skills_list:
        skills_joined = ", ".join(skills_list[:10])
        if skills_joined.casefold() not in body.casefold():
            body = f"{body}\n\nKeterampilan dibutuhkan: {skills_joined}"
    # Truncate overly verbose corporate boilerplate to keep within IndoBERT 384/512 window.
    if len(body) > 2200:
        body = body[:2200].rsplit(" ", 1)[0]
    template = _HEADER_TEMPLATES[idx % len(_HEADER_TEMPLATES)]
    return template.format(
        title=_fix_mojibake(title),
        company=_fix_mojibake(company),
        location=_fix_mojibake(location) or "Indonesia",
        field=_fix_mojibake(field_area) or "Umum",
        body=body,
    ).strip()


def _parse_glints_rows(path: Path) -> list[dict[str, Any]]:
    if not path.is_file():
        return []
    out: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8", errors="replace", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            title = (row.get("job_title") or "").strip()
            company = (row.get("company_name") or "").strip()
            location = (row.get("location") or "").strip()
            field_area = (row.get("category_scraped") or "").strip()
            job_type = (row.get("job_type") or "").strip().upper()
            reqs = (row.get("job_requirements") or "").strip()
            resp = (row.get("job_responsibilities") or "").strip()
            if not title or not company or len(resp) < 120:
                continue
            skills = [s.strip() for s in reqs.split(",") if 2 <= len(s.strip()) <= 45]
            is_intern = job_type == "INTERNSHIP" or bool(
                _INTERN_SIGNAL_RE.search(f"{title} {resp}")
            )
            is_id = bool(_INDONESIAN_SIGNAL_RE.search(resp))
            out.append(
                {
                    "source": "glints_mit",
                    "title": title,
                    "company": company,
                    "location": location,
                    "field_area": field_area,
                    "skills": skills,
                    "body": resp,
                    "is_intern": is_intern,
                    "is_id": is_id,
                }
            )
    return out


def _parse_se_competency_rows(path: Path) -> list[dict[str, Any]]:
    if not path.is_file():
        return []
    out: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8-sig", errors="replace", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            title = (row.get("job_title") or "").strip()
            company = (row.get("company") or "").strip()
            location = (row.get("location") or "").strip()
            desc = (row.get("job_description") or "").strip()
            sumber = (row.get("sumber") or "portal_id").strip()
            if not title or not company or len(desc) < 120:
                continue
            is_intern = bool(_INTERN_SIGNAL_RE.search(f"{title} {desc}"))
            is_id = bool(_INDONESIAN_SIGNAL_RE.search(desc))
            out.append(
                {
                    "source": f"se_comp_{sumber.lower()}",
                    "title": title,
                    "company": company,
                    "location": location,
                    "field_area": "Teknologi Informasi",
                    "skills": [],
                    "body": desc,
                    "is_intern": is_intern,
                    "is_id": is_id,
                }
            )
    return out


def build_hybrid_ner_corpus(
    *,
    glints_csv: Path,
    se_comp_csv: Path,
    golden_path: Path,
    out_jsonl: Path,
    stats_path: Path | None = None,
    target_total: int = 2200,
    max_per_org: int = 3,
    min_spans: int = 4,
    seed: int = 42,
) -> dict[str, Any]:
    """Filter, deduplicate, leak-check, auto-span, and write `train_postings_hybrid.jsonl`."""
    golden_keys = load_golden_org_keys(golden_path)
    candidates = _parse_glints_rows(glints_csv) + _parse_se_competency_rows(se_comp_csv)
    if not candidates:
        raise FileNotFoundError(
            f"Dataset mentah tidak ditemukan di {glints_csv} atau {se_comp_csv}"
        )

    rng = random.Random(seed)
    rng.shuffle(candidates)

    def _rare_signal_score(item: dict[str, Any]) -> int:
        blob = f"{item['title']} {item['body']}"
        return sum(1 for pat in _RARE_SIGNALS if pat.search(blob))

    # Reserve multi-portal quota from SE-Competency (Glassdoor/Indeed/JobStreet/LinkedIn)
    # and rank all candidates by rare-entity richness + internship/Indonesian priority.
    se_cands = [c for c in candidates if c["source"].startswith("se_comp_")]
    glints_cands = [c for c in candidates if not c["source"].startswith("se_comp_")]

    def _rank_key(item: dict[str, Any]) -> tuple[int, int]:
        rare = _rare_signal_score(item)
        tier = (
            0
            if (item["is_intern"] and item["is_id"])
            else 1
            if item["is_intern"]
            else 2
            if item["is_id"]
            else 3
        )
        # Prioritize rare-entity-rich internship postings first, then Indonesian postings
        if item["is_intern"]:
            return (0, -rare * 10 + tier)
        if rare >= 3 and item["is_id"]:
            return (1, -rare * 10)
        return (2 + tier, -rare)

    se_cands.sort(key=_rank_key)
    glints_cands.sort(key=_rank_key)
    # Interleave multi-portal SE-Competency postings into the front pool (~220 quota)
    ordered_candidates = se_cands[:260] + glints_cands + se_cands[260:]

    seen_pair: set[tuple[str, str]] = set()
    seen_hash: set[str] = set()
    org_counts: Counter[str] = Counter()
    field_counts: Counter[str] = Counter()
    source_counts: Counter[str] = Counter()
    entity_counts: Counter[str] = Counter()
    intern_selected = 0
    dropped_golden = 0
    records: list[dict[str, Any]] = []

    max_per_field = max(250, target_total // 6)

    for idx, cand in enumerate(ordered_candidates):
        if len(records) >= target_total:
            break

        org_raw = cand["company"]
        if _is_golden_org(org_raw, golden_keys):
            dropped_golden += 1
            continue

        org_key = normalize_org_key(org_raw)
        if not org_key or org_counts[org_key] >= max_per_org:
            continue

        pair_key = (org_key, re.sub(r"\s+", " ", cand["title"].casefold()))
        if pair_key in seen_pair:
            continue

        field_key = (cand["field_area"] or "Umum").strip()
        # Enforce domain diversity on non-internship general postings
        if not cand["is_intern"] and field_counts[field_key] >= max_per_field:
            continue

        text = _compose_posting(
            idx=idx,
            title=cand["title"],
            company=cand["company"],
            location=cand["location"],
            field_area=field_key,
            skills_list=cand["skills"],
            body_raw=cand["body"],
        )
        if not (120 <= len(text) <= 3200):
            continue

        text_hash = hashlib.sha256(text.casefold().encode("utf-8")).hexdigest()[:16]
        if text_hash in seen_hash:
            continue

        spans = annotate_posting_spans(
            text,
            title=cand["title"],
            company=cand["company"],
            location=cand["location"],
            field_area=field_key,
            explicit_skills=cand["skills"],
        )
        unique_labels = {s["label"] for s in spans}
        if len(spans) < min_spans or len(unique_labels) < 3:
            continue

        rec_id = f"hyb-{len(records) + 1:05d}"
        records.append(
            {
                "id": rec_id,
                "org": org_raw,
                "lang": "id" if cand["is_id"] else "mixed",
                "format": "daftar",
                "source": cand["source"],
                "is_intern_signal": cand["is_intern"],
                "text": text,
                "spans": spans,
            }
        )
        seen_pair.add(pair_key)
        seen_hash.add(text_hash)
        org_counts[org_key] += 1
        field_counts[field_key] += 1
        source_counts[cand["source"]] += 1
        if cand["is_intern"]:
            intern_selected += 1
        for s in spans:
            entity_counts[s["label"]] += 1

    out_jsonl.parent.mkdir(parents=True, exist_ok=True)
    out_jsonl.write_text(
        "\n".join(json.dumps(r, ensure_ascii=False) for r in records) + "\n",
        encoding="utf-8",
        newline="\n",
    )

    stats = {
        "total_candidates_scanned": len(candidates),
        "total_records_written": len(records),
        "unique_organizations": len(org_counts),
        "intern_or_student_signal_records": intern_selected,
        "dropped_golden_org_overlap": dropped_golden,
        "golden_org_overlap_verified": 0,
        "source_distribution": dict(source_counts.most_common()),
        "top_fields": dict(field_counts.most_common(12)),
        "entity_span_counts": {k: entity_counts.get(k, 0) for k in ENTITY_LABELS},
    }
    if stats_path is not None:
        stats_path.parent.mkdir(parents=True, exist_ok=True)
        stats_path.write_text(
            json.dumps(stats, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
            newline="\n",
        )
    return stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Build hybrid Indonesian NER training corpus for Notebook 01."
    )
    parser.add_argument(
        "--glints-csv",
        type=Path,
        default=_REPO_ROOT / "ml" / "data_raw" / "glints_dataset.csv",
    )
    parser.add_argument(
        "--se-comp-csv",
        type=Path,
        default=_REPO_ROOT / "ml" / "data_raw" / "se_competency_jobs_cleaned_v2.csv",
    )
    parser.add_argument(
        "--golden",
        type=Path,
        default=_REPO_ROOT / "eval" / "golden" / "golden.jsonl",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=_REPO_ROOT / "ml" / "data_raw" / "train_postings_hybrid.jsonl",
    )
    parser.add_argument(
        "--stats",
        type=Path,
        default=_REPO_ROOT / "ml" / "artifacts" / "hybrid_ner_corpus_stats.json",
    )
    parser.add_argument("--target-total", type=int, default=2200)
    parser.add_argument("--max-per-org", type=int, default=3)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args(argv)

    stats = build_hybrid_ner_corpus(
        glints_csv=args.glints_csv,
        se_comp_csv=args.se_comp_csv,
        golden_path=args.golden,
        out_jsonl=args.out,
        stats_path=args.stats,
        target_total=args.target_total,
        max_per_org=args.max_per_org,
        seed=args.seed,
    )
    print(json.dumps(stats, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())

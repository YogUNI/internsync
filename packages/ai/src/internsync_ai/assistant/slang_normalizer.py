"""Indonesian slang, informal morphology, and protected-domain normalizer (MAT-16, MAT-23)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache

from internsync_ai.normalize.text import fold
from internsync_ai.taxonomy import load_taxonomy

# Authentic Indonesian student chat slang & campus abbreviations (colloquial -> canonical).
SLANG_MAP: dict[str, str] = {
    "gw": "aku",
    "gue": "aku",
    "gua": "aku",
    "w": "aku",
    "aq": "aku",
    "akuu": "aku",
    "sy": "aku",
    "saya": "aku",
    "lu": "kamu",
    "lo": "kamu",
    "loe": "kamu",
    "elu": "kamu",
    "km": "kamu",
    "smt": "semester",
    "smstr": "semester",
    "smtr": "semester",
    "sem": "semester",
    "smester": "semester",
    "porto": "portofolio",
    "portof": "portofolio",
    "portfolio": "portofolio",
    "loker": "lowongan",
    "lowker": "lowongan",
    "lowngan": "lowongan",
    "mepet": "tenggat dekat",
    "deket": "dekat",
    "dl": "tenggat",
    "deadline": "tenggat",
    "dedline": "tenggat",
    "tlg": "tolong",
    "tolongin": "tolong",
    "bantuin": "tolong",
    "bntu": "tolong",
    "plis": "tolong",
    "pls": "tolong",
    "pindahin": "pindahkan",
    "geserin": "pindahkan",
    "geser": "pindahkan",
    "pindah": "pindahkan",
    "ubahin": "ubah",
    "gantiin": "ubah",
    "editin": "ubah",
    "updatein": "perbarui",
    "updet": "perbarui",
    "update": "perbarui",
    "udh": "sudah",
    "udah": "sudah",
    "dah": "sudah",
    "sdh": "sudah",
    "blm": "belum",
    "blom": "belum",
    "belom": "belum",
    "yg": "yang",
    "sm": "dengan",
    "sma": "dengan",
    "sama": "dengan",
    "dg": "dengan",
    "dgn": "dengan",
    "nambah": "tambah",
    "nambahin": "tambah",
    "tambahin": "tambah",
    "tmbh": "tambah",
    "masukin": "tambah",
    "gaskeun": "mulai",
    "gass": "mulai",
    "gas": "mulai",
    "yuk": "mulai",
    "kelar": "selesai",
    "beres": "selesai",
    "done": "selesai",
    "centang": "selesai",
    "centangin": "selesai",
    "ceklis": "selesai",
    "checklist": "selesai",
    "batalin": "batal",
    "cancel": "batal",
    "urungin": "batal",
    "undo": "batal",
    "gak": "tidak",
    "ga": "tidak",
    "nggak": "tidak",
    "ngga": "tidak",
    "engga": "tidak",
    "enggak": "tidak",
    "gk": "tidak",
    "tdk": "tidak",
    "kagak": "tidak",
    "bkn": "bukan",
    "kalo": "kalau",
    "klo": "kalau",
    "kl": "kalau",
    "bgt": "sangat",
    "banget": "sangat",
    "cekin": "cek",
    "ngecek": "cek",
    "periksa": "cek",
    "liat": "lihat",
    "liatin": "lihat",
    "lihatin": "lihat",
    "bukain": "buka",
    "bukak": "buka",
    "profile": "profil",
    "profill": "profil",
    "interview": "wawancara",
    "intv": "wawancara",
    "intrv": "wawancara",
    "latian": "latihan",
    "lathan": "latihan",
    "board": "papan",
    "kanban": "papan",
    "roadmap": "peta",
    "penglmn": "pengalaman",
    "pnglmn": "pengalaman",
    "mgng": "magang",
    "skali": "sekali",
    "cm": "cuma",
    "cma": "cuma",
    "cman": "cuma",
    "msh": "masih",
    "degdegan": "grogi",
    "ngeblank": "grogi",
    "blank": "grogi",
    "exp": "pengalaman",
    "experience": "pengalaman",
    "project": "proyek",
    "projek": "proyek",
    "jurusan": "prodi",
    "jrsn": "prodi",
    "keahlian": "skill",
    "keterampilan": "skill",
    "skills": "skill",
    "gpa": "ipk",
    "berkas": "dokumen",
    "dok": "dokumen",
    "intern": "magang",
    "internship": "magang",
    "tkt": "tingkat",
    "skrg": "sekarang",
    "skr": "sekarang",
    "gmn": "bagaimana",
    "gimana": "bagaimana",
    "gmna": "bagaimana",
    "knp": "kenapa",
    "knpa": "kenapa",
    "bisa": "bisa",
    "bs": "bisa",
    "utk": "untuk",
    "buat": "untuk",
    "dr": "dari",
    "di": "di",
    "ke": "ke",
    "aja": "saja",
    "aj": "saja",
    "nih": "",
    "dong": "",
    "donk": "",
    "dng": "",
    "bro": "",
    "min": "",
    "kak": "",
    "cuy": "",
    "sih": "",
    "deh": "",
    "ya": "",
    "yaa": "",
}

# Verified roots for layered informal Indonesian morphological stripping (MAT-23).
_MORPH_ROOTS: dict[str, str] = {
    "cek": "cek",
    "ubah": "ubah",
    "ganti": "ubah",
    "edit": "ubah",
    "pindah": "pindahkan",
    "geser": "pindahkan",
    "tambah": "tambah",
    "masuk": "tambah",
    "siap": "siapkan",
    "kerja": "kerjakan",
    "lihat": "lihat",
    "liat": "lihat",
    "batal": "batal",
    "urung": "batal",
    "buka": "buka",
    "hapus": "hapus",
    "rapi": "rapikan",
    "bantu": "tolong",
    "tolong": "tolong",
    "daftar": "daftar",
    "lamar": "lamar",
    "kirim": "kirim",
    "simpan": "simpan",
    "simpen": "simpan",
    "bedah": "bedah",
    "ekstrak": "ekstrak",
    "atur": "atur",
    "isi": "isi",
    "susun": "susun",
    "selesai": "selesai",
    "selesain": "selesai",
    "centang": "selesai",
    "cari": "cari",
    "tanya": "tanya",
    "latih": "latihan",
    "tarik": "tarik",
    "perbarui": "perbarui",
    "update": "perbarui",
    "catat": "catat",
    "bikin": "bikin",
    "jawab": "jawab",
    "pilih": "pilih",
    "banding": "bandingkan",
    "tulis": "tulis",
    "kumpul": "kumpulkan",
    "urus": "urus",
    "minta": "minta",
    "tunjuk": "tunjukkan",
    "kasih": "berikan",
}

# Domain vocabulary eligible for bounded Damerau-Levenshtein (distance <= 1, len >= 5).
DOMAIN_VOCAB: tuple[str, ...] = (
    "semester",
    "portofolio",
    "lowongan",
    "tenggat",
    "pindahkan",
    "kelayakan",
    "wawancara",
    "presentasi",
    "sidang",
    "latihan",
    "profil",
    "pengalaman",
    "proyek",
    "dokumen",
    "privasi",
    "beranda",
    "papan",
    "selesai",
    "batal",
    "tambah",
    "perbarui",
    "hapus",
    "bandingkan",
    "kalender",
    "syarat",
    "lamaran",
    "persiapan",
    "dilamar",
    "tersimpan",
    "ditarik",
    "transkrip",
    "sertifikat",
    "tingkat",
    "akhir",
    "siapkan",
    "kerjakan",
    "rekomendasi",
)

# Static protected technical/campus/document/OOS tokens that must NEVER be over-normalized.
_BASE_PROTECTED_TOKENS: frozenset[str] = frozenset(
    {
        # Document & academic acronyms
        "cv",
        "ktm",
        "khs",
        "sks",
        "ipk",
        "kp",
        "pkl",
        "msib",
        "bumn",
        "fhci",
        "wfo",
        "wfh",
        "ats",
        "star",
        "pdf",
        "ics",
        "hr",
        "hrd",
        # Short technical / major acronyms vulnerable to external slang dicts
        "si",
        "ti",
        "if",
        "hi",
        "dkv",
        "ilkom",
        "pr",
        "go",
        "r",
        "c",
        "ui",
        "ux",
        "it",
        "qa",
        "ai",
        "ml",
        "api",
        "sql",
        "git",
        "css",
        "html",
        "php",
        "js",
        "ts",
        "seo",
        "sem",
        "erp",
        "sap",
        "crm",
        "nda",
        # Popular tools / stacks / companies
        "react",
        "python",
        "docker",
        "figma",
        "excel",
        "tableau",
        "laravel",
        "flutter",
        "golang",
        "fastapi",
        "nextjs",
        "nodejs",
        "typescript",
        "javascript",
        "canva",
        "notion",
        "mysql",
        "postgres",
        "mongodb",
        "redis",
        "github",
        "gitlab",
        "linux",
        "kotlin",
        "swift",
        "pandas",
        "numpy",
        "pytorch",
        "sklearn",
        "linkedin",
        "behance",
        "raksa",
        "gojek",
        "tokopedia",
        "shopee",
        "telkom",
        "bri",
        "bca",
        "mandiri",
        "pertamina",
        # OOS anchor words (never spell-correct into domain vocab)
        "bitcoin",
        "cuaca",
        "makalah",
        "skripsi",
        "resep",
        "film",
        "musik",
        "saham",
        "kripto",
    }
)

_URL_RE = re.compile(
    r"(?:https?://\S+|(?:www\.|bit\.ly/|forms\.gle/|s\.id/|linktr\.ee/)\S+)",
    re.IGNORECASE,
)
_STRETCH_RE = re.compile(r"([a-z])\1{2,}", re.IGNORECASE)
_DOUBLE_TAIL_RE = re.compile(r"([a-z])\1$", re.IGNORECASE)
_TOKEN_RE = re.compile(r"__url\d+__|[a-z0-9]+(?:[.,/+-][a-z0-9]+)*", re.IGNORECASE)
_REDUPLICATION_RE = re.compile(r"^([a-z]{3,})2$", re.IGNORECASE)
_CLITIC_RE = re.compile(r"^([a-z]{3,}?)(?:nya|ku|mu|lah|kah)$", re.IGNORECASE)
_VERB_SUFFIX_RE = re.compile(r"^([a-z]{3,}?)(?:kan|in|an)$", re.IGNORECASE)


@lru_cache(maxsize=1)
def protected_domain_tokens() -> frozenset[str]:
    """Automatic Protected Domain Blocklist built from schema/skills_taxonomy.yaml + acronyms.

    Prevents external slang dictionaries, affix strippers, and typo correctors from
    corrupting domain skills, majors, document codes, or technical abbreviations.
    """
    tokens: set[str] = set(_BASE_PROTECTED_TOKENS)
    try:
        raw = load_taxonomy()
    except (FileNotFoundError, ValueError, OSError):
        return frozenset(tokens)

    for section in ("skills", "majors"):
        for row in raw.get(section, []) or []:
            if not isinstance(row, dict):
                continue
            candidates = [str(row.get("key") or "")]
            candidates.extend(str(a) for a in (row.get("aliases") or []))
            for entry in candidates:
                folded = fold(entry)
                if not folded:
                    continue
                parts = folded.split()
                if len(parts) == 1 and parts[0]:
                    tokens.add(parts[0])
    return frozenset(tokens)


def is_protected_domain_token(token: str) -> bool:
    """Return True if token is protected from external slang over-normalization or typo edits."""
    return token.strip().lower() in protected_domain_tokens()


@dataclass(frozen=True)
class SlangReplacement:
    source: str
    target: str
    kind: str  # "slang" | "stretch" | "typo" | "morphology"


@dataclass(frozen=True)
class NormalizedUtterance:
    raw: str
    normalized: str
    tokens: tuple[str, ...]
    replacements: tuple[SlangReplacement, ...]


def _damerau_levenshtein_le_1(a: str, b: str) -> bool:
    """Fast check for optimal string alignment distance <= 1 (insert/delete/sub/transpose)."""
    if a == b:
        return True
    la, lb = len(a), len(b)
    if abs(la - lb) > 1:
        return False

    if la == lb:
        diffs = [i for i in range(la) if a[i] != b[i]]
        if len(diffs) == 1:
            return True
        if len(diffs) == 2:
            i, j = diffs
            return j == i + 1 and a[i] == b[j] and a[j] == b[i]
        return False

    # Ensure a is shorter by 1
    if la > lb:
        a, b = b, a
        la, lb = lb, la

    i = j = 0
    skipped = False
    while i < la and j < lb:
        if a[i] == b[j]:
            i += 1
            j += 1
        elif not skipped:
            skipped = True
            j += 1
        else:
            return False
    return True


def _squeeze_stretched(token: str) -> str:
    """Collapse 3+ repeated letters (e.g. 'mepetttt' -> 'mepet', 'gassss' -> 'gas')."""
    if not token.isalpha() or len(token) < 3:
        return token
    squeezed = _STRETCH_RE.sub(r"\1", token)
    # Handle colloquial doubled final consonant when base word exists in SLANG_MAP/DOMAIN_VOCAB
    if squeezed == token and _DOUBLE_TAIL_RE.search(token):
        candidate = token[:-1]
        if candidate in SLANG_MAP or candidate in DOMAIN_VOCAB:
            return candidate
    return squeezed


_PHRASE_PRE_REPLACEMENTS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\bsm\s+skali\b", re.IGNORECASE), "sama sekali"),
    (re.compile(r"\bsm\s+sekali\b", re.IGNORECASE), "sama sekali"),
    (re.compile(r"\bdeg[\s-]+degan\b", re.IGNORECASE), "grogi"),
)

# Standard common Indonesian words protected from edit-distance <= 1 domain typo corruption
# (e.g. preventing "sedang" -> "sidang" or "bidang" -> "sidang").
_COMMON_PROTECTED_WORDS: frozenset[str] = frozenset(
    {
        "sedang",
        "bidang",
        "datang",
        "pulang",
        "terang",
        "kurang",
        "barang",
        "orang",
        "sekarang",
        "memang",
        "bilang",
        "hilang",
        "siang",
        "saran",
        "bulan",
        "bukan",
        "tahun",
        "mulai",
        "teman",
        "tanya",
        "bantu",
        "punya",
        "dalam",
        "kapan",
        "harus",
        "terus",
        "sudah",
        "belum",
        "untuk",
        "dapat",
        "semua",
        "hanya",
        "kalau",
        "karena",
        "tidak",
        "boleh",
        "pilih",
        "pakai",
        "masuk",
        "keluar",
        "jalan",
        "waktu",
        "tempat",
        "benar",
        "salah",
        "cepat",
        "dekat",
        "bagus",
        "susah",
        "mudah",
        "berat",
        "besar",
        "kecil",
        "banyak",
        "sering",
        "jarang",
        "kantor",
        "kampus",
        "kuliah",
        "dosen",
        "nilai",
        "tugas",
        "kelas",
        "ujian",
        "lulus",
        "kerja",
        "biaya",
        "daftar",
        "pesan",
        "kirim",
        "jawab",
        "cerita",
        "butuh",
        "ingin",
        "cukup",
        "masih",
        "tetap",
        "lewat",
        "halaman",
        "fitur",
        "sistem",
        "status",
        "fungsi",
        "proses",
        "bagian",
        "contoh",
        "sumber",
        "materi",
        "hasil",
        "tujuan",
        "target",
        "jadwal",
        "minggu",
    }
)


def _correct_domain_typo(token: str) -> str | None:
    """Apply distance <= 1 typo fix ONLY to >= 5-letter alphabetic tokens matching domain vocab."""
    if not token.isalpha() or len(token) < 5:
        return None
    if (
        token in _COMMON_PROTECTED_WORDS
        or is_protected_domain_token(token)
        or token in SLANG_MAP
        or token in DOMAIN_VOCAB
    ):
        return None
    for vocab in DOMAIN_VOCAB:
        if abs(len(vocab) - len(token)) <= 1 and _damerau_levenshtein_le_1(token, vocab):
            return vocab
    return None


def _lookup_morph_root(stem: str) -> str | None:
    """Map a candidate root stem to its canonical form if verified."""
    if stem in _MORPH_ROOTS:
        return _MORPH_ROOTS[stem]
    if stem in SLANG_MAP and SLANG_MAP[stem]:
        return SLANG_MAP[stem]
    if stem in DOMAIN_VOCAB:
        return stem
    return None


def _strip_informal_morphology(token: str) -> str | None:
    """Layered Indonesian informal affix & clitic analyzer (MAT-23).

    Handles stacked combinations such as:
    - ngecekin -> cek
    - ngubahinnya -> ubah
    - dipindahin -> pindahkan
    - nyiapin -> siapkan
    - dikerjain / ngerjain -> kerjakan
    - dibatalkannya -> batal
    - ngelihatin -> lihat
    """
    if not token.isalpha() or len(token) < 5:
        return None
    if is_protected_domain_token(token) or token in SLANG_MAP or token in DOMAIN_VOCAB:
        return None

    # Step 1: Collect candidate stems after peeling outer clitics (-nya/-ku/-mu/-lah/-kah)
    stage_clitic: list[str] = [token]
    clitic_match = _CLITIC_RE.match(token)
    if clitic_match:
        stem = clitic_match.group(1)
        direct = _lookup_morph_root(stem)
        if direct is not None:
            return direct
        # Also handle possessive + typo (e.g. "teggatnya" -> "tenggat")
        stem_fix = _correct_domain_typo(stem)
        if stem_fix is not None:
            return stem_fix
        stage_clitic.append(stem)

    # Step 2: Peel informal verb suffixes (-in/-kan/-an) on each clitic-peeled candidate
    stage_suffix: list[str] = []
    for cand in stage_clitic:
        stage_suffix.append(cand)
        suf_match = _VERB_SUFFIX_RE.match(cand)
        if suf_match:
            inner = suf_match.group(1)
            # Handle double-i / dropped-i stems like "nyelesain" or "ngerapiin" -> "rapi"
            stage_suffix.append(inner)
            if inner.endswith("i") and len(inner) >= 4:
                stage_suffix.append(inner[:-1])
            if cand.endswith("in") and not inner.endswith("i"):
                stage_suffix.append(f"{inner}i")
            if inner.endswith("ja"):
                stage_suffix.append(f"{inner}")  # e.g. kerja
            direct = _lookup_morph_root(inner)
            if direct is not None:
                return direct

    # Step 3: Peel informal prefixes (nge-, ng-, ny-, di-, ke-) with nasal restoration.
    # For `di-`, only strip when an informal suffix/clitic was also peeled so standard
    # formal passives like "dikirim", "disimpan", or "ditarik" remain intact.
    had_suffix = len(stage_suffix) > 1 or len(stage_clitic) > 1
    for cand in stage_suffix:
        if cand.startswith("nge") and len(cand) >= 6:
            root = cand[3:]
            for alt in (root, f"k{root}", f"s{root}"):
                found = _lookup_morph_root(alt)
                if found is not None:
                    return found
        if cand.startswith("ng") and len(cand) >= 5:
            root = cand[2:]
            for alt in (root, f"k{root}"):
                found = _lookup_morph_root(alt)
                if found is not None:
                    return found
        if cand.startswith("ny") and len(cand) >= 5:
            root = cand[2:]
            for alt in (f"s{root}", root):
                found = _lookup_morph_root(alt)
                if found is not None:
                    return found
        if had_suffix and cand.startswith("di") and len(cand) >= 5:
            root = cand[2:]
            found = _lookup_morph_root(root)
            if found is not None:
                return found
        if had_suffix and cand.startswith("ke") and len(cand) >= 6:
            root = cand[2:]
            found = _lookup_morph_root(root)
            if found is not None:
                return found

    return None


def normalize_slang(raw_text: str) -> NormalizedUtterance:
    """Normalize Indonesian student slang, reduplication, morphology, and bounded typos."""
    text = raw_text.strip()
    if not text:
        return NormalizedUtterance(raw=raw_text, normalized="", tokens=(), replacements=())

    # Temporarily mask URLs so normalization never alters links.
    urls: list[str] = []

    def _stash_url(match: re.Match[str]) -> str:
        idx = len(urls)
        urls.append(match.group(0))
        return f" __url{idx}__ "

    masked = _URL_RE.sub(_stash_url, text)
    for phrase_re, phrase_target in _PHRASE_PRE_REPLACEMENTS:
        masked = phrase_re.sub(phrase_target, masked)
    raw_tokens = _TOKEN_RE.findall(masked)

    out_tokens: list[str] = []
    replacements: list[SlangReplacement] = []

    for tok in raw_tokens:
        low = tok.lower()
        if low.startswith("__url") and low.endswith("__"):
            idx_str = low[5:-2]
            if idx_str.isdigit() and int(idx_str) < len(urls):
                out_tokens.append(urls[int(idx_str)])
                continue

        current = low

        # Handle Indonesian colloquial digit reduplication (e.g. "buru2" -> "buru", "cek2" -> "cek")
        redup = _REDUPLICATION_RE.match(current)
        if redup and not is_protected_domain_token(current):
            base = redup.group(1)
            replacements.append(SlangReplacement(source=current, target=base, kind="morphology"))
            current = base

        squeezed = _squeeze_stretched(current)
        if squeezed != current:
            replacements.append(SlangReplacement(source=current, target=squeezed, kind="stretch"))
            current = squeezed

        if current in SLANG_MAP:
            mapped = SLANG_MAP[current]
            if mapped != current:
                replacements.append(
                    SlangReplacement(source=current, target=mapped, kind="slang")
                )
            if mapped:
                out_tokens.extend(mapped.split())
            continue

        morph = _strip_informal_morphology(current)
        if morph is not None and morph != current:
            replacements.append(SlangReplacement(source=current, target=morph, kind="morphology"))
            out_tokens.extend(morph.split())
            continue

        typo_fix = _correct_domain_typo(current)
        if typo_fix is not None:
            replacements.append(SlangReplacement(source=current, target=typo_fix, kind="typo"))
            out_tokens.append(typo_fix)
            continue

        out_tokens.append(current)

    normalized = " ".join(out_tokens).strip()
    return NormalizedUtterance(
        raw=raw_text,
        normalized=normalized,
        tokens=tuple(out_tokens),
        replacements=tuple(replacements),
    )

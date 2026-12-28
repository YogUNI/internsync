"""Indonesian student slang, abbreviation, and bounded typo normalizer (MAT-16)."""

from __future__ import annotations

import re
from dataclasses import dataclass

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
)

# Protected technical/domain words that should never be spell-corrected away.
_PROTECTED_TOKENS: frozenset[str] = frozenset(
    {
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
        "raksa",
        "gojek",
        "tokopedia",
        "shopee",
        "telkom",
        "bri",
        "bca",
        "mandiri",
        "pertamina",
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
_POSSESSIVE_RE = re.compile(r"^([a-z]{3,})(?:nya|ku|mu)$", re.IGNORECASE)


@dataclass(frozen=True)
class SlangReplacement:
    source: str
    target: str
    kind: str  # "slang" | "stretch" | "typo"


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


def _correct_domain_typo(token: str) -> str | None:
    """Apply distance <= 1 typo fix ONLY to >= 5-letter alphabetic tokens matching domain vocab."""
    if not token.isalpha() or len(token) < 5:
        return None
    if token in _PROTECTED_TOKENS or token in SLANG_MAP or token in DOMAIN_VOCAB:
        return None
    for vocab in DOMAIN_VOCAB:
        if abs(len(vocab) - len(token)) <= 1 and _damerau_levenshtein_le_1(token, vocab):
            return vocab
    return None


def normalize_slang(raw_text: str) -> NormalizedUtterance:
    """Normalize Indonesian student slang, stretching, and bounded typos while preserving URLs."""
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

        squeezed = _squeeze_stretched(low)
        if squeezed != low:
            replacements.append(SlangReplacement(source=low, target=squeezed, kind="stretch"))

        # Strip Indonesian colloquial possessive suffix (-nya/-ku/-mu) when base is known
        poss_match = _POSSESSIVE_RE.match(squeezed)
        if poss_match and squeezed not in SLANG_MAP and squeezed not in DOMAIN_VOCAB:
            stem = poss_match.group(1)
            if stem in SLANG_MAP or stem in DOMAIN_VOCAB:
                replacements.append(SlangReplacement(source=squeezed, target=stem, kind="slang"))
                squeezed = stem
            else:
                stem_fix = _correct_domain_typo(stem)
                if stem_fix is not None:
                    replacements.append(
                        SlangReplacement(source=squeezed, target=stem_fix, kind="typo")
                    )
                    squeezed = stem_fix

        if squeezed in SLANG_MAP:
            mapped = SLANG_MAP[squeezed]
            if mapped != squeezed:
                replacements.append(
                    SlangReplacement(source=squeezed, target=mapped, kind="slang")
                )
            if mapped:
                out_tokens.extend(mapped.split())
            continue

        typo_fix = _correct_domain_typo(squeezed)
        if typo_fix is not None:
            replacements.append(SlangReplacement(source=squeezed, target=typo_fix, kind="typo"))
            out_tokens.append(typo_fix)
            continue

        out_tokens.append(squeezed)

    normalized = " ".join(out_tokens).strip()
    return NormalizedUtterance(
        raw=raw_text,
        normalized=normalized,
        tokens=tuple(out_tokens),
        replacements=tuple(replacements),
    )

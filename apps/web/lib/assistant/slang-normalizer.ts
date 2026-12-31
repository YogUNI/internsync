/**
 * Browser-local Indonesian student slang, informal morphology, and protected-domain normalizer.
 * Mirror of packages/ai/src/internsync_ai/assistant/slang_normalizer.py (MAT-16, MAT-23).
 */

import skillsData from "@/lib/data/skills.json";

import type { SlangReplacement } from "./action-protocol";

export const SLANG_MAP: Record<string, string> = {
  gw: "aku",
  gue: "aku",
  gua: "aku",
  w: "aku",
  aq: "aku",
  akuu: "aku",
  sy: "aku",
  saya: "aku",
  lu: "kamu",
  lo: "kamu",
  loe: "kamu",
  elu: "kamu",
  km: "kamu",
  smt: "semester",
  smstr: "semester",
  smtr: "semester",
  sem: "semester",
  smester: "semester",
  porto: "portofolio",
  portof: "portofolio",
  portfolio: "portofolio",
  loker: "lowongan",
  lowker: "lowongan",
  lowngan: "lowongan",
  mepet: "tenggat dekat",
  deket: "dekat",
  dl: "tenggat",
  deadline: "tenggat",
  dedline: "tenggat",
  tlg: "tolong",
  tolongin: "tolong",
  bantuin: "tolong",
  bntu: "tolong",
  plis: "tolong",
  pls: "tolong",
  pindahin: "pindahkan",
  geserin: "pindahkan",
  geser: "pindahkan",
  pindah: "pindahkan",
  ubahin: "ubah",
  gantiin: "ubah",
  editin: "ubah",
  updatein: "perbarui",
  updet: "perbarui",
  update: "perbarui",
  udh: "sudah",
  udah: "sudah",
  dah: "sudah",
  sdh: "sudah",
  blm: "belum",
  blom: "belum",
  belom: "belum",
  yg: "yang",
  sm: "dengan",
  sma: "dengan",
  sama: "dengan",
  dg: "dengan",
  dgn: "dengan",
  nambah: "tambah",
  nambahin: "tambah",
  tambahin: "tambah",
  tmbh: "tambah",
  masukin: "tambah",
  gaskeun: "mulai",
  gass: "mulai",
  gas: "mulai",
  yuk: "mulai",
  kelar: "selesai",
  beres: "selesai",
  done: "selesai",
  centang: "selesai",
  centangin: "selesai",
  ceklis: "selesai",
  checklist: "selesai",
  batalin: "batal",
  cancel: "batal",
  urungin: "batal",
  undo: "batal",
  gak: "tidak",
  ga: "tidak",
  nggak: "tidak",
  ngga: "tidak",
  engga: "tidak",
  enggak: "tidak",
  gk: "tidak",
  tdk: "tidak",
  kagak: "tidak",
  bkn: "bukan",
  kalo: "kalau",
  klo: "kalau",
  kl: "kalau",
  bgt: "sangat",
  banget: "sangat",
  cekin: "cek",
  ngecek: "cek",
  periksa: "cek",
  liat: "lihat",
  liatin: "lihat",
  lihatin: "lihat",
  bukain: "buka",
  bukak: "buka",
  profile: "profil",
  profill: "profil",
  interview: "wawancara",
  intv: "wawancara",
  intrv: "wawancara",
  latian: "latihan",
  lathan: "latihan",
  board: "papan",
  kanban: "papan",
  roadmap: "peta",
  penglmn: "pengalaman",
  pnglmn: "pengalaman",
  mgng: "magang",
  skali: "sekali",
  cm: "cuma",
  cma: "cuma",
  cman: "cuma",
  msh: "masih",
  degdegan: "grogi",
  ngeblank: "grogi",
  blank: "grogi",
  exp: "pengalaman",
  experience: "pengalaman",
  project: "proyek",
  projek: "proyek",
  jurusan: "prodi",
  jrsn: "prodi",
  keahlian: "skill",
  keterampilan: "skill",
  skills: "skill",
  gpa: "ipk",
  berkas: "dokumen",
  dok: "dokumen",
  intern: "magang",
  internship: "magang",
  tkt: "tingkat",
  skrg: "sekarang",
  skr: "sekarang",
  gmn: "bagaimana",
  gimana: "bagaimana",
  gmna: "bagaimana",
  knp: "kenapa",
  knpa: "kenapa",
  bs: "bisa",
  utk: "untuk",
  buat: "untuk",
  dr: "dari",
  aja: "saja",
  aj: "saja",
  nih: "",
  dong: "",
  donk: "",
  dng: "",
  bro: "",
  min: "",
  kak: "",
  cuy: "",
  sih: "",
  deh: "",
  ya: "",
  yaa: "",
};

const MORPH_ROOTS: Record<string, string> = {
  cek: "cek",
  ubah: "ubah",
  ganti: "ubah",
  edit: "ubah",
  pindah: "pindahkan",
  geser: "pindahkan",
  tambah: "tambah",
  masuk: "tambah",
  siap: "siapkan",
  kerja: "kerjakan",
  lihat: "lihat",
  liat: "lihat",
  batal: "batal",
  urung: "batal",
  buka: "buka",
  hapus: "hapus",
  rapi: "rapikan",
  bantu: "tolong",
  tolong: "tolong",
  daftar: "daftar",
  lamar: "lamar",
  kirim: "kirim",
  simpan: "simpan",
  simpen: "simpan",
  bedah: "bedah",
  ekstrak: "ekstrak",
  atur: "atur",
  isi: "isi",
  susun: "susun",
  selesai: "selesai",
  selesain: "selesai",
  centang: "selesai",
  cari: "cari",
  tanya: "tanya",
  latih: "latihan",
  tarik: "tarik",
  perbarui: "perbarui",
  update: "perbarui",
  catat: "catat",
  bikin: "bikin",
  jawab: "jawab",
  pilih: "pilih",
  banding: "bandingkan",
  tulis: "tulis",
  kumpul: "kumpulkan",
  urus: "urus",
  minta: "minta",
  tunjuk: "tunjukkan",
  kasih: "berikan",
};

export const DOMAIN_VOCAB = [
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
] as const;

const DOMAIN_VOCAB_SET = new Set<string>(DOMAIN_VOCAB);

type TaxonomyRow = { key?: string; aliases?: string[] };

export const PROTECTED_DOMAIN_TOKENS: ReadonlySet<string> = (() => {
  const set = new Set<string>([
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
    "bitcoin",
    "cuaca",
    "makalah",
    "skripsi",
    "resep",
    "film",
    "musik",
    "saham",
    "kripto",
  ]);
  const raw = skillsData as { skills?: TaxonomyRow[]; majors?: TaxonomyRow[] };
  for (const list of [raw.skills ?? [], raw.majors ?? []]) {
    for (const row of list) {
      const entries = [row.key ?? "", ...(row.aliases ?? [])];
      for (const item of entries) {
        const cleaned = item.trim().toLowerCase().replace(/[^a-z0-9\s]/g, " ");
        const parts = cleaned.split(/\s+/).filter(Boolean);
        if (parts.length === 1) set.add(parts[0]);
      }
    }
  }
  return set;
})();

export function isProtectedDomainToken(token: string): boolean {
  return PROTECTED_DOMAIN_TOKENS.has(token.trim().toLowerCase());
}

const URL_RE = /(?:https?:\/\/\S+|(?:www\.|bit\.ly\/|forms\.gle\/|s\.id\/|linktr\.ee\/)\S+)/gi;
const TOKEN_RE = /__url\d+__|[a-z0-9]+(?:[.,/+-][a-z0-9]+)*/gi;
const STRETCH_RE = /([a-z])\1{2,}/gi;
const DOUBLE_TAIL_RE = /([a-z])\1$/i;
const REDUPLICATION_RE = /^([a-z]{3,})2$/i;
const CLITIC_RE = /^([a-z]{3,}?)(?:nya|ku|mu|lah|kah)$/i;
const VERB_SUFFIX_RE = /^([a-z]{3,}?)(?:kan|in|an)$/i;

export type NormalizedUtterance = {
  raw: string;
  normalized: string;
  tokens: string[];
  replacements: SlangReplacement[];
};

function isDamerauLe1(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;

  if (la === lb) {
    const diffs: number[] = [];
    for (let i = 0; i < la; i += 1) {
      if (a[i] !== b[i]) diffs.push(i);
    }
    if (diffs.length === 1) return true;
    if (diffs.length === 2) {
      const [i, j] = diffs;
      return j === i + 1 && a[i] === b[j] && a[j] === b[i];
    }
    return false;
  }

  const shorter = la < lb ? a : b;
  const longer = la < lb ? b : a;
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < shorter.length && j < longer.length) {
    if (shorter[i] === longer[j]) {
      i += 1;
      j += 1;
    } else if (!skipped) {
      skipped = true;
      j += 1;
    } else {
      return false;
    }
  }
  return true;
}

function squeezeStretched(token: string): string {
  if (!/^[a-z]+$/.test(token) || token.length < 3) return token;
  const squeezed = token.replace(STRETCH_RE, "$1");
  if (squeezed === token && DOUBLE_TAIL_RE.test(token)) {
    const candidate = token.slice(0, -1);
    if (candidate in SLANG_MAP || DOMAIN_VOCAB_SET.has(candidate)) {
      return candidate;
    }
  }
  return squeezed;
}

const PHRASE_PRE_REPLACEMENTS: [RegExp, string][] = [
  [/\bsm\s+skali\b/gi, "sama sekali"],
  [/\bsm\s+sekali\b/gi, "sama sekali"],
  [/\bdeg[\s-]+degan\b/gi, "grogi"],
];

// Standard common Indonesian words protected from edit-distance <= 1 domain typo corruption
// (e.g. preventing "sedang" -> "sidang" or "bidang" -> "sidang").
const COMMON_PROTECTED_WORDS = new Set<string>([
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
]);

function correctDomainTypo(token: string): string | null {
  if (!/^[a-z]+$/.test(token) || token.length < 5) return null;
  if (
    COMMON_PROTECTED_WORDS.has(token) ||
    isProtectedDomainToken(token) ||
    token in SLANG_MAP ||
    DOMAIN_VOCAB_SET.has(token)
  ) {
    return null;
  }
  for (const vocab of DOMAIN_VOCAB) {
    if (Math.abs(vocab.length - token.length) <= 1 && isDamerauLe1(token, vocab)) {
      return vocab;
    }
  }
  return null;
}

function lookupMorphRoot(stem: string): string | null {
  if (stem in MORPH_ROOTS) return MORPH_ROOTS[stem];
  if (stem in SLANG_MAP && SLANG_MAP[stem]) return SLANG_MAP[stem];
  if (DOMAIN_VOCAB_SET.has(stem)) return stem;
  return null;
}

function stripInformalMorphology(token: string): string | null {
  if (!/^[a-z]+$/.test(token) || token.length < 5) return null;
  if (isProtectedDomainToken(token) || token in SLANG_MAP || DOMAIN_VOCAB_SET.has(token)) {
    return null;
  }

  const stageClitic: string[] = [token];
  const clitic = CLITIC_RE.exec(token);
  if (clitic) {
    const stem = clitic[1];
    const direct = lookupMorphRoot(stem);
    if (direct) return direct;
    const stemFix = correctDomainTypo(stem);
    if (stemFix) return stemFix;
    stageClitic.push(stem);
  }

  const stageSuffix: string[] = [];
  for (const cand of stageClitic) {
    stageSuffix.push(cand);
    const suf = VERB_SUFFIX_RE.exec(cand);
    if (suf) {
      const inner = suf[1];
      stageSuffix.push(inner);
      if (inner.endsWith("i") && inner.length >= 4) {
        stageSuffix.push(inner.slice(0, -1));
      }
      if (cand.endsWith("in") && !inner.endsWith("i")) {
        stageSuffix.push(`${inner}i`);
      }
      const direct = lookupMorphRoot(inner);
      if (direct) return direct;
    }
  }

  const hadSuffix = stageSuffix.length > 1 || stageClitic.length > 1;
  for (const cand of stageSuffix) {
    if (cand.startsWith("nge") && cand.length >= 6) {
      const root = cand.slice(3);
      for (const alt of [root, `k${root}`, `s${root}`]) {
        const found = lookupMorphRoot(alt);
        if (found) return found;
      }
    }
    if (cand.startsWith("ng") && cand.length >= 5) {
      const root = cand.slice(2);
      for (const alt of [root, `k${root}`]) {
        const found = lookupMorphRoot(alt);
        if (found) return found;
      }
    }
    if (cand.startsWith("ny") && cand.length >= 5) {
      const root = cand.slice(2);
      for (const alt of [`s${root}`, root]) {
        const found = lookupMorphRoot(alt);
        if (found) return found;
      }
    }
    if (hadSuffix && cand.startsWith("di") && cand.length >= 5) {
      const found = lookupMorphRoot(cand.slice(2));
      if (found) return found;
    }
    if (hadSuffix && cand.startsWith("ke") && cand.length >= 6) {
      const found = lookupMorphRoot(cand.slice(2));
      if (found) return found;
    }
  }

  return null;
}

export function normalizeSlang(rawText: string): NormalizedUtterance {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { raw: rawText, normalized: "", tokens: [], replacements: [] };
  }

  const urls: string[] = [];
  let masked = trimmed.replace(URL_RE, (match) => {
    const idx = urls.length;
    urls.push(match);
    return ` __url${idx}__ `;
  });
  for (const [phraseRe, replacement] of PHRASE_PRE_REPLACEMENTS) {
    masked = masked.replace(phraseRe, replacement);
  }

  const rawTokens = masked.match(TOKEN_RE) ?? [];
  const outTokens: string[] = [];
  const replacements: SlangReplacement[] = [];

  for (const tok of rawTokens) {
    const low = tok.toLowerCase();
    if (low.startsWith("__url") && low.endsWith("__")) {
      const idx = Number(low.slice(5, -2));
      if (Number.isInteger(idx) && idx >= 0 && idx < urls.length) {
        outTokens.push(urls[idx]);
        continue;
      }
    }

    let current = low;

    const redup = REDUPLICATION_RE.exec(current);
    if (redup && !isProtectedDomainToken(current)) {
      const base = redup[1];
      replacements.push({ source: current, target: base, kind: "morphology" });
      current = base;
    }

    const squeezed = squeezeStretched(current);
    if (squeezed !== current) {
      replacements.push({ source: current, target: squeezed, kind: "stretch" });
      current = squeezed;
    }

    if (current in SLANG_MAP) {
      const mapped = SLANG_MAP[current];
      if (mapped !== current) {
        replacements.push({ source: current, target: mapped, kind: "slang" });
      }
      if (mapped) {
        outTokens.push(...mapped.split(" "));
      }
      continue;
    }

    const morph = stripInformalMorphology(current);
    if (morph && morph !== current) {
      replacements.push({ source: current, target: morph, kind: "morphology" });
      outTokens.push(...morph.split(" "));
      continue;
    }

    const typoFix = correctDomainTypo(current);
    if (typoFix) {
      replacements.push({ source: current, target: typoFix, kind: "typo" });
      outTokens.push(typoFix);
      continue;
    }

    outTokens.push(current);
  }

  return {
    raw: rawText,
    normalized: outTokens.join(" ").trim(),
    tokens: outTokens,
    replacements,
  };
}

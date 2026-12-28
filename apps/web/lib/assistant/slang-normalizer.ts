/**
 * Browser-local Indonesian student slang, stretching, and bounded typo normalizer (MAT-16).
 * Mirror of packages/ai/src/internsync_ai/assistant/slang_normalizer.py for < 2 ms local execution.
 */

import type { SlangReplacement } from "./action-protocol";

export const SLANG_MAP: Record<string, string> = {
  gw: "aku",
  gue: "aku",
  gua: "aku",
  w: "aku",
  aq: "aku",
  sy: "aku",
  saya: "aku",
  lu: "kamu",
  lo: "kamu",
  loe: "kamu",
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
] as const;

const DOMAIN_VOCAB_SET = new Set<string>(DOMAIN_VOCAB);
const PROTECTED_TOKENS = new Set([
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

const URL_RE = /(?:https?:\/\/\S+|(?:www\.|bit\.ly\/|forms\.gle\/|s\.id\/|linktr\.ee\/)\S+)/gi;
const TOKEN_RE = /__url\d+__|[a-z0-9]+(?:[.,/+-][a-z0-9]+)*/gi;
const STRETCH_RE = /([a-z])\1{2,}/gi;
const DOUBLE_TAIL_RE = /([a-z])\1$/i;
const POSSESSIVE_RE = /^([a-z]{3,})(?:nya|ku|mu)$/i;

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

function correctDomainTypo(token: string): string | null {
  if (!/^[a-z]+$/.test(token) || token.length < 5) return null;
  if (
    PROTECTED_TOKENS.has(token) ||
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

export function normalizeSlang(rawText: string): NormalizedUtterance {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { raw: rawText, normalized: "", tokens: [], replacements: [] };
  }

  const urls: string[] = [];
  const masked = trimmed.replace(URL_RE, (match) => {
    const idx = urls.length;
    urls.push(match);
    return ` __url${idx}__ `;
  });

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

    let current = squeezeStretched(low);
    if (current !== low) {
      replacements.push({ source: low, target: current, kind: "stretch" });
    }

    const poss = POSSESSIVE_RE.exec(current);
    if (poss && !(current in SLANG_MAP) && !DOMAIN_VOCAB_SET.has(current)) {
      const stem = poss[1];
      if (stem in SLANG_MAP || DOMAIN_VOCAB_SET.has(stem)) {
        replacements.push({ source: current, target: stem, kind: "slang" });
        current = stem;
      } else {
        const stemFix = correctDomainTypo(stem);
        if (stemFix) {
          replacements.push({ source: current, target: stemFix, kind: "typo" });
          current = stemFix;
        }
      }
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

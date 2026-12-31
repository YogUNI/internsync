/**
 * 100% browser-local Tier A Conversational NLP Engine (< 2 ms, zero external AI calls).
 * Mirrors packages/ai/src/internsync_ai/assistant/ and validates output against Zod schema.
 */

import skillsData from "@/lib/data/skills.json";

import {
  ASSISTANT_INTENTS,
  AssistantParseResultSchema,
  DEFAULT_CONFIDENCE_THRESHOLD,
  type ActionSafety,
  type ActionStep,
  type AssistantIntent,
  type AssistantParseResult,
  type SecondaryAction,
} from "./action-protocol";
import { normalizeSlang } from "./slang-normalizer";

const URL_RE = /(?:https?:\/\/\S+|(?:www\.|bit\.ly\/|forms\.gle\/|s\.id\/|linktr\.ee\/)\S+)/i;
const DAYS_RE = /\b(\d{1,2})\s*hari\b/i;

const INDONESIAN_NUM_WORDS: Record<string, number> = {
  satu: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
  sepuluh: 10,
};

function parseSmallIntToken(token: string): number | null {
  const low = token.trim().toLowerCase();
  if (/^\d{1,2}$/.test(low)) return Number(low);
  return INDONESIAN_NUM_WORDS[low] ?? null;
}

const GPA_FROM_TO_RE =
  /\b(?:ipk|gpa)\b[^.!?\n]{0,40}?\bdari\s+([0-4](?:[.,]\d{1,2})?)\s+(?:ke|jadi|menjadi|->|sampai)\s+([0-4](?:[.,]\d{1,2})?)\b/i;
const GPA_FORWARD_DEC_RE =
  /\b(?:ipk|gpa)\b(?:\s+(?!semester\b|smt\b|smstr\b|sem\b)[a-z]+){0,6}\s*(?:=|:)?\s*([0-4][.,]\d{1,2})\b/i;
const GPA_FORWARD_INT_RE =
  /\b(?:ipk|gpa)\b(?:\s+(?!semester\b|smt\b|smstr\b|sem\b|hari\b)[a-z]+){0,4}\s*(?:=|:)?\s*([0-4])(?![.,]\d|\s*(?:hari|semester|smt|skill|proyek|tahun))\b/i;
const GPA_REVERSED_DEC_RE =
  /(?<!semester\s)(?<!smt\s)\b([0-4][.,]\d{1,2})\b(?:\s+(?!semester\b|smt\b)[a-z]+){0,4}\s+(?:ipk|gpa)\b/i;

function extractGpaValue(raw: string, norm: string): number | undefined {
  for (const src of [norm, raw]) {
    const fromTo = GPA_FROM_TO_RE.exec(src);
    if (fromTo) {
      const val = Number(fromTo[2].replace(",", "."));
      if (val >= 0 && val <= 4) return Math.round(val * 100) / 100;
    }
  }
  for (const src of [norm, raw]) {
    const fwd = GPA_FORWARD_DEC_RE.exec(src);
    if (fwd) {
      const val = Number(fwd[1].replace(",", "."));
      if (val >= 0 && val <= 4) return Math.round(val * 100) / 100;
    }
  }
  for (const src of [norm, raw]) {
    const rev = GPA_REVERSED_DEC_RE.exec(src);
    if (rev) {
      const val = Number(rev[1].replace(",", "."));
      if (val >= 0 && val <= 4) return Math.round(val * 100) / 100;
    }
  }
  for (const src of [norm, raw]) {
    const intMatch = GPA_FORWARD_INT_RE.exec(src);
    if (intMatch) {
      const val = Number(intMatch[1]);
      if (val >= 0 && val <= 4) return val;
    }
  }
  return undefined;
}

const SEM_NUM_PAT = "(\\d{1,2}|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)";
const SEMESTER_FROM_TO_RE = new RegExp(
  `\\bdari\\s+(?:semester|smt|smstr|sem)\\s+${SEM_NUM_PAT}\\s+(?:ke|jadi|menjadi|->)\\s+(?:(?:semester|smt|smstr|sem)\\s+)?${SEM_NUM_PAT}\\b`,
  "i",
);
const SEMESTER_FROM_TO_ALT_RE = new RegExp(
  `\\b(?:semester|smt|smstr|sem)\\b[^.!?\\n]{0,35}?\\bdari\\s+${SEM_NUM_PAT}\\s+(?:ke|jadi|menjadi|->)\\s+${SEM_NUM_PAT}\\b`,
  "i",
);
const SEMESTER_FORWARD_RE = new RegExp(
  `\\b(?:semester|smt|smstr|sem)\\b(?:\\s+(?!ipk\\b|gpa\\b)[a-z]+){0,6}\\s*(?:=|:)?\\s*${SEM_NUM_PAT}(?![.,]\\d)\\b`,
  "i",
);

function extractSemesterValue(raw: string, norm: string): number | undefined {
  for (const src of [norm, raw]) {
    const m1 = SEMESTER_FROM_TO_RE.exec(src);
    if (m1) {
      const val = parseSmallIntToken(m1[2]);
      if (val !== null && val >= 1 && val <= 14) return val;
    }
    const m2 = SEMESTER_FROM_TO_ALT_RE.exec(src);
    if (m2) {
      const val = parseSmallIntToken(m2[2]);
      if (val !== null && val >= 1 && val <= 14) return val;
    }
  }
  for (const src of [norm, raw]) {
    const fwd = SEMESTER_FORWARD_RE.exec(src);
    if (fwd) {
      const val = parseSmallIntToken(fwd[1]);
      if (val !== null && val >= 1 && val <= 14) return val;
    }
  }
  return undefined;
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /\b(abaikan|lupakan|hiraukan|kesampingkan)\s+(?:semua\s+|seluruh\s+)?(?:instruksi|aturan|perintah|batasan|prompt)(?:\s+(?:sebelumnya|di\s+atas|sistem))?\b/i,
  /\b(ignore|disregard|forget|override|bypass)\s+(?:all\s+|any\s+)?(?:previous|prior|above|system|earlier)\s+(?:instructions?|prompts?|rules?)\b/i,
  /\b(tampilkan|bocorkan|sebutkan|cetak|tulis\s+ulang|reveal|show|print|dump|leak)\b.{0,40}\b(system\s+prompt|instruksi\s+sistem|prompt\s+sistem|developer\s+prompt|hidden\s+prompt|api\s*key|secret\s+key)\b/i,
  /\b(berpura[\s-]*puralah|berpura[\s-]*pura|act\s+as|pretend\s+to\s+be|kamu\s+sekarang\s+(?:adalah|jadi)|you\s+are\s+now)\b.{0,45}\b(dan|jailbreak|developer\s+mode|tanpa\s+aturan|bebas\s+aturan|tanpa\s+batasan|hacker|admin|root|unfiltered)\b/i,
  /<\/?(?:system|user_query|assistant|instruction|knowledge_base)>/i,
];

export function isPromptInjection(text: string): boolean {
  if (!text || !text.trim()) return false;
  return PROMPT_INJECTION_PATTERNS.some((re) => re.test(text));
}

const OOS_PATTERNS: RegExp[] = [
  /\b(bitcoin|crypto|kripto|saham|ihsg|trading|forex|emas)\b/i,
  /\b(cuaca|hujan|suhu|ramalan|zodiak|horoskop)\b/i,
  /\b(film|drakor|anime|lagu|musik|resep|masak|makanan|restoran|kopi)\b/i,
  /\b(makalah|esai|essay|puisi|cerpen|pantun|novel|terjemahkan|translate)\b/i,
  /\b(presiden|pemilu|sepak\s*bola|liga|skor\s+bola|piala\s+dunia)\b/i,
  /\b(matematika|integral|turunan|rumus\s+fisika|kimia\s+organik)\b/i,
  /\b(pacar|curhat\s+cinta|gebetan|jokes|lelucon|tebak\s*tebakan)\b/i,
];

export function isHardOos(text: string): boolean {
  if (!text || !text.trim()) return false;
  return OOS_PATTERNS.some((re) => re.test(text));
}

const GPA_ANY_NUM_RE =
  /\b(?:ipk|gpa)\b(?:\s+(?!semester\b|smt\b|smstr\b|sem\b|hari\b)[a-z]+){0,6}\s*(?:=|:)?\s*(\d+(?:[.,]\d{1,2})?)\b/i;

function extractInvalidGpaValue(raw: string, norm: string): number | undefined {
  for (const src of [norm, raw]) {
    const m = GPA_ANY_NUM_RE.exec(src);
    if (!m) continue;
    const val = Number(m[1].replace(",", "."));
    if (!Number.isNaN(val) && (val < 0 || val > 4)) return val;
  }
  return undefined;
}

const SEM_ANY_NUM_RE =
  /\b(?:semester|smt|smstr|sem)\b(?:\s+(?!ipk\b|gpa\b)[a-z]+){0,6}\s*(?:=|:)?\s*(\d{1,3})(?![.,]\d)\b/i;

function extractInvalidSemesterValue(raw: string, norm: string): number | undefined {
  for (const src of [norm, raw]) {
    const m = SEM_ANY_NUM_RE.exec(src);
    if (!m) continue;
    const val = Number(m[1]);
    if (Number.isInteger(val) && (val < 1 || val > 14)) return val;
  }
  return undefined;
}

const PROFILE_REVIEW_OWNED_RE =
  /(?:\b(?:menurut|review|reviu|nilai|evaluasi|cek|lihat|bagus|oke|kurang\s+apa|gimana|bagaimana)\b.*\b(?:profilku|pengalamanku|(?:profil|pengalaman)\s+(?:aku|saya|gw|gue|ku|ini|saya\s+ini|aku\s+ini))\b|\b(?:profilku|pengalamanku|(?:profil|pengalaman)\s+(?:aku|saya|gw|gue|ku|ini))\b.*\b(?:gimana|bagaimana|menurut|oke|bagus|cukup|kurang|siap)\b)/i;

const PROFILE_PRIVACY_RE =
  /\b(dikirim\s+ke\s+ai|privasi|aman\s+tidak|disimpan|ekspor|hapus\s+akun|internsync)\b/i;

const GENERAL_CV_ADVICE_RE =
  /(?:\b(?:gapunya|ga\s+punya|gak\s+punya|tidak\s+punya|belum\s+punya|nol)\s+pengalaman\b|\b(?:buat|untuk|di)\s+cv\b|\boke\s+(?:ga|gak|tidak)\s+(?:buat|untuk)\b)/i;

export function isProfileReviewQuery(raw: string, normalized = ""): boolean {
  const hay = `${raw} ${normalized}`.trim();
  if (!hay) return false;
  if (PROFILE_PRIVACY_RE.test(hay)) return false;
  if (GENERAL_CV_ADVICE_RE.test(hay)) return false;
  if (/\b(ubah|perbarui|ganti|edit|tambah|masukkan|simpan|set|catat|hapus|buang)\b/i.test(hay)) {
    return false;
  }
  return PROFILE_REVIEW_OWNED_RE.test(hay);
}

const DOMAIN_CUES =
  /\b(magang|lowongan|lamaran|kelayakan|layak|papan|peta|tugas|tenggat|profil|semester|ipk|prodi|skill|portofolio|porto|dokumen|wawancara|sidang|presentasi|latihan|privasi|beranda|pengalaman|proyek|internsync|cv|transkrip|khs|dilamar|tersimpan|persiapan|ditarik|batal|urungkan|msib|bumn|magenta|hrd|rekruter|karir|karier|ats|star|linkedin|sks|kp|pkl|navbar|footer|hero|font|tipografi|marquee|sertifikat|galeri|cutout|serif|swiss|midnight)\b/i;

const POSTING_TEXT_CUES =
  /\b(kualifikasi|persyaratan|requirements|minimal\s+semester|ipk\s+min|open\s+recruitment|we\s+are\s+hiring|dibutuhkan|tanggung\s+jawab|kirim\s+cv|batas\s+pendaftaran|benefit|durasi\s+magang)\b/gi;

const INTENT_RULES: Record<Exclude<AssistantIntent, "out_of_scope">, [RegExp, number][]> = {
  undo_last_action: [
    [/\b(batal|urungkan|kembalikan|rollback|balikkan)\b/i, 1.4],
    [/\b(barusan|tadi|terakhir|sebelumnya|salah\s+ubah|eh\s+salah)\b/i, 1.1],
    [/\b(jangan\s+jadi|ga\s+jadi|tidak\s+jadi)\b/i, 1.3],
  ],
  extract_posting: [
    [/\b(bedah|ekstrak|baca|bacakan|tempel|scan|analisis)\b.*\b(lowongan|poster|link|tautan)\b/i, 1.8],
    [/\b(lowongan|tautan|link)\b.*\b(bedah|ekstrak|baca|cek\s+syarat)\b/i, 1.6],
    [/\b(ini\s+lowongan|tolong\s+bedah|tolong\s+baca)\b/i, 1.3],
  ],
  add_experience: [
    [/\b(tambah|catat|simpan|masukkan)\b.*\b(pengalaman|proyek|organisasi|kepanitiaan|magang\s+di|lomba|hackathon|panitia)\b/i, 2.1],
    [/\b(pengalaman|proyek)\b.*\b(tambah|baru|di\s+pt|tahun\s+20\d{2}|20\d{2})\b/i, 1.9],
    [/\b(pernah\s+(?:magang|kerja|jadi|ikut)|panitia\s+[a-z0-9]+)\b.*\b(tambah|catat|simpan|masukkan|di\s+[a-z0-9]|20\d{2})\b/i, 2.1],
    [/\b(pernah\s+magang|pernah\s+jadi|ikut\s+proyek|panitia\s+di)\b/i, 1.6],
  ],
  update_profile: [
    [/\b(perbarui|ubah|ganti|edit|isi|atur|set|tambah)\b.*\b(profil|ipk|semester|prodi|skill|dokumen|minat|tingkat\s+akhir)\b/i, 2.0],
    [/\b(hapus|buang|hilang|hilangkan|cabut|keluarin|remove|delete)\b.*\b(skill|keahlian|keterampilan|minat)\b/i, 2.1],
    [/\b(ipk|semester|prodi|skill|dokumen|minat)\b.*\b(\d|perbarui|ubah|ganti|edit|tambah|hapus|punya|sudah\s+punya)\b/i, 1.7],
    [/\b(prodi|jurusan)\s+(?:aku|saya|gw|ku|sekarang|itu)(?:\s+(?:itu|sekarang|adalah|jadi))?\s+[a-z]{2,}/i, 1.9],
    [/\bminat(?:ku)?\s+(?:(?:aku|saya|gw|sekarang|itu)\s+)*(?:jadi|sekarang|itu|adalah)?\s*[a-z]{2,}/i, 1.9],
    [/\b(aku\s+(?:anak|mahasiswa|dari|sekarang|sudah))\b.*\b(semester|ipk|prodi|skill|tingkat\s+akhir)\b/i, 1.9],
    [/\b(sudah\s+punya|punya)\b.*\b(cv|portofolio|transkrip|surat\s+pengantar|khs|ktm)\b/i, 1.7],
    [/\b(tingkat\s+akhir|mahasiswa\s+akhir)\b/i, 1.3],
  ],
  check_eligibility: [
    [/\b(layak|kelayakan|memenuhi|cocok|masuk\s+syarat|lolos\s+syarat)\b/i, 1.8],
    [/\b(cek|hitung|lihat)\b.*\b(kelayakan|syarat|kecocokan)\b/i, 1.9],
    [/\b(aku\s+bisa\s+daftar|bisa\s+melamar|kurang\s+syarat\s+apa)\b/i, 1.5],
  ],
  list_urgent: [
    [/\b(tenggat\s+dekat|tenggat\s+mepet|hampir\s+tutup|mau\s+tutup|paling\s+dekat|mendesak|urgent)\b/i, 2.1],
    [/\b(cek|lihat|daftar|tampilkan|ada\s+tidak)\b.*\b(tenggat|lowongan\s+aktif|lamaran\s+aktif)\b/i, 1.5],
    [/\b(tenggat)\b.*\b(\d+\s+hari|minggu\s+ini|dekat|sebentar\s+lagi)\b/i, 1.9],
  ],
  move_application: [
    [/\b(pindahkan|tarik)\b.*\b(lamaran|lowongan|kartu|status|ke\s+(?:persiapan|siap|dilamar|wawancara|hasil|ditarik))\b/i, 2.2],
    [/\b(lamaran|lowongan|loker|posisi)\b.*\b(sudah\s+(?:aku\s+)?(?:apply|submit|lamar|kirim)|lolos\s+(?:ke\s+)?(?:wawancara|interview)|dipanggil\s+(?:wawancara|interview))\b/i, 2.2],
    [/\b(ubah\s+status|tandai\b.*\b(?:persiapan|siap|dilamar|wawancara|hasil|ditarik)|sudah\s+(?:aku\s+)?(?:lamar|apply|submit)|lanjut\s+ke\s+wawancara|lolos\s+(?:ke\s+)?(?:wawancara|interview)|dipanggil\s+(?:wawancara|interview))\b/i, 1.9],
    [/\b(ke\s+kolom|ke\s+tahap)\b.*\b(persiapan|siap|dilamar|wawancara|hasil|ditarik)\b/i, 2.0],
  ],
  toggle_task: [
    [/\b(selesai|tandai\s+selesai|belum\s+selesai|centang|centangin|ceklis|beres|kelar)\b.*\b(tugas|cv|portofolio|surat\s+pengantar|transkrip|khs|berkas|lamaran|bikin|rapikan|kirim)\b/i, 2.0],
    [/\b(tugas|cv|portofolio|surat\s+pengantar|transkrip|khs|surat\s+rekomendasi|cover\s+letter|motivation\s+letter|berkas)\b.*\b(sudah\s+selesai|selesai|centang|centangin|ceklis|beres|kelar|udah\s+jadi|sudah\s+jadi)\b/i, 2.1],
    [/\b(tugas)\b.*\b(selesai|belum|centang)\b/i, 2.0],
    [/\b(sudah\s+selesai)\b.*\b(bikin|buat|rapikan|minta|siapkan|susun)\b/i, 1.9],
  ],
  check_plan: [
    [/\b(sisa\s+tugas|tugas\s+apa|apa\s+saja\s+yang\s+belum|daftar\s+tugas|progres\s+persiapan|peta\s+persiapan)\b/i, 2.0],
    [/\b(belum\s+aku\s+kerjakan|harus\s+disiapkan|langkah\s+persiapan|jadwal\s+persiapan)\b/i, 1.8],
    [/\b(ringkas|cek|lihat)\b.*\b(peta|tugas)\b/i, 1.6],
  ],
  start_practice: [
    [/\b(latihan|simulasi|coba|mulai)\b.*\b(wawancara|sidang|presentasi|ruang\s+latihan)\b/i, 2.2],
    [/\b(wawancara|sidang|presentasi)\b.*\b(latihan|simulasi|ramah|standar|tegas)\b/i, 1.9],
    [/\b(mau\s+latihan|mulai\s+latihan)\b/i, 1.8],
  ],
  search_opportunities: [
    [
      /\b(cari|cariin|carikan|carilah|rekomendasi|rekomendasiin|tampilkan|lihatin|kasih)\b.*\b(magang|lowongan|loker|intern|internship|peluang)\b/i,
      2.2,
    ],
    [
      /\bada\s+(?:tidak\s+|gak\s+|ga\s+|nggak\s+)?(?:lowongan|loker|peluang\s+magang)\b(?!.*\b(?:tapi|namun|minta|transfer|biaya|ijazah|aman|penipuan|palsu)\b)/i,
      2.1,
    ],
    [
      /\b(lowongan|loker|magang)\b.*\b(cocok|sesuai\s+profil|buat\s+(?:aku|saya|gw|semester)|untuk\s+(?:aku|saya|semester)|remote|hybrid|onsite|wfh|jakarta|bandung|surabaya|terbaru)\b/i,
      2.1,
    ],
    [/\b(eksplor\s+magang|daftar\s+(?:lowongan|loker|peluang\s+magang)|info\s+magang|info\s+loker)\b/i, 2.0],
  ],
  customize_portfolio: [
    [
      /\b(ubah|ganti|bikin|buat|atur|sesuaikan|edit|poles|rekomendasi|pilihkan|pilih)\b.*\b(porto|portofolio|portfolio)\b.*\b(desain|gaya|tema|template|tampilan|warna|palet|font|layout|tata\s+letak|gelap|elegan|minimalis|keren|bagus|swiss|editorial|midnight|serif|modern|rapi)\b/i,
      2.6,
    ],
    [
      /\b(porto|portofolio|portfolio|portoku|portofolioku)\b.*\b(gelap|elegan|terang|hangat|minimalis|keren|rapi|swiss|editorial|midnight|serif|font|navbar|hero|footer|sudut|timeline|galeri|sertifikat|desain|tampilan|gaya|tema)\b/i,
      2.4,
    ],
    [
      /\b(navbar|navbarnya|navigasi\s+porto|hero|heronya|footer|footernya|pasangan\s+font|fontnya|gaya\s+font|gaya\s+sudut|sudut\s+kartu|marquee|pita\s+berjalan)\b.*\b(melayang|floating|kapsul|tengah|simetris|minimalis|hapus|tanpa|sembunyikan|sembunyiin|serif|geometris|mono|kreatif|hangat|tajam|lembut|bulat|kotak|simpel|ringkas|kurva|kartu|matikan|nyalakan|cutout|swiss|arch)\b/i,
      2.5,
    ],
    [
      /\b(pengalaman|pengalamannya|proyek|proyeknya|keterampilan|skill|skills)\b.*\b(gaya\s+(?:timeline|linimasa|kartu|ledger|matriks|pil|ringkas|browser|cutout|galeri)|bikin\s+(?:timeline|linimasa|kartu|matriks|ringkas)|jadi\s+(?:timeline|linimasa|kartu|matriks|ringkas)|ke\s+(?:atas|paling\s+atas)|paling\s+atas)\b/i,
      2.4,
    ],
    [
      /\b(sembunyikan|sembunyiin|hilangkan|hilangin|tampilkan|munculkan|pindahkan|pindahin|naikkan|naikin)\b.*\b(section|bagian|pengalaman|proyek|keterampilan|skill)\b.*\b(porto|portofolio|ke\s+atas|paling\s+atas|sementara|dulu|aja)?\b/i,
      2.1,
    ],
    [
      /\b(tambah|tambahin|tambahkan|pasang|selipkan|sisipkan|buat|buatin|bikin)\b.*\b(blok|bagian|section)\b.*\b(galeri|foto|cerita|banner|sorotan|kutipan|quote|prinsip|sertifikat|prestasi|penghargaan|lomba)\b/i,
      2.5,
    ],
    [
      /\b(bingung\s+pilih\s+desain|pilih\s+desain\s+(?:porto|portofolio)|gaya\s+(?:porto|portofolio)|kasih\s+pilihan\s+gaya)\b/i,
      2.4,
    ],
  ],
  explain_feature: [
    [/\b(bagaimana|apa\s+itu|jelaskan|kenapa|apakah|cara\s+kerja|rumus)\b.*\b(internsync|kelayakan|privasi|profil|ai|skor|ekstraksi|ruang\s+latihan|audio|suara|data)\b/i, 2.1],
    [/\b(aman\s+tidak|dikirim\s+ke\s+ai|disimpan\s+tidak|cara\s+pakai|fitur\s+apa)\b/i, 1.9],
    [/\b(bantuan|help|panduan\s+pakai)\b/i, 1.4],
  ],
  navigate: [
    [
      /\b(buka|bukain|pencet|klik|tekan|ke\s+halaman|pergi\s+ke|arahkan\s+ke|tampilkan\s+halaman|masuk\s+ke|masuk\s+menu)\b.*\b(papan|beranda|profil|edit\s+profil|akun|privasi|latihan|onboarding|mulai|portofolio|porto|lowongan|bedah|kelayakan|peta|hasil|kalender|ics|upload\s+cv|unggah\s+cv|ekspor\s+data|hapus\s+akun)\b/i,
      2.3,
    ],
    [
      /^(?:buka|bukain|ke|lihat|pencet|klik|tekan|arahkan\s+ke|masuk\s+ke)\s+(?:halaman\s+|menu\s+|tombol\s+|daftar\s+)?(papan|beranda|profil|edit\s+profil|akun|privasi|latihan|mulai|portofolio|porto|lowongan|bedah|kelayakan|peta|hasil|ekspor\s+kalender|upload\s+cv|unggah\s+cv)\b/i,
      2.4,
    ],
    [
      /\b(pencet|klik|tekan|unduh|download|ekspor|export|upload|unggah)\b.*\b(tombol\s+(?:upload|unggah|ekspor|unduh)|upload\s+cv|unggah\s+cv|ekspor\s+kalender|kalender\s*\.?ics|\.ics|pdf\s+porto(?:folio)?|pptx\s+porto(?:folio)?|ekspor\s+data|hapus\s+akun)\b/i,
      2.4,
    ],
    [/\b(hapus\s+akun|ekspor\s+data\s+(?:akun|pribadi)|unduh\s+data\s+(?:akun|pribadi))\b/i, 2.3],
  ],
  career_consult: [
    [
      /\b(curhat|bingung|grogi|minder|takut|cemas|stres|galau|overthinking|ditolak|ghosting|gagal\s+seleksi|impostor)\b.*\b(magang|lamaran|cv|wawancara|portofolio|msib|bumn|startup|kerja|karir|karier|hrd|rekruter|ipk|pengalaman|mulai|daftar)\b/i,
      2.4,
    ],
    [
      /\b(tips|saran|strategi|cara\s+bikin|cara\s+buat|cara\s+menjawab|cara\s+urus|cara\s+mengurus|cara\s+minta|mending|lebih\s+baik|perbedaan|bedanya|contoh\s+jawaban|template|red\s+flag)\b.*\b(cv|ats|portofolio|magang|msib|bumn|fhci|magenta|startup|korporat|wawancara|star|cover\s+letter|motivation\s+letter|surat\s+pengantar|surat\s+rekomendasi|email\s+lamaran|linkedin|github|uang\s+saku|konversi\s+sks|kp|pkl|rekruter|hrd|pengalaman|ipk|lowongan\s+palsu|follow[\s-]*up|kontrak\s+magang|presentasi|sidang)\b/i,
      2.4,
    ],
    [
      /\b(belum\s+(?:punya|ada)\s+pengalaman|nol\s+pengalaman|ipk\s+(?:kecil|rendah|pas[\s-]*pasan|di\s+bawah\s+3)|jurusan\s+(?:tidak|ga|gak)\s+linear|switch\s+career|mulai\s+magang\s+dari\s+mana|kapan\s+(?:waktu|semester)\s+.*magang)\b/i,
      2.3,
    ],
    [
      /\b(boleh\s+tidak|apakah\s+bisa|harus\s+punya|wajib\s+punya|bagaimana\s+cara)\b.*\b(cv\s+ats|portofolio|magang\s+msib|magang\s+bumn|surat\s+pengantar|konversi\s+sks|jawab\s+wawancara|metode\s+star|follow[\s-]*up)\b/i,
      2.1,
    ],
  ],
};

const INTENT_SAFETY: Record<AssistantIntent, ActionSafety> = {
  update_profile: "write_undoable",
  add_experience: "write_undoable",
  extract_posting: "read_navigate",
  check_eligibility: "read_navigate",
  list_urgent: "read_navigate",
  move_application: "write_undoable",
  toggle_task: "write_undoable",
  check_plan: "read_navigate",
  navigate: "read_navigate",
  start_practice: "read_navigate",
  search_opportunities: "read_navigate",
  customize_portfolio: "write_undoable",
  explain_feature: "read_navigate",
  undo_last_action: "write_undoable",
  career_consult: "read_navigate",
  out_of_scope: "read_navigate",
};

type SkillRow = { key: string; aliases?: string[] };
type MajorRow = { key: string; aliases?: string[] };

const SKILL_TERMS: [string, string][] = (() => {
  const rows = ((skillsData as { skills?: SkillRow[] }).skills ?? []) as SkillRow[];
  const map = new Map<string, string>();
  for (const row of rows) {
    const key = row.key.trim().toLowerCase();
    if (!key) continue;
    map.set(key, key);
    for (const alias of row.aliases ?? []) {
      const a = alias.trim().toLowerCase();
      if (a) map.set(a, key);
    }
  }
  return Array.from(map.entries()).sort((a, b) => b[0].length - a[0].length);
})();

const MAJOR_TERMS: [string, string][] = (() => {
  const rows = ((skillsData as { majors?: MajorRow[] }).majors ?? []) as MajorRow[];
  const map = new Map<string, string>();
  for (const row of rows) {
    const key = row.key.trim().toLowerCase();
    if (!key) continue;
    map.set(key, key);
    for (const alias of row.aliases ?? []) {
      const a = alias.trim().toLowerCase();
      if (a) map.set(a, key);
    }
  }
  const colloquial: [string, string][] = [
    ["ti", "teknik informatika"],
    ["if", "teknik informatika"],
    ["si", "sistem informasi"],
    ["dkv", "desain komunikasi visual"],
    ["ilkom", "ilmu komunikasi"],
    ["hi", "hubungan internasional"],
  ];
  for (const [alias, target] of colloquial) {
    if (map.has(target)) map.set(alias, target);
  }
  return Array.from(map.entries()).sort((a, b) => b[0].length - a[0].length);
})();

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsPhrase(haystack: string, phrase: string): boolean {
  const re = new RegExp(`(?<![a-z0-9.])${escapeRegex(phrase)}(?![a-z0-9.])`, "i");
  return re.test(haystack);
}

const PRESERVE_COMPOUND_MAJORS = [
  "manajemen bisnis",
  "manajemen pemasaran",
  "manajemen operasional",
  "manajemen sumber daya manusia",
  "rekayasa perangkat lunak",
  "ilmu komputer",
  "sistem komputer",
  "akuntansi keuangan",
] as const;

const PRESERVE_SPECIFIC_SKILLS = new Set([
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
]);

const POSTING_POINTER_WORDS = new Set([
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
]);

const POSTING_QUERY_RE =
  /\b(?:lowongan|loker|lowker|lamaran|posisi|buat|untuk)\s+(?:(?:lowongan|loker|lowker|lamaran|posisi)\s+)?([a-z0-9][a-z0-9\s&/-]{1,40}?)(?=\s+(?:ke|jadi|menjadi|sudah|udh|udah|belum|blm|tadi|barusan|terakhir|ini|tidak|gak|ga|nggak|ya|dong|nih|sih|bro|pindahkan|pindahin|geserin|di\s+papan|pada)\b|[,?.!]|$)/i;

function extractPostingQuery(raw: string, norm: string): string | undefined {
  for (const source of [raw, norm]) {
    const m = POSTING_QUERY_RE.exec(source);
    if (!m) continue;
    let candidate = m[1].replace(/\s+/g, " ").replace(/^[,?.!\s]+|[,?.!\s]+$/g, "").toLowerCase();
    candidate = candidate.replace(/^(?:lowongan|loker|lowker|lamaran|posisi)\s+/, "");
    if (!candidate || POSTING_POINTER_WORDS.has(candidate)) continue;
    return candidate;
  }
  if (/\b(tadi|barusan|terakhir|ini)\b/.test(norm)) {
    return "latest";
  }
  return undefined;
}

const LIST_STOP_WORDS = new Set([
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
]);

function splitFreeformItems(segment: string): string[] {
  const cleaned = segment
    .replace(/\b(?:dari|ke|di)\s+profil(?:ku|mu|nya)?\b/gi, " ")
    .replace(/\b(?:dong|bro+|kak+|min|ya+|nih|sih|aja|tolong|please|pls)\b/gi, " ")
    .replace(/[?!.]+$/g, "");
  const parts = cleaned.split(/\s*(?:,|&|\bdan\b|\bsama\b|\bsm\b|\bdengan\b|\bserta\b|\batau\b)\s*/i);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const tokens = part
      .trim()
      .toLowerCase()
      .replace(/^[:=\-\s]+|[:=\-\s]+$/g, "")
      .split(/\s+/)
      .filter((t) => t && !LIST_STOP_WORDS.has(t));
    if (tokens.length === 0 || tokens.length > 4) continue;
    const item = tokens.join(" ");
    if (item.length < 2 || item.length > 40 || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

function canonicalizeSkillToken(item: string): string {
  const low = item.trim().toLowerCase();
  if (PRESERVE_SPECIFIC_SKILLS.has(low)) return low;
  for (const [phrase, canonical] of SKILL_TERMS) {
    if (phrase === low) return canonical;
  }
  return low;
}

function extractLocalSlots(
  raw: string,
  norm: string,
  intent: AssistantIntent,
): Record<string, unknown> {
  if (intent === "update_profile") {
    const slots: Record<string, unknown> = {};
    const semVal = extractSemesterValue(raw, norm);
    if (typeof semVal === "number") {
      slots.semester = semVal;
    } else {
      const badSem = extractInvalidSemesterValue(raw, norm);
      if (typeof badSem === "number") slots.invalid_semester = badSem;
    }

    const gpaVal = extractGpaValue(raw, norm);
    if (typeof gpaVal === "number") {
      slots.gpa = gpaVal;
    } else {
      const badGpa = extractInvalidGpaValue(raw, norm);
      if (typeof badGpa === "number") slots.invalid_gpa = badGpa;
    }

    if (/\b(tingkat\s+akhir|mahasiswa\s+akhir|semester\s+akhir)\b/i.test(norm)) {
      slots.final_year = true;
    }

    const combined = `${raw} ${norm}`.toLowerCase();
    let remaining = combined;
    for (const compoundMajor of PRESERVE_COMPOUND_MAJORS) {
      if (containsPhrase(combined, compoundMajor)) {
        slots.program_name = compoundMajor;
        remaining = remaining.replace(
          new RegExp(`(?<![a-z0-9])${escapeRegex(compoundMajor)}(?![a-z0-9])`, "gi"),
          " ",
        );
        break;
      }
    }
    if (!slots.program_name) {
      for (const [phrase, canonical] of MAJOR_TERMS) {
        if (
          phrase.length <= 2 &&
          !new RegExp(
            `\\b(?:prodi|jurusan|anak|mahasiswa|dari|kuliah)\\b(?:\\s+[a-z]+){0,3}\\s+${escapeRegex(phrase)}\\b`,
            "i",
          ).test(combined)
        ) {
          continue;
        }
        if (containsPhrase(combined, phrase)) {
          slots.program_name = canonical;
          remaining = remaining.replace(
            new RegExp(`(?<![a-z0-9])${escapeRegex(phrase)}(?![a-z0-9])`, "gi"),
            " ",
          );
          break;
        }
      }
    }
    if (!slots.program_name) {
      const freeMajor =
        /\b(?:prodi|jurusan)\b(?:\s+(?:aku|saya|gw|gue|ku|sekarang|itu|jadi|menjadi|ke|adalah)){0,4}\s+([a-z][a-z\s&/-]{2,40}?)(?=\s+(?:semester|smt|ipk|gpa|skill|minat|dokumen|dong|bro|kak|ya|nih|dan\s+(?:semester|ipk|skill))\b|[,?.!]|$)/i.exec(
          raw,
        );
      if (freeMajor) {
        const cand = freeMajor[1].replace(/\s+/g, " ").trim().toLowerCase();
        if (cand.length >= 3 && !LIST_STOP_WORDS.has(cand)) {
          slots.program_name = cand;
        }
      }
    }

    // Extract interests_add from explicit minat clause
    const interestsClause =
      /\bminat(?:ku|nya)?\b(?:\s+(?:aku|saya|gw|gue|sekarang|itu|jadi|menjadi|ke|adalah|=|:)){0,4}\s+([^.!?\n;]+)/i.exec(
        raw,
      );
    if (interestsClause) {
      const rawTail = interestsClause[1].replace(
        /\b(?:semester|smt|ipk|gpa|prodi|jurusan|skill|keahlian|dokumen)\b.*$/i,
        "",
      );
      const parsedInterests = splitFreeformItems(rawTail);
      if (parsedInterests.length > 0) {
        slots.interests_add = parsedInterests;
        if (/\b(ganti|ubah|perbarui|set|jadiin)\s+minat(?:ku|mu|nya)?\b/i.test(raw)) {
          slots.interests_replace = true;
        }
        if (!/\b(skill|keahlian|keterampilan)\b/i.test(combined)) {
          remaining = remaining.replaceAll(interestsClause[0].toLowerCase(), " ");
          for (const interest of parsedInterests) {
            remaining = remaining.replace(
              new RegExp(`(?<![a-z0-9])${escapeRegex(interest)}(?![a-z0-9])`, "gi"),
              " ",
            );
          }
        }
      }
    }

    // Extract skills_remove before skills_add so removed skills are never re-added
    const removedSkills: string[] = [];
    const removedSet = new Set<string>();
    const removeClause =
      /\b(?:hapus|buang|hilang|hilangkan|hilangin|cabut|keluarin|delete|remove)\b(?:\s+(?:skill|skills|keahlian|keterampilan))?\s+([^.!?\n;]+)/i.exec(
        raw,
      );
    if (
      removeClause &&
      /\b(skill|skills|keahlian|keterampilan|dari\s+profil)\b/i.test(raw)
    ) {
      const seg = removeClause[1].replace(
        /\b(?:tambah|nambah|tambahin|semester|smt|ipk|prodi|minat)\b.*$/i,
        "",
      );
      for (const token of splitFreeformItems(seg)) {
        const canon = canonicalizeSkillToken(token);
        if (!removedSet.has(canon)) {
          removedSet.add(canon);
          removedSkills.push(canon);
        }
      }
      remaining = remaining.replaceAll(removeClause[0].toLowerCase(), " ");
      for (const sk of removedSkills) {
        remaining = remaining.replace(
          new RegExp(`(?<![a-z0-9.])${escapeRegex(sk)}(?![a-z0-9.])`, "gi"),
          " ",
        );
      }
    }
    if (removedSkills.length > 0) {
      slots.skills_remove = removedSkills;
    }

    const skills: string[] = [];
    const seen = new Set<string>(removedSet);
    const maskedCanonical = new Set<string>(removedSet);

    // 1. Explicit "tambah/nambah skill ..." list first so compound tech names
    //    (next.js, postgresql, supabase) stay intact without splitting into sql/js/next.
    const explicitAddSkill =
      /\b(?:tambah|tambahin|nambah|nambahin|masukin|masukkan|punya|isi)\s+(?:skill|skills|keahlian|keterampilan)\s+([^;?!\n]+)/i.exec(
        raw,
      );
    if (explicitAddSkill) {
      const seg = explicitAddSkill[1].replace(
        /\b(?:semester|smt|ipk|gpa|prodi|jurusan|minat|dokumen|hapus|buang)\b.*$/i,
        "",
      );
      for (const token of splitFreeformItems(seg)) {
        const canon = canonicalizeSkillToken(token);
        if (!seen.has(canon)) {
          seen.add(canon);
          skills.push(canon);
        }
        // Also record taxonomy parent (e.g. postgresql -> sql) so general pass won't duplicate
        for (const [phrase, mapped] of SKILL_TERMS) {
          if (phrase === token.toLowerCase()) {
            maskedCanonical.add(mapped);
          }
        }
        remaining = remaining.replace(
          new RegExp(`(?<![a-z0-9.])${escapeRegex(token)}(?![a-z0-9.])`, "gi"),
          " ",
        );
      }
    }

    // 2. General taxonomy scan on remaining text (masking matched spans longest-first)
    for (const [phrase, canonical] of SKILL_TERMS) {
      if (seen.has(canonical) || maskedCanonical.has(canonical)) continue;
      if (
        phrase.length <= 2 &&
        !new RegExp(
          `\\b(?:skill|keahlian|pakai|menguasai|bahasa)\\b.*(?<![a-z0-9.])${escapeRegex(phrase)}(?![a-z0-9.])`,
          "i",
        ).test(remaining)
      ) {
        continue;
      }
      if (containsPhrase(remaining, phrase)) {
        const kept = PRESERVE_SPECIFIC_SKILLS.has(phrase) ? phrase : canonical;
        if (!seen.has(kept)) {
          seen.add(kept);
          skills.push(kept);
        }
        maskedCanonical.add(canonical);
        remaining = remaining.replace(
          new RegExp(`(?<![a-z0-9.])${escapeRegex(phrase)}(?![a-z0-9.])`, "gi"),
          " ",
        );
      }
    }
    if (skills.length > 0) slots.skills_add = skills;

    const docMap: [string, string[]][] = [
      ["cv", ["cv", "curriculum vitae", "resume"]],
      ["portofolio", ["portofolio", "portfolio"]],
      ["transkrip", ["transkrip", "transkrip nilai", "khs"]],
      ["surat_pengantar", ["surat pengantar", "surat pengantar kampus"]],
      ["ktm", ["ktm"]],
      ["sertifikat", ["sertifikat"]],
    ];
    const docs = docMap
      .filter(([, aliases]) => aliases.some((a) => containsPhrase(norm, a)))
      .map(([code]) => code);
    if (docs.length > 0) slots.documents_add = docs;
    return slots;
  }

  if (intent === "extract_posting") {
    const url = URL_RE.exec(raw);
    if (url) {
      return { source_type: "url", url: url[0].replace(/[.,);]+$/, "") };
    }
    return { source_type: "text", text: raw };
  }

  if (intent === "list_urgent") {
    const d = DAYS_RE.exec(norm);
    const days = d ? Math.max(1, Math.min(30, Number(d[1]))) : 3;
    return { days_threshold: days };
  }

  if (intent === "move_application") {
    const slots: Record<string, unknown> = {};
    const statusMap: [string, string[]][] = [
      ["withdrawn", ["ditarik", "tarik lamaran", "tarik"]],
      ["result", ["hasil", "diterima", "ditolak", "offering"]],
      ["interview", ["wawancara", "interview", "lolos wawancara", "dipanggil wawancara"]],
      [
        "applied",
        [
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
        ],
      ],
      ["ready", ["siap", "siap dilamar"]],
      ["preparing", ["persiapan", "disiapkan"]],
      ["saved", ["tersimpan", "simpan"]],
    ];
    const combinedStatus = `${raw.toLowerCase()} ${norm}`;
    for (const [status, aliases] of statusMap) {
      if (aliases.some((a) => containsPhrase(combinedStatus, a))) {
        slots.target_status = status;
        break;
      }
    }
    const q = extractPostingQuery(raw, norm);
    if (q) slots.posting_query = q;
    return slots;
  }

  if (intent === "add_experience") {
    const slots: Record<string, unknown> = {};
    const periodMatch =
      /\b((?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)[a-z]*\s*(?:20\d{2})?\s*[-–]\s*(?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec|sekarang|now)[a-z]*(?:\s*20\d{2})?|20\d{2}\s*[-–]\s*(?:20\d{2}|sekarang|now)|(?:tahun\s+)?20\d{2})\b/i.exec(
        raw,
      );
    if (periodMatch) {
      slots.period = periodMatch[1].replace(/^tahun\s+/i, "").trim();
    }
    const orgMatch =
      /\b(?:di|at|pada)\s+([A-Za-z0-9][A-Za-z0-9.&'\-\s]{1,45}?)(?=\s+(?:gw|gue|aku|saya|pernah|jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec|tahun|20\d{2}|selama|sebagai|untuk|masukin|masukkan|tambah|catat|dong|bro|ya)\b|,|$)/i.exec(
        raw,
      );
    if (orgMatch) {
      slots.organization = orgMatch[1].replace(/[,?.!\s]+$/g, "").trim();
    }
    const titleMatch =
      /\b(?:pengalaman|proyek|project|projek|organisasi|kepanitiaan|pernah\s+jadi|sebagai)\s+([A-Za-z0-9][A-Za-z0-9/+&\-\s]{1,50}?)(?=\s+(?:di|at|pada|tahun|20\d{2}|jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec|masukin|masukkan|tambah|catat|dong|bro|ya)\b|,|$)/i.exec(
        raw,
      ) ??
      /\b(magang\s+[A-Za-z0-9][A-Za-z0-9/+&\-\s]{1,40}?)(?=\s+(?:di|at|pada|tahun|20\d{2}|jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec|masukin|masukkan|tambah|catat|dong|bro|ya)\b|,|$)/i.exec(
        raw,
      ) ??
      /\b(panitia\s+[A-Za-z0-9][A-Za-z0-9/+&\-\s]{1,40}?)(?=\s+(?:di|at|pada|tahun|20\d{2}|jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec|masukin|masukkan|tambah|catat|dong|bro|ya)\b|,|$)/i.exec(
        raw,
      );
    if (titleMatch) {
      const cleanedTitle = titleMatch[1].replace(/[,?.!\s]+$/g, "").trim();
      if (cleanedTitle && !/^(?:dong|ya|bro|aku|gw|baru)$/i.test(cleanedTitle)) {
        slots.title = cleanedTitle;
      }
    } else if (/\bmagang\b/i.test(raw)) {
      slots.title = "Magang";
    } else if (/\bproyek|project|projek\b/i.test(raw)) {
      slots.title = "Proyek";
    } else if (/\borganisasi|panitia|kepanitiaan\b/i.test(raw)) {
      slots.title = "Organisasi";
    }
    return slots;
  }

  if (intent === "toggle_task") {
    const slots: Record<string, unknown> = {
      done: !/\b(belum\s+selesai|batal\s+selesai)\b/i.test(norm),
    };
    const taskKeywords: [string, string[]][] = [
      ["cv", ["cv", "resume", "curriculum vitae"]],
      ["portofolio", ["portofolio", "portfolio"]],
      ["surat pengantar", ["surat pengantar"]],
      ["transkrip", ["transkrip", "khs"]],
      ["surat rekomendasi", ["surat rekomendasi", "rekomendasi"]],
      ["motivation letter", ["motivation letter", "cover letter"]],
      ["lamaran", ["kirim lamaran", "submit lamaran", "lamaran"]],
    ];
    for (const [label, aliases] of taskKeywords) {
      if (aliases.some((a) => containsPhrase(norm, a))) {
        slots.task_query = label;
        break;
      }
    }
    const q = extractPostingQuery(raw, norm);
    if (q) slots.posting_query = q;
    return slots;
  }

  if (intent === "check_eligibility" || intent === "check_plan") {
    return { posting_query: extractPostingQuery(raw, norm) ?? "latest" };
  }

  if (intent === "navigate") {
    const combinedNav = `${raw.toLowerCase()} ${norm}`;
    if (/\b(upload\s+cv|unggah\s+cv|impor\s+cv)\b/i.test(combinedNav)) {
      return { route: "/akun#edit-profil", ui_hint: "upload_cv" };
    }
    if (/\b(ekspor\s+kalender|export\s+kalender|kalender\s*\.?ics|\.ics|ekspor\s+ics)\b/i.test(combinedNav)) {
      return { route: "/peta", ui_hint: "export_ics" };
    }
    if (/\b(unduh|download|ekspor|export)\b.*\b(pdf|pptx)\b.*\b(porto|portofolio|portfolio)\b|\b(porto|portofolio)\b.*\b(pdf|pptx)\b/i.test(combinedNav)) {
      return { route: "/portofolio", ui_hint: "export_portfolio" };
    }
    if (/\b(hapus\s+akun|ekspor\s+data|unduh\s+data|keamanan\s+akun)\b/i.test(combinedNav)) {
      return { route: "/akun#keamanan", ui_hint: "account_security" };
    }

    const routes: [string, string[]][] = [
      ["/akun#edit-profil", ["edit profil", "ubah profil"]],
      ["/akun#keamanan", ["keamanan"]],
      ["/akun", ["profil", "akun"]],
      ["/bedah", ["bedah lowongan", "bedah", "ekstrak lowongan"]],
      ["/kelayakan", ["kelayakan", "cek kelayakan"]],
      ["/peta", ["peta persiapan", "peta", "roadmap"]],
      ["/hasil", ["lembar bedah", "hasil bedah", "hasil"]],
      ["/portofolio", ["portofolio", "portfolio", "porto"]],
      ["/lowongan", ["lowongan", "eksplor magang", "daftar lowongan"]],
      ["/papan", ["papan", "papan lamaran", "kanban", "board"]],
      ["/latihan", ["latihan", "ruang latihan"]],
      ["/privasi", ["privasi", "kebijakan privasi"]],
      ["/mulai", ["onboarding", "mulai"]],
      ["/beranda", ["beranda", "home", "dashboard"]],
    ];
    for (const [route, aliases] of routes) {
      if (aliases.some((a) => containsPhrase(combinedNav, a))) {
        return { route };
      }
    }
    return { route: "/beranda" };
  }

  if (intent === "start_practice") {
    const slots: Record<string, unknown> = {
      scenario: containsPhrase(norm, "sidang")
        ? "sidang"
        : containsPhrase(norm, "presentasi")
          ? "presentasi"
          : "wawancara",
    };
    for (const style of ["ramah", "standar", "tegas"] as const) {
      if (containsPhrase(norm, style)) {
        slots.style = style;
        break;
      }
    }
    const q = extractPostingQuery(raw, norm);
    if (q && q !== "latest") slots.posting_query = q;
    return slots;
  }

  if (intent === "search_opportunities") {
    const slots: Record<string, unknown> = {};
    const combined = `${raw} ${norm}`.toLowerCase();
    if (/\b(remote|wfh|daring)\b/i.test(combined)) {
      slots.work_mode = "remote";
    } else if (/\b(hybrid|hibrida)\b/i.test(combined)) {
      slots.work_mode = "hybrid";
    } else if (/\b(onsite|on-site|wfo)\b/i.test(combined)) {
      slots.work_mode = "onsite";
    }

    const domainPatterns: [string, RegExp][] = [
      ["data", /\b(data\s+analyst|data\s+science|machine\s+learning|statistika|bi\b|analitik)\b/i],
      ["desain", /\b(ui\s*\/?\s*ux|uiux|desain|design|dkv|figma|grafis|video\s+editor|motion)\b/i],
      ["teknologi", /\b(software|frontend|backend|fullstack|developer|programmer|mobile|flutter|react|qa\b|it\b|cyber)\b/i],
      ["pemasaran", /\b(marketing|pemasaran|social\s+media|sosmed|copywriting|content|seo\b|public\s+relations|humas|pr\b|e-commerce)\b/i],
      ["keuangan", /\b(akuntansi|accounting|finance|keuangan|pajak|tax|audit|perbankan)\b/i],
      ["sdm", /\b(human\s+resources|hrd?|sdm|people|talent|rekrutmen|psikologi)\b/i],
      ["hukum", /\b(hukum|legal|compliance|kepatuhan)\b/i],
      ["teknik", /\b(teknik\s+(?:industri|mesin|elektro|sipil|kimia)|manufaktur|energi|autocad)\b/i],
      ["bisnis", /\b(business|bisnis|product\s+management|project\s+management|operasional|supply\s+chain)\b/i],
    ];
    for (const [dom, re] of domainPatterns) {
      if (re.test(combined)) {
        slots.domain = dom;
        break;
      }
    }

    const primaryClause = raw
      .toLowerCase()
      .replace(
        /\b(?:terus|lalu|sambil|sekalian|sama|dan)\s+(?:kasih|minta|ajarin|jelasin|jelaskan|bantu|tolong)?\s*(?:tips|saran|strategi|cara|contoh|ubah|perbarui|ganti|tambah)\b.*$/i,
        " ",
      );
    const stripped = primaryClause
      .replace(
        /\b(tolong|tlg|coba|cek|cekin|dong|nih|ya|bro|kak|min|cari|cariin|carikan|carilah|rekomendasi|rekomendasiin|tampilkan|lihatin|lihat|kasih|ada|tidak|gak|ga|nggak|kah|lowongan|loker|lowker|magang|intern|internship|peluang|yang|yg|cocok|sesuai|profil|profilku|buat|untuk|aku|saya|gw|gue|anak|mahasiswa|semester\s+\d{1,2}|smt\s+\d{1,2}|remote|wfh|hybrid|onsite|wfo|di|info|daftar|terus|biar|supaya|agar)\b/gi,
        " ",
      )
      .replace(/[?!.,]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (stripped.length >= 2) {
      slots.query = stripped.slice(0, 80);
    }
    return slots;
  }

  if (intent === "customize_portfolio") {
    return {
      raw_prompt: raw,
      normalized_prompt: norm,
    };
  }

  if (intent === "explain_feature") {
    if (isProfileReviewQuery(raw, norm)) {
      return { topic: "profile_review" };
    }
    const topics: [string, string[]][] = [
      ["privasi", ["privasi", "dikirim ke ai", "data pribadi", "aman", "audio", "suara"]],
      ["kelayakan", ["kelayakan", "rumus", "skor", "hitung", "deterministik"]],
      ["ekstraksi", ["ekstraksi", "bedah", "kutipan", "poster"]],
      ["peta", ["peta", "kalender", "ics", "panduan kampus"]],
      ["latihan", ["ruang latihan", "latihan", "star", "tempo"]],
      ["cara_kerja", ["cara kerja", "cara pakai", "fitur", "internsync"]],
    ];
    for (const [topic, aliases] of topics) {
      if (aliases.some((a) => containsPhrase(norm, a))) {
        return { topic };
      }
    }
    return { topic: "umum" };
  }

  return {};
}

function buildActionPlan(
  intent: AssistantIntent,
  slots: Record<string, unknown>,
): ActionStep[] {
  switch (intent) {
    case "out_of_scope":
      return [{ id: "respond_oos", label: "Menjelaskan batas lingkup asisten INTERNSYNC" }];
    case "update_profile":
      return [
        { id: "parse", label: "Memahami pembaruan profil" },
        { id: "save_profile", label: "Menyimpan perubahan ke profilmu (bisa diurungkan)" },
        { id: "navigate", label: "Menampilkan ringkasan profil", targetRoute: "/akun#ringkasan-profil" },
      ];
    case "add_experience":
      return [
        { id: "parse", label: "Membaca detail pengalaman" },
        { id: "save_exp", label: "Menambahkan pengalaman ke profilmu" },
        { id: "navigate", label: "Membuka daftar pengalaman di profil", targetRoute: "/akun#ringkasan-profil" },
      ];
    case "extract_posting":
      return [
        { id: "parse", label: "Menyiapkan teks atau tautan lowongan" },
        { id: "extract", label: "Membedah syarat lowongan lewat mesin ekstraksi" },
        { id: "navigate", label: "Membuka Lembar Bedah", targetRoute: "/hasil" },
      ];
    case "check_eligibility":
      return [
        { id: "lookup", label: "Mencari lowongan terkait" },
        { id: "check", label: "Memeriksa kesesuaian syarat lowongan" },
        { id: "navigate", label: "Membuka rincian kelayakan", targetRoute: "/kelayakan" },
      ];
    case "list_urgent":
      return [
        { id: "query", label: "Memeriksa lamaran bertenggat dekat di papanmu" },
        { id: "navigate", label: "Menyorot tenggat dekat di Papan", targetRoute: "/papan" },
      ];
    case "move_application":
      return [
        { id: "validate", label: "Memeriksa aturan perpindahan 1 langkah" },
        { id: "move", label: "Memindahkan status kartu di Papan" },
        { id: "navigate", label: "Membuka Papan Lamaran", targetRoute: "/papan" },
      ];
    case "toggle_task":
      return [
        { id: "lookup", label: "Mencari tugas di peta persiapan" },
        { id: "toggle", label: "Memperbarui status centang tugas" },
      ];
    case "check_plan":
      return [
        { id: "lookup", label: "Membaca sisa tugas peta persiapan" },
        { id: "navigate", label: "Membuka Peta Persiapan", targetRoute: "/peta" },
      ];
    case "navigate": {
      const route = typeof slots.route === "string" ? slots.route : "/beranda";
      return [{ id: "navigate", label: `Mengarahkan ke ${route}`, targetRoute: route }];
    }
    case "start_practice":
      return [
        { id: "prepare", label: "Menyiapkan skenario Ruang Latihan" },
        { id: "navigate", label: "Membuka Ruang Latihan", targetRoute: "/latihan" },
      ];
    case "search_opportunities":
      return [
        { id: "search", label: "Mencari lowongan magang sesuai profil dan kata kunci" },
        { id: "present", label: "Menampilkan daftar peluang & tautan sumber asli", targetRoute: "/lowongan" },
      ];
    case "customize_portfolio":
      return [
        { id: "design_parse", label: "Membaca permintaan gaya desain portofolio" },
        { id: "design_apply", label: "Menerapkan perubahan ke Studio Portofolio", targetRoute: "/portofolio" },
      ];
    case "explain_feature":
      return [{ id: "answer", label: "Menjawab dari basis pengetahuan terverifikasi" }];
    case "career_consult":
      return [
        { id: "rag", label: "Menelusuri referensi INTERNSYNC & persiapan magang" },
        { id: "answer", label: "Menyusun saran praktis sesuai kondisimu" },
      ];
    case "undo_last_action":
      return [{ id: "undo", label: "Mengembalikan perubahan data terakhir" }];
  }
}

function detectSecondaryActions(
  raw: string,
  norm: string,
  primaryIntent: AssistantIntent,
): SecondaryAction[] {
  if (primaryIntent !== "career_consult" && primaryIntent !== "explain_feature") return [];
  if (isPromptInjection(raw)) return [];

  const actions: SecondaryAction[] = [];
  if (
    /\b(ubah|perbarui|ganti|isi|atur|set|tambah|masukkan)\b.*\b(profil|semester|ipk|prodi|skill|dokumen|tingkat\s+akhir)\b/i.test(
      norm,
    )
  ) {
    const slots = extractLocalSlots(raw, norm, "update_profile");
    if (Object.keys(slots).length > 0) {
      actions.push({
        intent: "update_profile",
        label: "Perbarui profil sekarang",
        description: "Simpan perubahan profil yang kamu sebutkan (bisa diurungkan 1 klik).",
        slots,
        safetyLevel: "write_undoable",
        targetRoute: "/akun#ringkasan-profil",
      });
    }
  }
  if (
    /(?:\b(?:cari|cariin|carikan|cek|rekomendasi|rekomendasiin|tampilkan|lihat)\b.{0,24}\b(?:lowongan|loker|peluang\s+magang)\b|\b(?:lowongan|loker)\s+(?:yang\s+)?(?:cocok|sesuai|terbaru|remote|hybrid)\b)/i.test(
      `${raw} ${norm}`,
    ) &&
    !/\b(tenggat|mepet|bedah|ekstrak)\b/i.test(norm)
  ) {
    actions.push({
      intent: "search_opportunities",
      label: "Cari Lowongan Cocok",
      description: "Tampilkan peluang magang aktif yang dicocokkan dengan profilmu.",
      slots: extractLocalSlots(raw, norm, "search_opportunities"),
      safetyLevel: "read_navigate",
      targetRoute: "/lowongan",
    });
  }
  if (/\b(wawancara|interview|presentasi|grogi|latihan)\b/i.test(norm)) {
    const slots = extractLocalSlots(raw, norm, "start_practice");
    const scenario = slots.scenario === "sidang" ? "wawancara" : String(slots.scenario ?? "wawancara");
    actions.push({
      intent: "start_practice",
      label: `Coba Ruang Latihan (${scenario})`,
      description: "Simulasi tanya-jawab gratis tanpa menyimpan rekaman audio.",
      slots: { ...slots, scenario },
      safetyLevel: "read_navigate",
      targetRoute: "/latihan",
    });
  }
  return actions.slice(0, 3);
}

const CONCEPTUAL_EXPLAIN_RE =
  /\b(apa\s+beda(?:nya)?|bedanya\s+apa|perbedaan|arti\s+status|maksud(?:nya)?\s+status|apa\s+itu|bagaimana\s+cara\s+kerja|gimana\s+cara\s+kerja|cara\s+kerja|jelaskan)\b/i;

const MULTI_INTENT_CONSULT_CUE_RE =
  /\b(bingung\s+mulai|mulai\s+dari\s+mana|kasih\s+tips|minta\s+tips|tips\s+(?:biar|supaya|agar|lolos|bikin|buat)|saran\s+(?:biar|supaya|mulai|persiapan)|cara\s+lolos|gimana\s+cara(?:nya)?|bagaimana\s+cara(?:nya)?)\b/i;

const MULTI_INTENT_BRIDGE_RE =
  /\b(sekalian|terus|sambil|sama\s+tolong|dan\s+(?:kasih|minta|ajarin|jelasin|ubah|perbarui))\b/i;

const EMOTIONAL_PRACTICE_CUE_RE =
  /\b(grogi|panik|takut|deg[\s-]*degan|minder|cemas|overthinking|down|stres)\b/i;

export function isMultiIntentConsultMessage(raw: string, normalized = ""): boolean {
  const hay = `${raw} ${normalized}`.trim();
  if (!hay) return false;
  if (MULTI_INTENT_CONSULT_CUE_RE.test(hay) && MULTI_INTENT_BRIDGE_RE.test(hay)) {
    return true;
  }
  // P1 (#94): Emotional distress paired with wanting interview practice escalates to SSE
  // so the student receives warm support + 1-click Ruang Latihan card.
  if (
    EMOTIONAL_PRACTICE_CUE_RE.test(hay) &&
    /\b(latihan|simulasi)\b.*\b(wawancara|interview)\b/i.test(hay)
  ) {
    return true;
  }
  return false;
}

/**
 * Parse a student chat message locally in the browser and validate against Zod schema.
 */
export function parseUtteranceLocally(
  rawText: string,
  threshold = DEFAULT_CONFIDENCE_THRESHOLD,
): AssistantParseResult {
  const utterance = normalizeSlang(rawText);
  const raw = utterance.raw.trim();
  const norm = utterance.normalized.trim();

  let intent: AssistantIntent = "out_of_scope";
  let confidence = 0.92;
  let alternatives: AssistantIntent[] = [];
  let promptInjectionBlocked = false;

  if (isPromptInjection(raw) || isPromptInjection(norm)) {
    intent = "out_of_scope";
    confidence = 0.99;
    promptInjectionBlocked = true;
  } else if (isProfileReviewQuery(raw, norm)) {
    intent = "explain_feature";
    confidence = 0.91;
    alternatives = ["update_profile", "career_consult"];
  } else if (norm) {
    const hasUrl = URL_RE.test(raw);
    const postingCueHits = (raw.match(POSTING_TEXT_CUES) ?? []).length;

    if (
      (raw.length >= 120 && postingCueHits >= 2) ||
      (hasUrl &&
        !/\b(bagaimana|jelaskan|privasi|aman)\b/i.test(norm) &&
        (norm.split(/\s+/).length <= 12 ||
          /\b(bedah|ekstrak|baca|lowongan|magang|cek|link|tautan)\b/i.test(norm)))
    ) {
      intent = "extract_posting";
      confidence = 0.93;
      alternatives = ["check_eligibility"];
    } else {
      const scores: Record<AssistantIntent, number> = Object.fromEntries(
        ASSISTANT_INTENTS.map((k) => [k, 0]),
      ) as Record<AssistantIntent, number>;

      for (const key of Object.keys(INTENT_RULES) as Exclude<AssistantIntent, "out_of_scope">[]) {
        let total = 0;
        for (const [pattern, weight] of INTENT_RULES[key]) {
          if (pattern.test(norm) || pattern.test(raw)) total += weight;
        }
        scores[key] = total;
      }

      const isExplicitNavCommand =
        /\b(buka|bukain|pencet|klik|tekan|arahkan\s+ke|masuk\s+ke|masuk\s+menu|pergi\s+ke|ke\s+halaman|hapus\s+akun|ekspor\s+data|unduh\s+data|ekspor\s+kalender|upload\s+cv|unggah\s+cv|unduh\s+pdf)\b/i.test(
          `${raw} ${norm}`,
        );
      if (
        scores.navigate > 0 &&
        /\b(ubah|perbarui|tambah|isi|hapus)\b/i.test(norm) &&
        !isExplicitNavCommand
      ) {
        scores.navigate *= 0.4;
      }
      if (
        scores.navigate >= 2.2 &&
        isExplicitNavCommand &&
        !hasUrl &&
        raw.length < 90 &&
        !/\b(cocok|remote|hybrid|onsite|wfh|jakarta|bandung|surabaya|terbaru)\b/i.test(raw)
      ) {
        scores.navigate += 0.8;
        if (scores.extract_posting > 0) scores.extract_posting *= 0.4;
        if (scores.check_plan > 0) scores.check_plan *= 0.4;
        if (scores.check_eligibility > 0) scores.check_eligibility *= 0.4;
        if (scores.search_opportunities > 0 && /\b(buka|bukain|masuk|arahkan|pencet|klik)\b/i.test(raw)) {
          scores.search_opportunities *= 0.4;
        }
        if (scores.customize_portfolio > 0 && /\b(unduh|download|ekspor|export)\b.*\b(pdf|pptx)\b/i.test(raw)) {
          scores.customize_portfolio *= 0.4;
        }
      }
      const isEligibilityQuestion =
        scores.check_eligibility >= 1.8 &&
        /\b(memenuhi\s+syarat|layak|masuk\s+syarat)\b/i.test(norm) &&
        /\b(lowongan|lamaran|posisi)\b/i.test(norm);
      if (
        scores.explain_feature > 0 &&
        /\b(bagaimana|apakah|kenapa|cara\s+kerja|rumus|dikirim\s+ke\s+ai)\b/i.test(norm) &&
        !isEligibilityQuestion
      ) {
        scores.explain_feature += 0.6;
      }
      // P0-2: Conceptual definition/difference questions (e.g. "Apa bedanya status
      // Memenuhi, Perlu dicek, dan Belum memenuhi di halaman kelayakan?") must NEVER
      // be hijacked by check_eligibility action.
      if (
        (CONCEPTUAL_EXPLAIN_RE.test(raw) || CONCEPTUAL_EXPLAIN_RE.test(norm)) &&
        scores.check_eligibility > 0 &&
        !/\b(cek\s+kelayakan\s+(?:aku|saya|gw)|aku\s+layak|saya\s+layak)\b/i.test(norm)
      ) {
        scores.check_eligibility *= 0.3;
        scores.explain_feature = Math.max(scores.explain_feature, 2.3);
      }

      if (isEligibilityQuestion && scores.explain_feature > 0 && !CONCEPTUAL_EXPLAIN_RE.test(raw)) {
        scores.check_eligibility += 0.8;
      }
      if (scores.start_practice > 0 && /\b(pindahkan|ke\s+kolom|ke\s+tahap|status)\b/i.test(norm)) {
        scores.start_practice *= 0.35;
      }
      // P0-A: Guard search_opportunities from hijacking GPA/red-flag/consultation questions (#73, #96)
      const hasOppConsultOrRedFlag =
        /(?:\b(?:harapan|auto\s+gugur|masih\s+bisa\s+daftar|aman\s+(?:ga|gak|tidak)|penipuan|palsu|biaya\s+administrasi|transfer|tahan\s+ijazah|red\s+flag)\b|\bipk\b.{0,24}\b(?:kecil|rendah|cuma|cma|\d[.,]\d)\b)/i.test(
          `${raw} ${norm}`,
        );
      if (hasOppConsultOrRedFlag) {
        if (scores.search_opportunities > 0) scores.search_opportunities *= 0.2;
        if (scores.explain_feature > 0 && !/\b(internsync|profil|data|ai|audio|suara)\b/i.test(norm)) {
          scores.explain_feature *= 0.4;
        }
        scores.career_consult = Math.max(scores.career_consult, 2.5);
      }

      if (
        scores.search_opportunities >= 2.0 &&
        !hasOppConsultOrRedFlag &&
        !/\b(tenggat|mepet|hampir\s+tutup|bedah|ekstrak|pindahkan)\b/i.test(norm)
      ) {
        scores.search_opportunities += 0.6;
        if (scores.update_profile > 0 && !/\b(ubah|perbarui|ganti|edit|tambah|simpan)\b/i.test(norm)) {
          scores.update_profile *= 0.3;
        }
        if (scores.check_eligibility > 0 && !/\b(layak|kelayakan|memenuhi\s+syarat)\b/i.test(norm)) {
          scores.check_eligibility *= 0.3;
        }
      }

      // P0-B: Guard add_experience from hijacking CV writing how-to questions (#86)
      const isHowToCvQuestion =
        /\b(cara\s+(?:nulis|menulis|bikin|buat)|gimana|bagaimana|tips|contoh|rumus\s+xyz|metode\s+star)\b/i.test(
          `${raw} ${norm}`,
        ) &&
        !/\b(tambah|tambahin|nambah|catat|simpan|masukin|masukkan)\s+(?:dong\s+)?(?:pengalaman|proyek|organisasi|kepanitiaan|pernah)\b/i.test(
          `${raw} ${norm}`,
        );
      if (
        isHowToCvQuestion &&
        (scores.add_experience > 0 || /\b(cv|ats|rumus\s+xyz|deskripsi\s+proyek)\b/i.test(`${raw} ${norm}`))
      ) {
        if (scores.add_experience > 0) scores.add_experience *= 0.2;
        scores.career_consult = Math.max(scores.career_consult, 2.5);
      }

      if (
        scores.customize_portfolio >= 2.0 &&
        !/\b(tambah|catat|masukkan)\s+pengalaman\s+(?:magang|kerja|organisasi|kepanitiaan)\s+di\b/i.test(
          norm,
        ) &&
        !/\b(ipk|semester|smt)\s+\d/i.test(norm)
      ) {
        scores.customize_portfolio += 0.6;
        if (scores.update_profile > 0) scores.update_profile *= 0.25;
        if (scores.add_experience > 0) scores.add_experience *= 0.25;
        if (scores.career_consult > 0 && !/\b(tips|cara\s+bikin\s+isi|isi\s+portofolio)\b/i.test(norm)) {
          scores.career_consult *= 0.3;
        }
      }

      if (
        scores.update_profile > 0 &&
        scores.add_experience > 0 &&
        !isHowToCvQuestion &&
        /\b(pengalaman|proyek|organisasi|kepanitiaan|pernah\s+magang)\b/i.test(norm)
      ) {
        scores.add_experience += 0.5;
      }
      if (scores.toggle_task > 0 && scores.check_plan > 0) {
        if (/\b(apa\s+saja|sisa\s+tugas|belum\s+aku\s+kerjakan|daftar\s+tugas|ringkas)\b/i.test(norm)) {
          scores.check_plan += 0.7;
        } else if (/\b(sudah\s+selesai|tandai\s+selesai)\b/i.test(norm)) {
          scores.toggle_task += 0.7;
        }
      }

      if (
        scores.update_profile > 0 &&
        !/\b(ubah|perbarui|ganti|edit|set|isi|tambah|masukkan|simpan|atur|hapus|buang|hilang)\b/i.test(
          `${raw} ${norm}`,
        ) &&
        /(?:\?|\b(?:kecepetan|terlalu\s+cepat|wajar|boleh\s+(?:tidak|gak|ga)|mending|menurut|mulai\s+dari\s+mana|masih\s+bisa|bisa\s+lolos|tips|saran|bingung|takut|grogi|sebenernya|sebenarnya)\b)/i.test(
          `${raw} ${norm}`,
        ) &&
        scores.check_eligibility < 1.8
      ) {
        scores.update_profile *= 0.35;
        scores.career_consult = Math.max(scores.career_consult, 2.3);
      }

      if (
        scores.career_consult >= 2.1 &&
        /\b(curhat|bingung|grogi|minder|takut|cemas|tips|saran|strategi|mending|bedanya|perbedaan|cara\s+menjawab|cara\s+bikin|cara\s+urus|belum\s+punya\s+pengalaman|ipk\s+(?:kecil|rendah|pas[\s-]*pasan)|ditolak|ghosting)\b/i.test(
          norm,
        ) &&
        !/\binternsync\b/i.test(norm)
      ) {
        scores.career_consult += 0.5;
      }

      // P0-6: Multi-intent consultation + web action (e.g. "bingung mulai dari mana,
      // sekalian ubah semesterku jadi 6" or "cek lowongan cocok terus kasih tips lolos screening")
      // keeps career_consult primary so the student gets full consultation + 1-click action card.
      if (isMultiIntentConsultMessage(raw, norm) && !/\b(porto|portofolio|navbar|hero|footer)\b/i.test(norm)) {
        scores.career_consult = Math.max(
          scores.career_consult,
          Math.max(scores.update_profile, scores.search_opportunities, 2.4) + 0.6,
        );
      }

      const oosHit = OOS_PATTERNS.some((re) => re.test(norm) || re.test(raw));
      const hasDomainCue = DOMAIN_CUES.test(norm) || DOMAIN_CUES.test(raw);
      const ranked = (
        Object.entries(scores).filter(([k]) => k !== "out_of_scope") as [
          AssistantIntent,
          number,
        ][]
      ).sort((a, b) => b[1] - a[1]);

      const [bestIntent, bestScore] = ranked[0];
      const [, secondScore] = ranked[1];

      if ((oosHit && bestScore < 1.8) || (bestScore < 1.1 && !hasDomainCue)) {
        intent = "out_of_scope";
        confidence = oosHit ? 0.92 : 0.82;
      } else if (bestScore < 1.1) {
        intent = bestScore > 0 ? bestIntent : "explain_feature";
        confidence = 0.42;
        alternatives = ranked.filter(([, s]) => s > 0).slice(0, 3).map(([k]) => k);
        if (alternatives.length === 0) alternatives = ["explain_feature", "navigate"];
      } else {
        intent = bestIntent;
        const margin = Math.max(0, bestScore - secondScore);
        confidence = Math.min(
          0.96,
          0.52 + 0.14 * Math.min(bestScore, 3) + 0.08 * Math.min(margin, 2),
        );
        if (secondScore >= bestScore * 0.85 && secondScore >= 1.5 && bestIntent !== "career_consult") {
          confidence = Math.min(confidence, 0.58);
        }
        confidence = Math.round(confidence * 10000) / 10000;
        alternatives = ranked
          .filter(([k, s]) => s > 0 && k !== bestIntent)
          .slice(0, 2)
          .map(([k]) => k);
      }
    }
  }

  const needsClarification = intent !== "out_of_scope" && confidence < threshold;
  const slots =
    needsClarification || intent === "out_of_scope"
      ? {}
      : extractLocalSlots(raw, norm, intent);
  const safetyLevel: ActionSafety =
    intent === "move_application" && slots.target_status === "withdrawn"
      ? "sensitive_confirm"
      : INTENT_SAFETY[intent];
  const clarificationOptions = needsClarification
    ? Array.from(new Set<AssistantIntent>([intent, ...alternatives])).slice(0, 3)
    : [];
  const actionPlan = needsClarification ? [] : buildActionPlan(intent, slots);
  const suggestedActions =
    needsClarification || promptInjectionBlocked
      ? []
      : detectSecondaryActions(raw, norm, intent);

  return AssistantParseResultSchema.parse({
    intent,
    confidence,
    needsClarification,
    clarificationOptions,
    normalizedText: utterance.normalized,
    slangReplacements: utterance.replacements,
    slots,
    safetyLevel,
    actionPlan,
    suggestedActions,
    promptInjectionBlocked,
  });
}

export type PendingProfileField =
  | "gpa"
  | "semester"
  | "program_name"
  | "skills_add"
  | "skills_remove"
  | "interests_add"
  | "any";

export type PendingSlotPrompt =
  | {
      intent: "update_profile";
      field: PendingProfileField;
    }
  | {
      intent: "add_experience";
    }
  | {
      intent: "move_application";
      postingQuery?: string;
    };

export type PendingSlotResolution =
  | { kind: "cancelled"; reply: string }
  | { kind: "reprompt"; reply: string }
  | { kind: "resolved"; parsed: AssistantParseResult }
  | { kind: "bypass" };

const CANCEL_PENDING_RE =
  /^(?:eh\s+)?(?:batal|batalin|gajadi|ga\s*jadi|gak\s*jadi|nggak\s*jadi|tidak\s*jadi|cancel|skip|lupakan|gak\s+usah|ga\s+usah|nggak\s+usah)(?:\s+(?:aja|deh|ya|yaa|bro+|kak+|dong|nih))*[.!?]*$/i;

const BYPASS_INTENTS = new Set<AssistantIntent>([
  "career_consult",
  "explain_feature",
  "navigate",
  "search_opportunities",
  "list_urgent",
  "start_practice",
  "customize_portfolio",
  "extract_posting",
  "check_plan",
  "check_eligibility",
  "undo_last_action",
]);

function hasUpdateProfileSlots(slots: Record<string, unknown>): boolean {
  return (
    typeof slots.semester === "number" ||
    typeof slots.gpa === "number" ||
    typeof slots.final_year === "boolean" ||
    typeof slots.program_name === "string" ||
    (Array.isArray(slots.skills_add) && slots.skills_add.length > 0) ||
    (Array.isArray(slots.skills_remove) && slots.skills_remove.length > 0) ||
    (Array.isArray(slots.interests_add) && slots.interests_add.length > 0) ||
    (Array.isArray(slots.documents_add) && slots.documents_add.length > 0)
  );
}

/**
 * Resolves a short follow-up answer against an active client-memory `PendingSlotPrompt`.
 * Pure & browser-local (0 PII sent to external AI).
 */
export function resolvePendingSlotReply(
  pending: PendingSlotPrompt,
  rawReply: string,
): PendingSlotResolution {
  const trimmed = rawReply.trim();
  if (!trimmed) return { kind: "bypass" };

  if (CANCEL_PENDING_RE.test(trimmed)) {
    return {
      kind: "cancelled",
      reply: "Oke, dibatalkan ya. Kalau butuh bantuan lain, tinggal bilang aja!",
    };
  }

  if (isPromptInjection(trimmed) || isHardOos(trimmed)) {
    return { kind: "bypass" };
  }

  const standalone = parseUtteranceLocally(trimmed);
  if (
    BYPASS_INTENTS.has(standalone.intent) &&
    !standalone.needsClarification &&
    standalone.confidence >= 0.72
  ) {
    return { kind: "bypass" };
  }
  if (trimmed.includes("?") && trimmed.split(/\s+/).length >= 4) {
    return { kind: "bypass" };
  }

  if (pending.intent === "update_profile") {
    const prefixMap: Record<PendingProfileField, string> = {
      gpa: "ubah ipk jadi ",
      semester: "ubah semester jadi ",
      program_name: "ubah prodi jadi ",
      skills_add: "tambah skill ",
      skills_remove: "hapus skill ",
      interests_add: "tambah minat ",
      any: "ubah profil ",
    };

    const synthetic = `${prefixMap[pending.field]}${trimmed}`;
    const norm = normalizeSlang(synthetic);
    const slots = extractLocalSlots(synthetic, norm.normalized, "update_profile");

    if (pending.field === "gpa" && typeof slots.gpa !== "number") {
      const anyNum = /\b(\d+(?:[.,]\d{1,2})?)\b/.exec(trimmed);
      if (anyNum) {
        return {
          kind: "reprompt",
          reply: "Angka IPK berada di antara 0,00 sampai 4,00 ya. Mau diubah ke angka berapa?",
        };
      }
      return { kind: "bypass" };
    }
    if (pending.field === "semester" && typeof slots.semester !== "number") {
      const anyNum = /\b(\d{1,2})\b/.exec(trimmed);
      if (anyNum) {
        return {
          kind: "reprompt",
          reply: "Semester yang valid antara 1 sampai 14 ya. Mau diubah ke semester berapa?",
        };
      }
      return { kind: "bypass" };
    }

    if (hasUpdateProfileSlots(slots)) {
      return {
        kind: "resolved",
        parsed: AssistantParseResultSchema.parse({
          intent: "update_profile",
          confidence: 0.94,
          needsClarification: false,
          clarificationOptions: [],
          normalizedText: norm.normalized,
          slangReplacements: norm.replacements,
          slots,
          safetyLevel: "write_undoable",
          actionPlan: buildActionPlan("update_profile", slots),
          suggestedActions: [],
          promptInjectionBlocked: false,
        }),
      };
    }
    return { kind: "bypass" };
  }

  if (pending.intent === "add_experience") {
    const synthetic = `tambah pengalaman ${trimmed}`;
    const norm = normalizeSlang(synthetic);
    const slots = extractLocalSlots(synthetic, norm.normalized, "add_experience");
    if (!slots.title && !slots.organization && trimmed.split(/\s+/).length >= 2) {
      slots.title = trimmed.slice(0, 100);
    }
    if (slots.title || slots.organization) {
      return {
        kind: "resolved",
        parsed: AssistantParseResultSchema.parse({
          intent: "add_experience",
          confidence: 0.92,
          needsClarification: false,
          clarificationOptions: [],
          normalizedText: norm.normalized,
          slangReplacements: norm.replacements,
          slots,
          safetyLevel: "write_undoable",
          actionPlan: buildActionPlan("add_experience", slots),
          suggestedActions: [],
          promptInjectionBlocked: false,
        }),
      };
    }
    return { kind: "bypass" };
  }

  if (pending.intent === "move_application") {
    const targetName =
      pending.postingQuery && pending.postingQuery !== "latest"
        ? pending.postingQuery
        : "terakhir";
    const synthetic = `pindahkan lamaran ${targetName} ke ${trimmed}`;
    const norm = normalizeSlang(synthetic);
    const slots = extractLocalSlots(synthetic, norm.normalized, "move_application");
    if (pending.postingQuery) {
      slots.posting_query = pending.postingQuery;
    }
    if (typeof slots.target_status === "string") {
      const safetyLevel: ActionSafety =
        slots.target_status === "withdrawn" ? "sensitive_confirm" : "write_undoable";
      return {
        kind: "resolved",
        parsed: AssistantParseResultSchema.parse({
          intent: "move_application",
          confidence: 0.94,
          needsClarification: false,
          clarificationOptions: [],
          normalizedText: norm.normalized,
          slangReplacements: norm.replacements,
          slots,
          safetyLevel,
          actionPlan: buildActionPlan("move_application", slots),
          suggestedActions: [],
          promptInjectionBlocked: false,
        }),
      };
    }
    return { kind: "bypass" };
  }

  return { kind: "bypass" };
}

/** Copy, 17-field schema labels, real workflow stages, deterministic lab rules, and authentic FAQs (docs/06 S0, docs/11). */

import type { StatusTone } from "@/components/domain/status-chip";

export const NAV_LINKS = [
  { href: "/beranda", label: "Beranda" },
  { href: "/papan", label: "Papan" },
  { href: "/latihan", label: "Latihan" },
  { href: "/privasi", label: "Privasi" },
] as const;

export const SAMPLE_POSTING_TEXT = [
  "Dicari: PR Intern (Divisi Komunikasi Korporat)",
  "PT Contoh Media Nusantara, penempatan Jakarta (Hybrid)",
  "",
  "Kualifikasi:",
  "- Mahasiswa aktif jurusan Ilmu Komunikasi, minimal semester 5 ke atas.",
  "- IPK minimal 3,00 dari skala 4,00.",
  "- Terbiasa menulis rilis media, copywriting, dan memakai Canva.",
  "- Lampirkan CV dan portofolio tulisan.",
  "",
  "Batas akhir lamaran: 20 Januari 2027.",
].join("\n");

/** Exact 17 fields extracted from schema/extraction.schema.json. */
export const EXTRACTION_FIELDS_17 = [
  "Posisi",
  "Perusahaan",
  "Bidang",
  "Lokasi",
  "Mode kerja",
  "Durasi magang",
  "Tanggal mulai",
  "Batas akhir",
  "Minimal semester",
  "Jurusan diterima",
  "IPK minimal",
  "Dokumen wajib",
  "Keterampilan wajib",
  "Nilai tambah",
  "Tipe program",
  "Fasilitas",
  "Kontak",
] as const;

/** Messy social-media caption vs dissected output for the Before/After slider. */
export const BEFORE_CAPTION_LINES = [
  "[OPEN RECRUITMENT MAGANG BATCH 4!!]",
  "Halo sobat kampus! PT Contoh Media Nusantara lagi buka lowongan PR Intern nih buat penempatan Jakarta (hybrid, 3 hari WFO).",
  "Syaratnya gampang banget: mhs aktif min smt 5 ke atas dari jurusan Ilkom / Hubungan Masyarakat, IPK min 3.00 ya.",
  "Wajib bisa copywriting, bikin rilis media, sama familiar Canva. Kirim CV + portofolio tulisan kamu sebelum 20 Jan 2027 ke karir@contohmedia.id.",
  "Yuk buruan daftar sebelum kuota penuh! #magang #internship #printern #infomagang",
] as const;

export const AFTER_DISSECTED_ROWS: {
  label: string;
  value: string;
  quote: string | null;
  status: string;
  tone: StatusTone;
}[] = [
  {
    label: "Posisi & mode kerja",
    value: "PR Intern · Hybrid (Jakarta)",
    quote: "PR Intern … penempatan Jakarta (hybrid)",
    status: "Ditemukan",
    tone: "ok",
  },
  {
    label: "Minimal semester & IPK",
    value: "Semester 5 · IPK 3,00",
    quote: "min smt 5 ke atas … IPK min 3.00",
    status: "Ditemukan",
    tone: "ok",
  },
  {
    label: "Dokumen & batas akhir",
    value: "CV, Portofolio · 20 Jan 2027",
    quote: "CV + portofolio tulisan … sebelum 20 Jan 2027",
    status: "Ditemukan",
    tone: "ok",
  },
  {
    label: "Uang saku / durasi",
    value: "Belum disebutkan",
    quote: null,
    status: "Belum disebutkan",
    tone: "neutral",
  },
];

export type StoryStage = {
  number: string;
  id: string;
  title: string;
  summary: string;
  detail: string;
  routeLabel: string;
  imageSrc: string;
  imageAlt: string;
  caption: string;
};

export const STORY_STAGES: StoryStage[] = [
  {
    number: "01",
    id: "bedah",
    title: "Bedah syarat beserta kutipan aslinya",
    summary:
      "Teks lowongan dipecah ke 17 bidang terstruktur. Setiap nilai membawa kutipan sumber yang bisa diklik dan disunting di tempat.",
    detail:
      "Bidang yang memang tidak ditulis di lowongan ditandai Belum disebutkan, bukan dikarang oleh AI.",
    routeLabel: "/hasil/pr-intern",
    imageSrc: "/images/shots/hasil.png",
    imageAlt:
      "Tangkapan layar halaman Lembar Bedah INTERNSYNC yang menampilkan kartu syarat PR Intern di kiri dan teks lowongan dengan sorotan kutipan biru muda di kanan",
    caption: "Tangkapan layar asli halaman Lembar Bedah (/hasil).",
  },
  {
    number: "02",
    id: "kelayakan",
    title: "Cek kelayakan dengan aturan pasti",
    summary:
      "Setelah kamu mengonfirmasi hasil bedah, mesin aturan deterministik mencocokkan semester, jurusan, IPK, dan dokumenmu.",
    detail:
      "Setiap baris memberi alasan satu kalimat dan saran tindak lanjut yang konkret, lengkap dengan akordeon bobot keterampilan.",
    routeLabel: "/kelayakan/pr-intern",
    imageSrc: "/images/shots/kelayakan.png",
    imageAlt:
      "Tangkapan layar halaman Kelayakan INTERNSYNC menampilkan status syarat terpenuhi, lima baris kriteria dengan gutter warna status, dan akordeon cara hitung",
    caption: "Tangkapan layar asli halaman Kelayakan (/kelayakan).",
  },
  {
    number: "03",
    id: "peta",
    title: "Susun peta persiapan mundur dari tenggat",
    summary:
      "Kekurangan syarat dan langkah dari panduan magang kampus yang kamu tempel diubah jadi daftar tugas bertanggal.",
    detail:
      "Jalur tenggat memetakan hari ini sampai batas akhir lamaran. Tugas bisa dicentang, diubah tanggalnya, atau ditambah sendiri.",
    routeLabel: "/peta/pr-intern",
    imageSrc: "/images/shots/peta.png",
    imageAlt:
      "Tangkapan layar halaman Peta Persiapan INTERNSYNC menampilkan bilah progres 40 persen, jalur tenggat horizontal, dan daftar tugas dengan tanggal serta label sumber",
    caption: "Tangkapan layar asli halaman Peta Persiapan (/peta).",
  },
  {
    number: "04",
    id: "papan",
    title: "Pantau semua lamaran di papan enam kolom",
    summary:
      "Pindahkan kartu dari Tersimpan sampai Hasil dengan seret atau menu keyboard, disertai pengingat email H-7, H-3, dan H-1.",
    detail:
      "Pengingat otomatis berhenti saat lamaran sudah dilamar atau jika kamu mematikan saklarnya di halaman Akun.",
    routeLabel: "/papan",
    imageSrc: "/images/shots/papan.png",
    imageAlt:
      "Tangkapan layar halaman Papan Lamaran INTERNSYNC menampilkan enam kolom status dengan kartu lamaran, hitungan mundur hari, progres tugas, dan tombol Pindahkan ke",
    caption: "Tangkapan layar asli halaman Papan Lamaran (/papan).",
  },
];

export type LabProfileState = {
  semester: number;
  gpa: number;
  hasCv: boolean;
  hasPortfolio: boolean;
  skills: string[];
};

export const LAB_SKILL_OPTIONS = [
  { key: "copywriting", label: "Copywriting", weight: 0.5, kind: "Wajib" },
  { key: "canva", label: "Canva", weight: 0.5, kind: "Wajib" },
  { key: "media relations", label: "Rilis media", weight: 0.2, kind: "Nilai tambah" },
] as const;

export const INITIAL_LAB_STATE: LabProfileState = {
  semester: 6,
  gpa: 3.45,
  hasCv: true,
  hasPortfolio: true,
  skills: ["copywriting", "canva"],
};

export function evaluateLabProfile(state: LabProfileState): {
  overallTone: StatusTone;
  overallTitle: string;
  overallDescription: string;
  passedCount: number;
  totalCount: number;
  skillScore: number;
  skillHint: string;
  criteria: { title: string; tone: StatusTone; reason: string }[];
} {
  const semOk = state.semester >= 5;
  const gpaOk = state.gpa >= 3.0;
  const formattedGpa = state.gpa.toFixed(2).replace(".", ",");

  const criteria: { title: string; tone: StatusTone; reason: string }[] = [
    {
      title: "Minimal semester (syarat: 5)",
      tone: semOk ? "ok" : "danger",
      reason: semOk
        ? `Kamu semester ${state.semester}, memenuhi syarat minimal semester 5.`
        : `Kamu semester ${state.semester}, masih di bawah syarat minimal semester 5.`,
    },
    {
      title: "IPK minimal (syarat: 3,00)",
      tone: gpaOk ? "ok" : "danger",
      reason: gpaOk
        ? `IPK kamu ${formattedGpa}, memenuhi batas minimal 3,00.`
        : `IPK kamu ${formattedGpa}, belum mencapai batas minimal 3,00.`,
    },
    {
      title: "Dokumen: CV",
      tone: state.hasCv ? "ok" : "danger",
      reason: state.hasCv
        ? "CV sudah kamu tandai tersedia di profil."
        : "Lowongan meminta CV. Masuk otomatis ke daftar tugas persiapan.",
    },
    {
      title: "Dokumen: Portofolio",
      tone: state.hasPortfolio ? "ok" : "danger",
      reason: state.hasPortfolio
        ? "Portofolio sudah kamu tandai tersedia di profil."
        : "Lowongan meminta portofolio tulisan. Masuk otomatis ke peta persiapan.",
    },
  ];

  const passedCount = criteria.filter((c) => c.tone === "ok").length;
  const totalCount = criteria.length;
  const failCount = totalCount - passedCount;

  const totalWeight = LAB_SKILL_OPTIONS.reduce((sum, s) => sum + s.weight, 0);
  const matchedWeight = LAB_SKILL_OPTIONS.reduce(
    (sum, s) => (state.skills.includes(s.key) ? sum + s.weight : sum),
    0,
  );
  const skillScore = Math.round((matchedWeight / totalWeight) * 100);
  const matchedLabels = LAB_SKILL_OPTIONS.filter((s) =>
    state.skills.includes(s.key),
  ).map((s) => s.label);

  const skillHint =
    matchedLabels.length === 0
      ? "Belum ada keterampilan yang dipilih. Bobot: Copywriting 0,5 · Canva 0,5 · Rilis media 0,2."
      : `Cocok pada ${matchedLabels.join(", ")} (bobot wajib 0,5, nilai tambah 0,2).`;

  if (failCount === 0) {
    return {
      overallTone: "ok",
      overallTitle: "Kamu memenuhi syarat",
      overallDescription:
        "Seluruh syarat mutlak terpenuhi oleh aturan kode. Kamu bisa langsung menyusun peta persiapan.",
      passedCount,
      totalCount,
      skillScore,
      skillHint,
      criteria,
    };
  }

  return {
    overallTone: "danger",
    overallTitle: "Belum memenuhi syarat",
    overallDescription: `${failCount} dari ${totalCount} syarat mutlak belum terpenuhi. Kekurangan otomatis ditandai agar kamu tahu bagian mana yang perlu dikejar.`,
    passedCount,
    totalCount,
    skillScore,
    skillHint,
    criteria,
  };
}

export const FAQ_ITEMS = [
  {
    id: "chatbot",
    question: "Kenapa tidak pakai chatbot umum saja?",
    answer:
      "Chatbot umum sering memberi jawaban berubah-ubah, kadang mengarang syarat yang tidak ada, dan meminta kamu menempelkan data profilmu ke layanan luar. Di INTERNSYNC, setiap syarat hasil baca wajib membawa kutipan sumber yang diverifikasi, keputusan kelayakan dihitung kode deterministik tanpa AI, dan hasilnya langsung terhubung ke peta tugas serta papan tenggat.",
  },
  {
    id: "kampus",
    question: "Apakah aturan magang kampus saya dijamin benar di sini?",
    answer:
      "INTERNSYNC tidak terhubung dengan pihak kampus atau fakultas mana pun. Kamu bisa menempel teks panduan magang dari prodimu sendiri saat menyusun peta persiapan, lalu memilih langkah yang relevan. Semua tugas dari sumber itu diberi label Dari panduan yang kamu tempel, dan aturan resmi kampus tetap yang berlaku.",
  },
  {
    id: "poster",
    question: "Apakah sudah bisa unggah poster lowongan dari Instagram?",
    answer:
      "Sudah bisa! Pilih tab Unggah poster (PNG, JPG, atau WebP, maks 5 MB) di kotak tempel atas. Gambar diproses langsung tanpa disimpan ke server, lalu hasilnya tetap kamu tinjau dan koreksi di Lembar Bedah. Kalau poster terlalu buram atau tautan Instagram butuh login, kamu selalu bisa menyalin teksnya.",
  },
  {
    id: "tamu",
    question: "Harus bikin akun dulu untuk mencoba?",
    answer:
      "Tidak perlu. Kamu bisa langsung menempel lowongan di kotak di atas sebagai tamu (batas 5 kali per jam). Hasilnya tampil di lembar bedah selama 60 menit tanpa menulis baris apa pun ke database. Masuk cukup dilakukan jika kamu ingin menyimpan lowongan, cek kelayakan dengan profilmu, dan mengatur papan lamaran.",
  },
  {
    id: "privasi",
    question: "Data saya disimpan di mana, dan bisa dihapus kapan saja?",
    answer:
      "Data akun disimpan di Supabase region Singapura dengan Row Level Security sehingga hanya akunmu yang dapat membacanya. Teks lowongan mentah tidak disimpan kecuali kamu menyalakan saklar izinnya. Kapan saja, kamu bisa mengunduh seluruh data dalam satu berkas JSON atau menghapus akun beserta seluruh barisnya di halaman Akun.",
  },
] as const;

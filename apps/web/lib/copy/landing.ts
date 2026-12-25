/** Copy and realistic labeled sample data for the landing workbench (docs/06 S0, §11). */

import type { Highlight } from "@/components/domain/evidence-text";
import type { TimelineItem } from "@/components/domain/route-timeline";
import type { StatusTone } from "@/components/domain/status-chip";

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
  "Batas akhir lamaran: 20 November 2026.",
].join("\n");

export type SampleFieldItem = {
  id: string;
  label: string;
  value: string;
  quote: string | null;
  statusLabel: string;
  tone: StatusTone;
  missingHint?: string;
};

function findHighlight(id: string, quote: string): Highlight {
  const start = SAMPLE_POSTING_TEXT.indexOf(quote);
  return {
    id,
    start,
    end: start >= 0 ? start + quote.length : 0,
  };
}

export const SAMPLE_FIELDS: SampleFieldItem[] = [
  {
    id: "position",
    label: "Posisi",
    value: "PR Intern",
    quote: "PR Intern",
    statusLabel: "Ditemukan",
    tone: "ok",
  },
  {
    id: "min_semester",
    label: "Minimal semester",
    value: "Semester 5",
    quote: "minimal semester 5 ke atas",
    statusLabel: "Ditemukan",
    tone: "ok",
  },
  {
    id: "min_gpa",
    label: "IPK minimal",
    value: "3,00",
    quote: "IPK minimal 3,00",
    statusLabel: "Ditemukan",
    tone: "ok",
  },
  {
    id: "deadline",
    label: "Batas akhir",
    value: "20 Nov 2026",
    quote: "20 November 2026",
    statusLabel: "Ditemukan",
    tone: "ok",
  },
  {
    id: "benefits",
    label: "Uang saku",
    value: "Belum disebutkan",
    quote: null,
    statusLabel: "Belum disebutkan",
    tone: "neutral",
    missingHint: "Tidak ada di lowongan. Kami tidak pernah menebak.",
  },
];

export const SAMPLE_HIGHLIGHTS: Highlight[] = SAMPLE_FIELDS.flatMap((field) =>
  field.quote ? [findHighlight(field.id, field.quote)] : [],
);

export type DemoProfileId = "ready" | "gap";

export type DemoEligibilityProfile = {
  id: DemoProfileId;
  buttonLabel: string;
  summaryMeta: string;
  bannerTone: StatusTone;
  bannerTitle: string;
  bannerDescription: string;
  skillScore: number;
  skillHint: string;
  criteria: {
    title: string;
    tone: StatusTone;
    reason: string;
  }[];
};

export const DEMO_PROFILES: Record<DemoProfileId, DemoEligibilityProfile> = {
  ready: {
    id: "ready",
    buttonLabel: "Profil contoh A: Smt 6, IPK 3,45",
    summaryMeta: "Ilmu Komunikasi · Semester 6 · IPK 3,45 · CV & Portofolio",
    bannerTone: "ok",
    bannerTitle: "Kamu memenuhi syarat",
    bannerDescription:
      "Empat syarat mutlak terpenuhi. Kamu bisa langsung menyusun peta persiapan sebelum 20 Nov 2026.",
    skillScore: 86,
    skillHint: "Cocok persis pada copywriting dan Canva; rilis media dihitung terpisah.",
    criteria: [
      {
        title: "Minimal semester",
        tone: "ok",
        reason: "Kamu semester 6, syaratnya minimal semester 5.",
      },
      {
        title: "Jurusan",
        tone: "ok",
        reason: "Ilmu Komunikasi sesuai dengan syarat lowongan.",
      },
      {
        title: "IPK minimal",
        tone: "ok",
        reason: "IPK kamu 3,45, melampaui batas 3,00.",
      },
      {
        title: "Dokumen: Portofolio",
        tone: "ok",
        reason: "Kamu sudah menandai portofolio di profilmu.",
      },
    ],
  },
  gap: {
    id: "gap",
    buttonLabel: "Profil contoh B: Smt 4, baru punya CV",
    summaryMeta: "Ilmu Komunikasi · Semester 4 · IPK 3,10 · Baru punya CV",
    bannerTone: "danger",
    bannerTitle: "Belum memenuhi syarat",
    bannerDescription:
      "Dua syarat mutlak belum terpenuhi. Sistem menandai kekurangannya tanpa menyembunyikan alasannya.",
    skillScore: 50,
    skillHint: "Cocok pada Canva; copywriting dan portofolio masuk daftar persiapan.",
    criteria: [
      {
        title: "Minimal semester",
        tone: "danger",
        reason: "Kamu semester 4, syaratnya minimal semester 5.",
      },
      {
        title: "Jurusan",
        tone: "ok",
        reason: "Ilmu Komunikasi sesuai dengan syarat lowongan.",
      },
      {
        title: "IPK minimal",
        tone: "ok",
        reason: "IPK kamu 3,10, memenuhi batas 3,00.",
      },
      {
        title: "Dokumen: Portofolio",
        tone: "danger",
        reason: "Lowongan meminta portofolio, belum ada di profilmu.",
      },
    ],
  },
};

export const SAMPLE_TIMELINE: TimelineItem[] = [
  { key: "today", label: "Hari ini", date: "2 Nov 2026", state: "now" },
  {
    key: "portfolio",
    label: "Susun portofolio",
    date: "12 Nov 2026",
    state: "next",
  },
  { key: "cv", label: "Rapikan CV", date: "13 Nov 2026", state: "next" },
  { key: "deadline", label: "Tenggat lamaran", date: "20 Nov 2026", state: "next" },
];

export type SampleTask = {
  id: string;
  title: string;
  due: string;
  urgent?: boolean;
  source: string;
  defaultChecked: boolean;
};

export const SAMPLE_TASKS: SampleTask[] = [
  {
    id: "t1",
    title: "Cek ulang seluruh syarat dan kontak rekruter",
    due: "Tenggat 6 Nov 2026",
    source: "Templat standar",
    defaultChecked: true,
  },
  {
    id: "t2",
    title: "Susun 3 contoh tulisan untuk portofolio",
    due: "Tenggat 12 Nov 2026",
    urgent: true,
    source: "Kekurangan kelayakan",
    defaultChecked: false,
  },
  {
    id: "t3",
    title: "Minta surat pengantar dari prodi (opsional)",
    due: "Tenggat 14 Nov 2026",
    source: "Dari panduan yang kamu tempel",
    defaultChecked: false,
  },
];

export const BOARD_COLUMNS_PREVIEW = [
  "Tersimpan",
  "Persiapan",
  "Siap",
  "Dilamar",
  "Wawancara",
  "Hasil",
] as const;

export const PRIVACY_GUARANTEES = [
  {
    title: "Profil akademik tidak pernah ke penyedia AI",
    detail:
      "Semester, IPK, jurusan, dan daftar dokumenmu hanya dibaca mesin aturan lokal di server kami.",
  },
  {
    title: "Teks lowongan tidak disimpan tanpa izinmu",
    detail:
      "Saklar penyimpanan teks mati secara bawaan. Kamu bisa nyalakan atau matikan kapan saja di halaman Akun.",
  },
  {
    title: "Ekspor JSON dan hapus akun kapan saja",
    detail:
      "Unduh seluruh data akunmu dalam satu berkas JSON, atau hapus akun beserta semua barisnya lewat konfirmasi dua langkah.",
  },
] as const;

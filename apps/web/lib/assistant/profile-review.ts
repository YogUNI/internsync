/**
 * 100% browser-local deterministic Profile & Experience Reviewer.
 *
 * Golden Rule #3 compliant: reads ONLY the signed-in student's own Supabase `profiles`
 * row via RLS directly inside the browser and NEVER sends profile/CV data to external AI.
 */

import type { ProfileExperience } from "@/lib/profile/schema";

export type LocalProfileSnapshot = {
  program_name: string | null;
  semester: number | null;
  final_year: boolean;
  gpa: number | null;
  skills: string[];
  interests: string[];
  documents_owned: string[];
  experiences: ProfileExperience[];
};

export type LocalProfileReview = {
  reply: string;
  chips: string[];
  targetLink: { label: string; href: string };
};

const DOC_LABELS: Record<string, string> = {
  cv: "CV",
  ktm: "KTM",
  transkrip: "Transkrip / KHS",
  portofolio: "Portofolio",
  surat_pengantar: "Surat pengantar",
  surat_aktif: "Surat aktif kuliah",
  sertifikat: "Sertifikat",
};

function formatGpa(gpa: number): string {
  return gpa.toFixed(2).replace(".", ",");
}

export function buildLocalProfileReview(profile: LocalProfileSnapshot | null): LocalProfileReview {
  if (!profile) {
    return {
      reply:
        "Profilmu masih kosong nih, jadi aku belum bisa kasih masukan spesifik soal pengalaman dan kesiapanmu.\n\n" +
        "Yuk isi dulu prodi, semester, skill, sama pengalamanmu (bisa juga unggah CV PDF secara lokal biar cepat terisi). Data profilmu aman di akunmu dan tidak pernah dikirim ke AI eksternal.",
      chips: ["Profil belum diisi"],
      targetLink: { label: "Lengkapi profil sekarang", href: "/mulai" },
    };
  }

  const skills = profile.skills.filter((s) => s.trim().length > 0);
  const docs = profile.documents_owned.filter((d) => d.trim().length > 0);
  const exps = profile.experiences;

  let score = 0;
  const strengths: string[] = [];
  const nextSteps: string[] = [];
  const chips: string[] = [];

  // 1. Studi & Semester
  if (profile.program_name && profile.semester) {
    score += 1;
    const semLabel = profile.final_year
      ? `semester ${profile.semester} (tingkat akhir)`
      : `semester ${profile.semester}`;
    strengths.push(`**Studi:** ${profile.program_name}, ${semLabel}.`);
    chips.push(`${profile.program_name} · Smt ${profile.semester}`);
  } else {
    nextSteps.push("Lengkapi **program studi & semester** supaya cek syarat mutlak lowongan lebih akurat.");
  }

  // 2. IPK
  if (profile.gpa !== null && profile.gpa > 0) {
    score += 1;
    const gpaStr = formatGpa(profile.gpa);
    chips.push(`IPK ${gpaStr}`);
    if (profile.gpa >= 3.5) {
      strengths.push(`**IPK ${gpaStr}:** udah sangat kuat buat lolos screening awal mayoritas program magang (termasuk BUMN/korporat).`);
    } else if (profile.gpa >= 3.0) {
      strengths.push(`**IPK ${gpaStr}:** aman buat mayoritas syarat minimal magang; tinggal diperkuat lewat proyek dan skill.`);
    } else {
      strengths.push(`**IPK ${gpaStr}:** tetap punya peluang kok, terutama di startup/agensi yang lebih melihat portofolio dan bukti proyek nyata.`);
      nextSteps.push("Fokus tonjolkan **2–3 proyek konkret atau portofolio** untuk menutup celah IPK saat melamar.");
    }
  } else {
    nextSteps.push("Isi **IPK terbaru** biar sistem bisa langsung mencocokkan syarat minimal IPK di lowongan.");
  }

  // 3. Keterampilan
  if (skills.length >= 4) {
    score += 1;
    const preview = skills.slice(0, 5).join(", ");
    strengths.push(`**Keterampilan (${skills.length} tercatat):** ${preview}${skills.length > 5 ? ", dll." : "."}`);
    chips.push(`${skills.length} skill`);
  } else if (skills.length > 0) {
    score += 0.5;
    strengths.push(`**Keterampilan (${skills.length} tercatat):** ${skills.join(", ")}.`);
    chips.push(`${skills.length} skill`);
    nextSteps.push("Tambahkan **2–3 skill pendukung lagi** (tools harian, bahasa, atau software kuliah) agar skor kecocokan lowongan naik.");
  } else {
    nextSteps.push("Tambahkan **minimal 3–5 keterampilan utama** yang benar-benar pernah kamu pakai di proyek atau kuliah.");
  }

  // 4. Pengalaman
  if (exps.length > 0) {
    score += 1;
    const latest = exps[0];
    const orgPart = latest.organization ? ` di ${latest.organization}` : "";
    strengths.push(
      `**Pengalaman (${exps.length} riwayat):** terakhir sebagai **${latest.title}**${orgPart}. Ini modal bagus buat bahan cerita wawancara metode STAR!`,
    );
    chips.push(`${exps.length} pengalaman`);
    const missingHighlight = exps.filter((e) => !e.highlight || e.highlight.trim().length < 15).length;
    if (missingHighlight > 0) {
      nextSteps.push("Lengkapi catatan singkat pencapaian/dampak di riwayat pengalamanmu biar makin mantap saat masuk CV.");
    }
  } else {
    nextSteps.push(
      "Belum ada **pengalaman** yang dicatat. Santai, kamu bisa mulai dari **proyek tugas besar kuliah, kepanitiaan, organisasi, atau lomba** yang pernah kamu ikuti!",
    );
  }

  // 5. Dokumen dasar
  const hasCv = docs.includes("cv");
  const hasPorto = docs.includes("portofolio");
  if (docs.length >= 2 && hasCv) {
    score += 1;
    const readableDocs = docs.map((d) => DOC_LABELS[d] ?? d).slice(0, 4).join(", ");
    strengths.push(`**Dokumen siap (${docs.length}):** ${readableDocs}.`);
    chips.push(`${docs.length} dokumen`);
  } else {
    if (!hasCv) {
      nextSteps.push("Siapkan **CV ATS 1 halaman** dulu lalu centang di daftar dokumen profilmu.");
    }
    if (!hasPorto) {
      nextSteps.push("Kalau mengincar bidang IT/desain/kreatif, nyicil **link portofolio** (GitHub/Figma/Notion) bakal jadi nilai plus besar.");
    }
  }

  const readinessPct = Math.min(100, Math.round((score / 5) * 100));
  const opener =
    readinessPct >= 80
      ? `Aku barusan ngecek profilmu secara lokal (tanpa kirim ke AI eksternal) — kesiapan profilmu udah di angka **${readinessPct}%**, keren banget!`
      : readinessPct >= 50
        ? `Aku udah lihat profilmu secara lokal (aman, tidak dikirim ke AI eksternal). Fondasimu udah kebentuk (**${readinessPct}% siap**), tinggal dipoles sedikit biar makin pede pas melamar!`
        : `Aku udah ngecek profilmu secara lokal (**${readinessPct}% siap**). Tenang, semua orang mulai dari sini kok — yuk lengkapi pelan-pelan biar gampang lolos screening awal!`;

  const sections: string[] = [opener];

  if (strengths.length > 0) {
    sections.push("**Yang sudah bagus dari profilmu:**\n" + strengths.map((s) => `- ${s}`).join("\n"));
  }
  if (nextSteps.length > 0) {
    sections.push(
      "**Saran paling pas buat ditingkatin selanjutnya:**\n" +
        nextSteps.slice(0, 3).map((s) => `- ${s}`).join("\n"),
    );
  } else {
    sections.push(
      "Profilmu udah rapi banget! Langkah seru berikutnya: coba tempel 1 lowongan incaran di `/beranda` buat lihat kecocokan aslinya, atau gas pemanasan wawancara di `/latihan`.",
    );
  }

  return {
    reply: sections.join("\n\n"),
    chips: chips.slice(0, 4),
    targetLink:
      nextSteps.length > 0
        ? { label: "Edit & lengkapi profil", href: "/akun#edit-profil" }
        : { label: "Coba bedah lowongan", href: "/beranda" },
  };
}

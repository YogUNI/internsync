/**
 * Deterministic UX helpers for Practice Room S6/S7/S8 (MAT-14C / E2.3):
 * - Scenario structure cheat-sheet (STAR / Sidang / Pitch)
 * - Per-turn transcript metrics pill formatter
 * - Clean Indonesian plain-text summary formatter for clipboard export
 * - Honest session-over-session trend comparison (no personality judgment)
 */

import type { PracticeScenario, PracticeSummary } from "@/lib/api/practice";
import type { TurnMetricsPayload } from "@/lib/practice/metrics";

export type CheatSheetStep = {
  code: string;
  title: string;
  prompt: string;
};

export type ScenarioCheatSheet = {
  shortTitle: string;
  heading: string;
  tip: string;
  steps: readonly CheatSheetStep[];
};

const CHEAT_SHEETS: Record<PracticeScenario, ScenarioCheatSheet> = {
  wawancara: {
    shortTitle: "STAR",
    heading: "Kerangka jawaban STAR",
    tip: "Tutup jawaban dengan satu angka atau dampak nyata agar penguji mudah mengingat kontribusimu.",
    steps: [
      {
        code: "S",
        title: "Situasi",
        prompt: "Ceritakan singkat konteks proyek, organisasi, atau masalah yang dihadapi.",
      },
      {
        code: "T",
        title: "Tugas",
        prompt: "Sebutkan peran spesifik dan target yang menjadi tanggung jawabmu.",
      },
      {
        code: "A",
        title: "Aksi",
        prompt: "Jelaskan langkah nyata yang kamu lakukan sendiri, bukan hanya tim.",
      },
      {
        code: "R",
        title: "Hasil",
        prompt: "Tutup dengan capaian terukur (persen, waktu hemat, jumlah pengguna, atau pelajaran).",
      },
    ],
  },
  sidang: {
    shortTitle: "Sidang",
    heading: "Alur jawaban sidang tugas akhir",
    tip: "Jawab langsung ke inti pertanyaan dulu dalam 1 kalimat, baru uraikan alasan metodologisnya.",
    steps: [
      {
        code: "1",
        title: "Masalah",
        prompt: "Tegaskan celah atau pertanyaan penelitian yang ingin dijawab.",
      },
      {
        code: "2",
        title: "Metode",
        prompt: "Jelaskan alasan memilih metode, data, dan alat ukur yang dipakai.",
      },
      {
        code: "3",
        title: "Hasil",
        prompt: "Sampaikan temuan utama beserta angka pembanding atau bukti uji.",
      },
      {
        code: "4",
        title: "Batas",
        prompt: "Akui keterbatasan penelitian secara jujur dan arah perbaikan ke depan.",
      },
    ],
  },
  presentasi: {
    shortTitle: "Pitch",
    heading: "Kerangka presentasi ringkas",
    tip: "Jaga tempo 110–170 kpm dengan jeda singkat antar poin utama agar audiens mudah menangkap pesan.",
    steps: [
      {
        code: "1",
        title: "Pesan utama",
        prompt: "Buka dengan satu kalimat gagasan inti yang paling penting diingat audiens.",
      },
      {
        code: "2",
        title: "Bukti / data",
        prompt: "Dukung pesanmu dengan 1–2 data, contoh kasus, atau demo singkat.",
      },
      {
        code: "3",
        title: "Ajakan",
        prompt: "Akhiri dengan langkah lanjutan atau kesimpulan jelas yang diharapkan.",
      },
    ],
  },
};

export function getScenarioCheatSheet(scenario: PracticeScenario): ScenarioCheatSheet {
  return CHEAT_SHEETS[scenario] ?? CHEAT_SHEETS.wawancara;
}

export function formatTurnMetricsPill(metrics?: TurnMetricsPayload | null): string | null {
  if (!metrics) return null;
  const speedPart =
    metrics.wpm > 0 ? `${Math.round(metrics.wpm)} kpm` : "Mode ketik";
  const parts = [speedPart, `${metrics.fillers} pengisi`];
  if (metrics.wpm > 0 || metrics.pauses > 0) {
    parts.push(`${metrics.pauses} jeda`);
  }
  return parts.join(" · ");
}

function readNum(obj: Record<string, unknown> | undefined, key: string): number {
  const val = obj?.[key];
  return typeof val === "number" && Number.isFinite(val) ? val : 0;
}

function readStr(obj: Record<string, unknown> | undefined, key: string, fallback = ""): string {
  const val = obj?.[key];
  return typeof val === "string" ? val : fallback;
}

function formatDecimalId(value: number): string {
  return String(Math.round(value * 10) / 10).replace(".", ",");
}

export type TrendBadge = {
  label: string;
  tone: "ok" | "warn" | "neutral";
};

/**
 * Compare current session summary against the most recent previous session
 * in the same scenario. Pure, deterministic, and non-judgmental.
 */
export function comparePracticeSummaries(
  current: PracticeSummary,
  previous: PracticeSummary | null | undefined,
): TrendBadge[] {
  if (!previous) return [];

  const badges: TrendBadge[] = [];

  const curScore = readNum(current.structure, "score");
  const prevScore = readNum(previous.structure, "score");
  const scoreDiff = curScore - prevScore;
  if (scoreDiff > 0) {
    badges.push({ label: `+${scoreDiff} bagian struktur`, tone: "ok" });
  } else if (scoreDiff < 0) {
    badges.push({ label: `${scoreDiff} bagian struktur`, tone: "warn" });
  } else {
    badges.push({ label: "Struktur stabil", tone: "neutral" });
  }

  const curFillers = readNum(current.fillers, "total");
  const prevFillers = readNum(previous.fillers, "total");
  const fillerDiff = curFillers - prevFillers;
  if (fillerDiff < 0) {
    badges.push({
      label: `${Math.abs(fillerDiff)} kata pengisi lebih sedikit`,
      tone: "ok",
    });
  } else if (fillerDiff > 0) {
    badges.push({ label: `+${fillerDiff} kata pengisi`, tone: "warn" });
  }

  const curWpm = readNum(current.tempo, "avg_wpm");
  const prevWpm = readNum(previous.tempo, "avg_wpm");
  const curTempoStatus = readStr(current.tempo, "status");
  const prevTempoStatus = readStr(previous.tempo, "status");
  if (curWpm > 0 && prevWpm > 0) {
    if (curTempoStatus === "ideal" && prevTempoStatus !== "ideal") {
      badges.push({ label: "Tempo masuk zona ideal", tone: "ok" });
    } else {
      const wpmDiff = Math.round(curWpm - prevWpm);
      const sign = wpmDiff > 0 ? "+" : "";
      badges.push({
        label: `Tempo ${Math.round(curWpm)} kpm (${sign}${wpmDiff})`,
        tone: curTempoStatus === "ideal" ? "ok" : "neutral",
      });
    }
  }

  return badges;
}

const PART_LABELS: Record<string, string> = {
  situasi: "Situasi",
  tugas: "Tugas",
  aksi: "Aksi",
  hasil: "Hasil",
  pertanyaan: "Pertanyaan penelitian",
  metode: "Metode",
  keterbatasan: "Keterbatasan",
  pesan: "Pesan utama",
  bukti: "Bukti / data",
  ajakan: "Ajakan bertindak",
  penutup: "Penutup",
};

/**
 * Format a PracticeSummary into a clean Indonesian plain-text note for clipboard copying.
 */
export function formatSummaryForClipboard({
  summary,
  scenarioLabel,
  sessionSubtitle,
}: {
  summary: PracticeSummary;
  scenarioLabel: string;
  sessionSubtitle?: string | null;
}): string {
  const score = readNum(summary.structure, "score");
  const totalOf = readNum(summary.structure, "of") || 4;
  const avgWpm = readNum(summary.tempo, "avg_wpm");
  const fillerTotal = readNum(summary.fillers, "total");
  const fillerPerMin = readNum(summary.fillers, "per_minute");
  const pauseTotal = readNum(summary.pauses, "total");
  const pauseAvg = readNum(summary.pauses, "avg_per_turn");

  const lines: string[] = [
    `Rangkuman Ruang Latihan INTERNSYNC (${scenarioLabel})`,
  ];
  if (sessionSubtitle) {
    lines.push(sessionSubtitle);
  }
  lines.push("");
  lines.push(`Struktur jawaban: ${score}/${totalOf} bagian terpenuhi`);
  lines.push(
    `Tempo bicara: ${avgWpm > 0 ? `${Math.round(avgWpm)} kpm` : "Mode ketik / belum terukur"}`,
  );
  lines.push(
    `Kata pengisi: ${fillerTotal} kata${fillerPerMin > 0 ? ` (${formatDecimalId(fillerPerMin)} kata/menit)` : ""}`,
  );
  lines.push(
    `Jeda panjang: ${pauseTotal} jeda (rata-rata ${formatDecimalId(pauseAvg)} per jawaban)`,
  );
  lines.push(
    `Durasi & giliran: ${summary.duration_total_s} dtk · ${summary.turns_answered} giliran`,
  );

  const rawParts = summary.structure?.parts;
  if (Array.isArray(rawParts) && rawParts.length > 0) {
    lines.push("");
    lines.push("Rincian struktur:");
    for (const item of rawParts) {
      if (typeof item !== "object" || item === null) continue;
      const rec = item as Record<string, unknown>;
      const name = readStr(rec, "name");
      if (!name) continue;
      const present = readNum(rec, "present") === 1;
      const note = readStr(rec, "note");
      const label = PART_LABELS[name] ?? name;
      lines.push(
        `- [${present ? "Terlihat" : "Perlu ditambah"}] ${label}${note ? `: ${note}` : ""}`,
      );
    }
  }

  if (summary.advice) {
    lines.push("");
    lines.push(`Saran utama: ${summary.advice}`);
  }

  return lines.join("\n");
}

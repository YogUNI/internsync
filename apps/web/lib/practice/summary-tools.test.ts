import { describe, expect, it } from "vitest";

import type { PracticeSummary } from "@/lib/api/practice";

import {
  comparePracticeSummaries,
  formatSummaryForClipboard,
  formatTurnMetricsPill,
  getScenarioCheatSheet,
} from "./summary-tools";

const BASE_SUMMARY: PracticeSummary = {
  tempo: { avg_wpm: 138, status: "ideal" },
  fillers: { total: 1, per_minute: 1.5 },
  pauses: { total: 1, avg_per_turn: 0.5 },
  duration_total_s: 42,
  turns_answered: 2,
  structure: {
    scenario: "wawancara",
    score: 4,
    of: 4,
    parts: [
      { name: "situasi", present: 1, note: "Konteks jelas." },
      { name: "tugas", present: 1, note: "Peran jelas." },
      { name: "aksi", present: 1, note: "Langkah spesifik." },
      { name: "hasil", present: 1, note: "Menyebut kenaikan 30%." },
    ],
  },
  advice: "Pertahankan struktur STAR dan angka dampak ini.",
};

describe("Practice Room E2.3 summary tools & cheat-sheets (MAT-14C)", () => {
  it("returns tailored cheat-sheets for wawancara, sidang, and presentasi", () => {
    expect(getScenarioCheatSheet("wawancara").shortTitle).toBe("STAR");
    expect(getScenarioCheatSheet("wawancara").steps).toHaveLength(4);
    expect(getScenarioCheatSheet("sidang").steps).toHaveLength(4);
    expect(getScenarioCheatSheet("presentasi").steps).toHaveLength(3);
  });

  it("formats per-turn transcript metrics pill cleanly for voice and typing modes", () => {
    expect(
      formatTurnMetricsPill({ wpm: 138.4, fillers: 1, pauses: 0, duration_s: 14 }),
    ).toBe("138 kpm · 1 pengisi · 0 jeda");

    expect(
      formatTurnMetricsPill({ wpm: 0, fillers: 2, pauses: 0, duration_s: 0 }),
    ).toBe("Mode ketik · 2 pengisi");

    expect(formatTurnMetricsPill(undefined)).toBeNull();
  });

  it("computes honest session-over-session trend badges", () => {
    const previous: PracticeSummary = {
      ...BASE_SUMMARY,
      tempo: { avg_wpm: 182, status: "cepat" },
      fillers: { total: 4, per_minute: 5.0 },
      structure: { ...BASE_SUMMARY.structure, score: 3 },
    };

    const trends = comparePracticeSummaries(BASE_SUMMARY, previous);
    expect(trends).toEqual([
      { label: "+1 bagian struktur", tone: "ok" },
      { label: "3 kata pengisi lebih sedikit", tone: "ok" },
      { label: "Tempo masuk zona ideal", tone: "ok" },
    ]);

    expect(comparePracticeSummaries(BASE_SUMMARY, null)).toEqual([]);
  });

  it("formats clipboard summary in clean Indonesian without em-dash", () => {
    const text = formatSummaryForClipboard({
      summary: BASE_SUMMARY,
      scenarioLabel: "Wawancara magang",
      sessionSubtitle: "Gaya Standar · 29 Des 2026",
    });

    expect(text).toContain("Rangkuman Ruang Latihan INTERNSYNC (Wawancara magang)");
    expect(text).toContain("Struktur jawaban: 4/4 bagian terpenuhi");
    expect(text).toContain("Tempo bicara: 138 kpm");
    expect(text).toContain("1,5 kata/menit");
    expect(text).toContain("- [Terlihat] Hasil: Menyebut kenaikan 30%.");
    expect(text).toContain("Saran utama: Pertahankan struktur STAR");
    expect(text).not.toContain("—");
  });
});

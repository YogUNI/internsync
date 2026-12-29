import { describe, expect, it } from "vitest";

import {
  countTechnicalTerms,
  evaluatePauseReaction,
  evaluateTurnReaction,
  FAST_TEMPO_WPM,
  hasConcreteOutcome,
  LONG_PAUSE_MS,
} from "./reactions";

describe("adaptive practice reactions (docs/07 §8, MAT-14)", () => {
  it("returns null for all evaluators when reactions are disabled", () => {
    expect(
      evaluateTurnReaction({
        scenario: "wawancara",
        transcript: "Saya mengerjakan tugas bersama tim di organisasi kampus selama dua bulan.",
        metrics: { wpm: 195, pauses: 0, fillers: 0, duration_s: 15 },
        enabled: false,
      }),
    ).toBeNull();

    expect(
      evaluatePauseReaction({
        silenceMs: LONG_PAUSE_MS + 1000,
        phase: "listening",
        enabled: false,
      }),
    ).toBeNull();
  });

  it("triggers fast_tempo cue when wpm exceeds 170 without interrupting", () => {
    const reaction = evaluateTurnReaction({
      scenario: "wawancara",
      transcript: "Saya memimpin proyek dan berhasil menaikkan jangkauan 30 persen.",
      metrics: { wpm: FAST_TEMPO_WPM + 5, pauses: 0, fillers: 0, duration_s: 20 },
      enabled: true,
    });

    expect(reaction).toMatchObject({
      kind: "fast_tempo",
      expression: "raised_brow_tilt",
      interrupt: false,
    });
    expect(reaction?.cue).toContain("pelan sedikit");

    // Boundary: exactly 170 wpm is still ideal
    expect(
      evaluateTurnReaction({
        scenario: "wawancara",
        transcript: "Saya memimpin proyek dan berhasil menaikkan jangkauan 30 persen.",
        metrics: { wpm: FAST_TEMPO_WPM, pauses: 0, fillers: 0, duration_s: 20 },
        enabled: true,
      }),
    ).toBeNull();
  });

  it("triggers dense_jargon when >= 4 technical terms appear without plain explanation", () => {
    const dense =
      "Kami migrasi microservices pakai Docker, Kubernetes, Redis caching, dan CI/CD pipeline.";
    expect(countTechnicalTerms(dense)).toBeGreaterThanOrEqual(4);

    const reaction = evaluateTurnReaction({
      scenario: "wawancara",
      transcript: dense,
      metrics: { wpm: 135, pauses: 1, fillers: 0, duration_s: 20 },
      enabled: true,
    });
    expect(reaction).toMatchObject({
      kind: "dense_jargon",
      expression: "curious_tilt",
      interrupt: false,
    });

    // When explained plainly ("artinya ..."), no jargon cue is needed
    const explained = `${dense} Artinya proses rilis berhasil lebih cepat 40 persen.`;
    expect(
      evaluateTurnReaction({
        scenario: "wawancara",
        transcript: explained,
        metrics: { wpm: 135, pauses: 1, fillers: 0, duration_s: 20 },
        enabled: true,
      }),
    ).toBeNull();
  });

  it("triggers missing_outcome on substantive wawancara answers lacking concrete results", () => {
    const noOutcome =
      "Waktu kuliah semester lima saya membantu panitia acara kampus mengurus publikasi dan koordinasi desain poster bersama divisi kreatif.";
    expect(hasConcreteOutcome(noOutcome)).toBe(false);

    const reaction = evaluateTurnReaction({
      scenario: "wawancara",
      transcript: noOutcome,
      metrics: { wpm: 130, pauses: 1, fillers: 1, duration_s: 25 },
      enabled: true,
    });
    expect(reaction).toMatchObject({
      kind: "missing_outcome",
      expression: "curious_brow",
      interrupt: false,
    });

    // Does not trigger on non-wawancara scenarios
    expect(
      evaluateTurnReaction({
        scenario: "presentasi",
        transcript: noOutcome,
        metrics: { wpm: 130, pauses: 1, fillers: 1, duration_s: 25 },
        enabled: true,
      }),
    ).toBeNull();

    // Does not trigger when a concrete result is mentioned
    const withOutcome = `${noOutcome} Hasilnya pendaftar meningkat 35 persen dari target.`;
    expect(hasConcreteOutcome(withOutcome)).toBe(true);
    expect(
      evaluateTurnReaction({
        scenario: "wawancara",
        transcript: withOutcome,
        metrics: { wpm: 130, pauses: 1, fillers: 1, duration_s: 25 },
        enabled: true,
      }),
    ).toBeNull();
  });

  it("triggers non-interrupting patient_nod on silence >= 5s during listening or waiting", () => {
    expect(
      evaluatePauseReaction({
        silenceMs: 4999,
        phase: "listening",
        enabled: true,
      }),
    ).toBeNull();

    expect(
      evaluatePauseReaction({
        silenceMs: LONG_PAUSE_MS,
        phase: "listening",
        enabled: true,
      }),
    ).toEqual({
      kind: "long_pause",
      expression: "patient_nod",
      label: "Mengangguk menunggu",
      cue: null,
      interrupt: false,
    });

    expect(
      evaluatePauseReaction({
        silenceMs: LONG_PAUSE_MS + 2000,
        phase: "thinking",
        enabled: true,
      }),
    ).toBeNull();
  });
});

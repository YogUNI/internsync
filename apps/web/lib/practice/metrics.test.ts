import { describe, expect, it } from "vitest";
import {
  PAUSE_THRESHOLD_MS,
  computeMetrics,
  countFillers,
  countPauses,
  countWords,
} from "./metrics";
import { rmsLevelFromSamples } from "./use-mic-level";

describe("practice delivery metrics (docs/07 §5)", () => {
  it("counts words and Indonesian filler lexicon accurately", () => {
    const sample =
      "Eee, jadi saya tuh apa ya, emmm mengelola konten Instagram kayak gitu deh, nah hasilnya naik.";
    expect(countWords(sample)).toBe(16);
    // fillers: Eee, jadi, apa ya, emmm, kayak, gitu, nah => 7
    expect(countFillers(sample)).toBe(7);
    expect(countFillers("Saya merancang kalender konten mingguan untuk HMJ.")).toBe(0);
    expect(countWords("   ")).toBe(0);
  });

  it("counts pauses strictly above 1.2s threshold", () => {
    // Gaps: 800ms (no), 1200ms (boundary: no), 1201ms (yes), 2500ms (yes)
    const timestamps = [0, 800, 2000, 3201, 5701];
    expect(countPauses(timestamps, PAUSE_THRESHOLD_MS)).toBe(2);
    expect(countPauses([1000])).toBe(0);
  });

  it("computes WPM, duration_s, fillers, and pauses deterministically", () => {
    // 25 words in 12.5 seconds -> 120.0 WPM
    const words25 = Array.from({ length: 25 }, (_, i) => `kata${i}`).join(" ");
    const result = computeMetrics(`${words25} eee nah`, [0, 4000, 8000, 13500]);
    expect(result.duration_s).toBe(13.5);
    expect(result.pauses).toBe(3);
    expect(result.fillers).toBe(2);
    // 27 words / (13.5 / 60) = 120.0 WPM
    expect(result.wpm).toBe(120);

    const explicit = computeMetrics("Satu dua tiga empat lima enam", [], { durationMs: 3000 });
    expect(explicit.duration_s).toBe(3);
    expect(explicit.wpm).toBe(120);
  });

  it("computes normalized RMS mic level without exceeding [0, 1]", () => {
    expect(rmsLevelFromSamples(new Uint8Array(0))).toBe(0);
    expect(rmsLevelFromSamples(new Uint8Array([128, 128, 128, 128]))).toBe(0);
    expect(rmsLevelFromSamples(new Uint8Array([0, 255, 0, 255]))).toBe(1);
    const moderate = rmsLevelFromSamples(new Uint8Array([148, 108, 148, 108]));
    expect(moderate).toBeGreaterThan(0.2);
    expect(moderate).toBeLessThan(0.8);
  });
});

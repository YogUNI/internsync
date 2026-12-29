import { describe, expect, it } from "vitest";

import {
  createAnalyserLipSyncSource,
  createLipSyncController,
  extractVisemeSequence,
  sliceSpokenWord,
} from "./lipsync";

describe("Dual-Source Multi-Vowel Lip-Sync Engine (MAT-14B / E2.2)", () => {
  it("maps Indonesian vowels accurately to VRM visemes", () => {
    expect(extractVisemeSequence("magang")).toEqual(["aa", "aa"]);
    expect(extractVisemeSequence("maaf")).toEqual(["aa"]);
    expect(extractVisemeSequence("kontribusi")).toEqual(["oh", "ih", "ou", "ih"]);
    expect(extractVisemeSequence("perkenalkan")).toEqual(["ee", "ee", "aa", "aa"]);
    expect(extractVisemeSequence("CV")).toEqual([]);
  });

  it("slices spoken words cleanly from full text using charIndex and charLength", () => {
    const text = "Ceritakan proyek magang terbaikmu.";
    expect(sliceSpokenWord(text, 0, 9)).toBe("Ceritakan");
    expect(sliceSpokenWord(text, 10)).toBe("proyek");
    expect(sliceSpokenWord(text, 17, 6)).toBe("magang");
  });

  it("drives corresponding vowel visemes on speechSynthesis boundary events and decays to zero on end", () => {
    const ctrl = createLipSyncController();
    const sentence = "Tolong jelaskan solusi utamamu.";
    ctrl.onSpeechStart(sentence);

    // Boundary on "solusi" (oh -> ou -> ih)
    const idx = sentence.indexOf("solusi");
    ctrl.onBoundary(idx, 6);

    const w1 = ctrl.step(0.05, true);
    expect(w1.oh).toBeGreaterThan(0.2);

    // Advance into second syllable ("lu" -> ou)
    ctrl.step(0.1, true);
    const w2 = ctrl.step(0.08, true);
    expect(w2.ou).toBeGreaterThan(0.15);

    // Stop speaking -> smoothly decays back to 0
    ctrl.onSpeechEnd();
    let finalWeights = w2;
    for (let i = 0; i < 30; i += 1) {
      finalWeights = ctrl.step(0.05, false);
    }
    expect(finalWeights).toEqual({ aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 });
    expect(ctrl.getOpenness()).toBe(0);
  });

  it("falls back to text-paced Indonesian vowel cycling when browser omits onBoundary", () => {
    const ctrl = createLipSyncController();
    ctrl.onSpeechStart("Halo, apa kabarmu hari ini?");

    let sawOpen = false;
    for (let i = 0; i < 15; i += 1) {
      const weights = ctrl.step(0.05, true);
      if (weights.aa > 0.2 || weights.oh > 0.2 || weights.ih > 0.2) {
        sawOpen = true;
      }
    }
    expect(sawOpen).toBe(true);
  });

  it("supports Web Audio AnalyserNode RMS source cleanly as Priority 1", () => {
    const ctrl = createLipSyncController();
    const fakeAnalyser = {
      fftSize: 64,
      getByteTimeDomainData(arr: Uint8Array) {
        // Strong alternating waveform around center 128
        for (let i = 0; i < arr.length; i += 1) {
          arr[i] = i % 2 === 0 ? 188 : 68;
        }
      },
    };
    const source = createAnalyserLipSyncSource(fakeAnalyser);
    expect(source.getRmsLevel()).toBeGreaterThan(0.5);

    ctrl.attachAudioSource(source);
    const w = ctrl.step(0.06, false);
    expect(w.aa).toBeGreaterThan(0.35);
    expect(ctrl.getOpenness()).toBeGreaterThan(0.35);
  });
});

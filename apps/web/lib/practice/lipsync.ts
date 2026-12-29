/**
 * Dual-Source Multi-Vowel Lip-Sync Engine for Practice Room 3D VRM (MAT-14B / E2.2).
 *
 * Source 1 (active by default, Rp 0): Browser `speechSynthesis` `onBoundary` events
 * mapped to Indonesian vowels (`a -> aa`, `i -> ih`, `u -> ou`, `e -> ee`, `o -> oh`)
 * with smooth damped interpolation and text-paced fallback for browsers that omit
 * boundary events.
 *
 * Source 2 (ready for future audio streams): Web Audio `AnalyserNode` RMS amplitude
 * interface (`createAnalyserLipSyncSource`) so streamed MP3/WAV TTS can plug in
 * without modifying the 3D stage.
 */

export type VisemeKey = "aa" | "ih" | "ou" | "ee" | "oh";

export type VisemeWeights = Record<VisemeKey, number>;

export const VISEME_KEYS: readonly VisemeKey[] = ["aa", "ih", "ou", "ee", "oh"];

export interface LipSyncAudioSource {
  /** Normalized RMS speech energy in `[0, 1]`. */
  getRmsLevel(): number;
}

export interface LipSyncController {
  onSpeechStart(text: string): void;
  onBoundary(charIndex: number, charLength?: number): void;
  onSpeechEnd(): void;
  attachAudioSource(source: LipSyncAudioSource | null): void;
  step(deltaSec: number, speaking: boolean): VisemeWeights;
  getWeights(): VisemeWeights;
  getOpenness(): number;
  reset(): void;
}

const VOWEL_TO_VISEME: Record<string, VisemeKey> = {
  a: "aa",
  i: "ih",
  u: "ou",
  e: "ee",
  o: "oh",
};

export function createZeroVisemes(): VisemeWeights {
  return { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
}

/**
 * Extract ordered Indonesian vowel visemes from a word or phrase slice.
 * Handles basic diphthongs (`ai`, `au`, `oi`) and strips diacritics cleanly.
 */
export function extractVisemeSequence(segment: string): VisemeKey[] {
  const normalized = segment
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const result: VisemeKey[] = [];
  let prevWasSameVowel = false;
  let lastVowelChar = "";
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    const viseme = VOWEL_TO_VISEME[ch];
    if (!viseme) {
      prevWasSameVowel = false;
      lastVowelChar = "";
      continue;
    }

    // Deduplicate only immediately adjacent identical vowels (e.g. "maaf" -> single "aa")
    // while keeping consonant-separated syllables ("ma-gang" -> ["aa", "aa"]).
    if (prevWasSameVowel && ch === lastVowelChar) {
      continue;
    }
    result.push(viseme);
    prevWasSameVowel = true;
    lastVowelChar = ch;
  }
  return result;
}

/**
 * Resolve the primary word slice at `charIndex` from full spoken text.
 */
export function sliceSpokenWord(
  text: string,
  charIndex: number,
  charLength?: number,
): string {
  if (!text) return "";
  const safeStart = Math.max(0, Math.min(text.length, Math.floor(charIndex)));
  if (typeof charLength === "number" && charLength > 0) {
    return text.slice(safeStart, Math.min(text.length, safeStart + Math.floor(charLength)));
  }
  const rest = text.slice(safeStart);
  const match = /^[\p{L}\p{N}'-]+/u.exec(rest);
  return match ? match[0] : rest.slice(0, 12);
}

/**
 * Wrap a browser Web Audio `AnalyserNode` into a normalized RMS `LipSyncAudioSource`.
 */
export function createAnalyserLipSyncSource(
  analyser: Pick<AnalyserNode, "fftSize" | "getByteTimeDomainData">,
  gain: number = 3.2,
): LipSyncAudioSource {
  const buffer = new Uint8Array(Math.max(32, analyser.fftSize || 256));
  return {
    getRmsLevel(): number {
      analyser.getByteTimeDomainData(buffer);
      let sumSq = 0;
      for (let i = 0; i < buffer.length; i += 1) {
        const centered = (buffer[i] - 128) / 128;
        sumSq += centered * centered;
      }
      const rms = Math.sqrt(sumSq / buffer.length);
      return Math.max(0, Math.min(1, rms * gain));
    },
  };
}

/**
 * Create a stateful dual-source multi-vowel lip-sync controller.
 */
export function createLipSyncController(): LipSyncController {
  const current: VisemeWeights = createZeroVisemes();
  let audioSource: LipSyncAudioSource | null = null;

  let activeText = "";
  let fullSequence: VisemeKey[] = [];
  let wordSequence: VisemeKey[] = [];
  let wordElapsed = 0;
  let wordDuration = 0.28;
  let boundaryReceived = false;
  let sinceLastBoundary = 0;
  let speechElapsed = 0;
  let active = false;

  const clearSpeechState = () => {
    active = false;
    wordSequence = [];
    wordElapsed = 0;
    boundaryReceived = false;
    sinceLastBoundary = 0;
    speechElapsed = 0;
  };

  const onSpeechStart = (text: string) => {
    activeText = text;
    fullSequence = extractVisemeSequence(text);
    wordSequence = fullSequence.slice(0, 3);
    wordElapsed = 0;
    wordDuration = Math.max(0.22, wordSequence.length * 0.13);
    boundaryReceived = false;
    sinceLastBoundary = 0;
    speechElapsed = 0;
    active = text.trim().length > 0;
  };

  const onBoundary = (charIndex: number, charLength?: number) => {
    if (!activeText) return;
    const slice = sliceSpokenWord(activeText, charIndex, charLength);
    const seq = extractVisemeSequence(slice);
    boundaryReceived = true;
    sinceLastBoundary = 0;
    wordElapsed = 0;
    if (seq.length > 0) {
      wordSequence = seq;
      wordDuration = Math.max(0.18, Math.min(0.65, seq.length * 0.135));
    } else {
      // Consonants/punctuation: brief gentle closure before next word
      wordSequence = [];
      wordDuration = 0.14;
    }
  };

  const onSpeechEnd = () => {
    clearSpeechState();
  };

  const attachAudioSource = (source: LipSyncAudioSource | null) => {
    audioSource = source;
  };

  const step = (deltaSec: number, speaking: boolean): VisemeWeights => {
    const dt = Math.max(0.001, Math.min(0.1, deltaSec));
    const target: VisemeWeights = createZeroVisemes();

    // Priority 1: Live Web Audio AnalyserNode source if attached and audible
    const rms = audioSource ? Math.max(0, Math.min(1, audioSource.getRmsLevel())) : 0;
    if (rms > 0.015) {
      const primary = Math.min(0.92, rms * 1.1);
      const secondaryMod = 0.5 + 0.5 * Math.sin((speechElapsed + dt) * 9.5);
      target.aa = primary * (0.72 + 0.28 * secondaryMod);
      target.oh = primary * 0.22 * (1 - secondaryMod);
      target.ih = primary * 0.14 * secondaryMod;
      speechElapsed += dt;
    } else if (speaking && (active || fullSequence.length > 0)) {
      speechElapsed += dt;
      sinceLastBoundary += dt;
      wordElapsed += dt;

      let chosenViseme: VisemeKey | null = null;
      let envelope = 0;

      if (boundaryReceived && sinceLastBoundary <= 0.52) {
        // Priority 2: Driven directly by `speechSynthesis.onBoundary` vowel sequence
        if (wordSequence.length > 0 && wordElapsed <= wordDuration + 0.12) {
          const progress = Math.min(0.999, wordElapsed / Math.max(0.12, wordDuration));
          const idx = Math.min(
            wordSequence.length - 1,
            Math.floor(progress * wordSequence.length),
          );
          chosenViseme = wordSequence[idx];
          const localPhase = (progress * wordSequence.length) % 1;
          // Smooth bell curve per syllable (peaks smoothly at mid-vowel)
          envelope = Math.sin(localPhase * Math.PI) * 0.78 + 0.16;
        }
      } else if (fullSequence.length > 0) {
        // Text-paced fallback for browsers that omit speechSynthesis boundary events
        const syllableRate = 6.2; // ~6.2 Indonesian syllables/sec at 1.0x rate
        const cursor = speechElapsed * syllableRate;
        const idx = Math.floor(cursor) % fullSequence.length;
        const localPhase = cursor % 1;
        chosenViseme = fullSequence[idx];
        envelope = Math.sin(localPhase * Math.PI) * 0.68 + 0.14;
      }

      if (chosenViseme) {
        target[chosenViseme] = Math.min(0.9, envelope);
        // Subtle natural co-articulation blend on open vowels
        if (chosenViseme === "aa") {
          target.oh = envelope * 0.12;
        } else if (chosenViseme === "ee") {
          target.ih = envelope * 0.16;
        }
      }
    } else if (!speaking) {
      active = false;
    }

    // Damped attack/release smoothing for organic lip motion
    for (const key of VISEME_KEYS) {
      const rate = target[key] > current[key] ? 22 : 14;
      const alpha = 1 - Math.exp(-rate * dt);
      current[key] += (target[key] - current[key]) * alpha;
      if (current[key] < 0.002) {
        current[key] = 0;
      }
    }

    return { ...current };
  };

  const getWeights = (): VisemeWeights => ({ ...current });

  const getOpenness = (): number => {
    let maxVal = 0;
    for (const key of VISEME_KEYS) {
      if (current[key] > maxVal) maxVal = current[key];
    }
    return maxVal;
  };

  const reset = () => {
    clearSpeechState();
    activeText = "";
    fullSequence = [];
    for (const key of VISEME_KEYS) {
      current[key] = 0;
    }
  };

  return {
    onSpeechStart,
    onBoundary,
    onSpeechEnd,
    attachAudioSource,
    step,
    getWeights,
    getOpenness,
    reset,
  };
}

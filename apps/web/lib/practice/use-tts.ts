/** Browser speechSynthesis TTS hook (`id-ID`; docs/07 §6, docs/10 8.2, MAT-14B). */

"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

export const TTS_RATE_OPTIONS = [0.9, 1.0, 1.15] as const;
export type TtsRate = (typeof TTS_RATE_OPTIONS)[number];

const RATE_STORAGE_KEY = "internsync:practice:tts-rate";
const MUTED_STORAGE_KEY = "internsync:practice:tts-muted";

const subscribeNoop = () => () => {};
const getClientTtsSupported = () =>
  typeof window !== "undefined" &&
  "speechSynthesis" in window &&
  typeof SpeechSynthesisUtterance !== "undefined";
const getServerTtsSupported = () => false;

export function formatTtsRateLabel(rate: TtsRate): string {
  if (rate === 0.9) return "0,9×";
  if (rate === 1.15) return "1,15×";
  return "1,0×";
}

export function loadTtsRatePreference(): TtsRate {
  if (typeof window === "undefined") return 1.0;
  try {
    const raw = window.localStorage.getItem(RATE_STORAGE_KEY);
    const num = Number(raw);
    if (num === 0.9 || num === 1.0 || num === 1.15) {
      return num;
    }
  } catch {
    // Ignore storage restriction
  }
  return 1.0;
}

export function saveTtsRatePreference(rate: TtsRate): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RATE_STORAGE_KEY, String(rate));
  } catch {
    // Ignore storage restriction
  }
}

export function loadTtsMutedPreference(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTED_STORAGE_KEY) === "1";
  } catch {
    // Ignore storage restriction
  }
  return false;
}

export function saveTtsMutedPreference(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MUTED_STORAGE_KEY, muted ? "1" : "0");
  } catch {
    // Ignore storage restriction
  }
}

/**
 * Score and pick the most natural Indonesian (`id-ID`) voice available in browser.
 * Prefers Neural / Natural / Google / Microsoft Gadis or Ardi / Damayanti voices.
 */
export function pickBestIndonesianVoice(
  voices: readonly SpeechSynthesisVoice[],
  lang: string = "id-ID",
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const targetLang = lang.toLowerCase();

  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = -1;

  for (const voice of voices) {
    const vLang = (voice.lang || "").toLowerCase();
    const isExact = vLang === targetLang;
    const isPrefix = vLang.startsWith("id");
    if (!isExact && !isPrefix) continue;

    let score = isExact ? 20 : 10;
    const name = (voice.name || "").toLowerCase();
    if (/natural|neural|online/.test(name)) score += 30;
    if (/google\s+bahasa\s+indonesia/.test(name)) score += 26;
    if (/gadis|ardi|damayanti/.test(name)) score += 22;
    if (voice.localService) score += 2;

    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }

  return bestVoice;
}

export type TtsBoundaryInfo = {
  text: string;
  charIndex: number;
  charLength: number;
};

export type SpeakOptions = {
  lang?: string;
  rate?: TtsRate;
  forceUnmuted?: boolean;
  onStart?: (text: string) => void;
  onBoundary?: (info: TtsBoundaryInfo) => void;
  onEnd?: () => void;
};

export function useTts(defaultLang: string = "id-ID") {
  const supported = useSyncExternalStore(
    subscribeNoop,
    getClientTtsSupported,
    getServerTtsSupported,
  );
  const [speaking, setSpeaking] = useState(false);
  const [rate, setRateState] = useState<TtsRate>(1.0);
  const [muted, setMutedState] = useState<boolean>(false);

  const rateRef = useRef<TtsRate>(rate);
  const mutedRef = useRef<boolean>(muted);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // Listen for asynchronously loaded voices in Chromium / Edge
  useEffect(() => {
    if (!supported || typeof window === "undefined") return;
    const synth = window.speechSynthesis;
    const syncVoices = () => {
      try {
        voicesRef.current = synth.getVoices();
      } catch {
        voicesRef.current = [];
      }
    };
    syncVoices();
    if (typeof synth.addEventListener === "function") {
      synth.addEventListener("voiceschanged", syncVoices);
      return () => synth.removeEventListener("voiceschanged", syncVoices);
    }
    return undefined;
  }, [supported]);

  const setRate = useCallback((nextRate: TtsRate) => {
    rateRef.current = nextRate;
    setRateState(nextRate);
    saveTtsRatePreference(nextRate);
  }, []);

  const cancel = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const setMuted = useCallback(
    (nextMuted: boolean) => {
      mutedRef.current = nextMuted;
      setMutedState(nextMuted);
      saveTtsMutedPreference(nextMuted);
      if (nextMuted) {
        cancel();
      }
    },
    [cancel],
  );

  const hydratePreferences = useCallback(() => {
    const savedRate = loadTtsRatePreference();
    const savedMuted = loadTtsMutedPreference();
    rateRef.current = savedRate;
    mutedRef.current = savedMuted;
    setRateState(savedRate);
    setMutedState(savedMuted);
  }, []);

  const speak = useCallback(
    (text: string, options?: SpeakOptions) => {
      const cleaned = text.trim();
      const effectiveMuted = options?.forceUnmuted ? false : mutedRef.current;

      if (options?.forceUnmuted && mutedRef.current) {
        mutedRef.current = false;
        setMutedState(false);
        saveTtsMutedPreference(false);
      }

      if (!supported || !cleaned || effectiveMuted) {
        setSpeaking(false);
        queueMicrotask(() => options?.onEnd?.());
        return;
      }

      const synth = window.speechSynthesis;
      synth.cancel();

      const lang = options?.lang ?? defaultLang;
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = lang;
      utterance.rate = options?.rate ?? rateRef.current;

      const availableVoices =
        voicesRef.current.length > 0 ? voicesRef.current : synth.getVoices();
      const voice = pickBestIndonesianVoice(availableVoices, lang);
      if (voice) {
        utterance.voice = voice;
      }

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        setSpeaking(false);
        options?.onEnd?.();
      };

      utterance.onboundary = (event) => {
        if (finished) return;
        const charIndex = typeof event.charIndex === "number" ? event.charIndex : 0;
        const charLength =
          typeof event.charLength === "number" && event.charLength > 0
            ? event.charLength
            : 0;
        options?.onBoundary?.({ text: cleaned, charIndex, charLength });
      };

      utterance.onend = finish;
      utterance.onerror = finish;

      setSpeaking(true);
      options?.onStart?.(cleaned);
      synth.speak(utterance);
    },
    [defaultLang, supported],
  );

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    supported,
    speaking,
    rate,
    muted,
    setRate,
    setMuted,
    hydratePreferences,
    speak,
    cancel,
  };
}

/** Browser speechSynthesis TTS hook (`id-ID`; docs/07 §6, docs/10 8.2). */

"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

const subscribeNoop = () => () => {};
const getClientTtsSupported = () =>
  typeof window !== "undefined" &&
  "speechSynthesis" in window &&
  typeof SpeechSynthesisUtterance !== "undefined";
const getServerTtsSupported = () => false;

function pickIndonesianVoice(synth: SpeechSynthesis, lang: string): SpeechSynthesisVoice | null {
  const voices = synth.getVoices();
  if (!voices.length) return null;
  const exact = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
  if (exact) return exact;
  return voices.find((v) => v.lang.toLowerCase().startsWith("id")) ?? null;
}

export function useTts(defaultLang: string = "id-ID") {
  const supported = useSyncExternalStore(
    subscribeNoop,
    getClientTtsSupported,
    getServerTtsSupported,
  );
  const [speaking, setSpeaking] = useState(false);

  const cancel = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string, options?: { lang?: string; rate?: number; onEnd?: () => void }) => {
      const cleaned = text.trim();
      if (!supported || !cleaned) {
        setSpeaking(false);
        queueMicrotask(() => options?.onEnd?.());
        return;
      }

      const synth = window.speechSynthesis;
      synth.cancel();

      const lang = options?.lang ?? defaultLang;
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = lang;
      utterance.rate = options?.rate ?? 1.0;

      const voice = pickIndonesianVoice(synth, lang);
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

      utterance.onend = finish;
      utterance.onerror = finish;

      setSpeaking(true);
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
    speak,
    cancel,
  };
}

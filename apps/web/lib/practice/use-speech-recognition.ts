/** Web Speech API recognition hook (`id-ID`, interim, silence auto-end >= 1.5s; docs/07 §4, docs/10 8.2). */

"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

export const DEFAULT_SILENCE_END_MS = 1500;

export type SpeechErrorReason = "not_allowed" | "no_speech" | "unsupported" | "unknown";

export type SpeechFinalPayload = {
  transcript: string;
  timestampsMs: number[];
  durationMs: number;
};

type SpeechResultAlternative = { transcript: string };
type SpeechResultItem = {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechResultAlternative;
};
type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechResultItem;
  };
};
type SpeechRecognitionErrorEventLike = { error?: string };

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

type WindowWithSpeech = Window & {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
};

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as WindowWithSpeech;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const subscribeNoop = () => () => {};
const getClientSpeechSupported = () => getSpeechCtor() !== null;
const getServerSpeechSupported = () => false;

export type UseSpeechRecognitionOptions = {
  lang?: string;
  silenceEndMs?: number;
  onInterim?: (text: string) => void;
  onFinalResult?: (payload: SpeechFinalPayload) => void;
  onError?: (reason: SpeechErrorReason, message: string) => void;
};

export function useSpeechRecognition(options?: UseSpeechRecognitionOptions) {
  const lang = options?.lang ?? "id-ID";
  const silenceEndMs = options?.silenceEndMs ?? DEFAULT_SILENCE_END_MS;

  const supported = useSyncExternalStore(
    subscribeNoop,
    getClientSpeechSupported,
    getServerSpeechSupported,
  );

  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAtRef = useRef<number>(0);
  const timestampsRef = useRef<number[]>([]);
  const finalTextRef = useRef<string>("");
  const interimTextRef = useRef<string>("");
  const emittedRef = useRef<boolean>(false);

  const callbacksRef = useRef({
    onInterim: options?.onInterim,
    onFinalResult: options?.onFinalResult,
    onError: options?.onError,
  });
  useEffect(() => {
    callbacksRef.current = {
      onInterim: options?.onInterim,
      onFinalResult: options?.onFinalResult,
      onError: options?.onError,
    };
  }, [options?.onInterim, options?.onFinalResult, options?.onError]);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const emitFinalIfNeeded = useCallback(() => {
    if (emittedRef.current) return;
    emittedRef.current = true;
    clearSilenceTimer();
    const combined = `${finalTextRef.current} ${interimTextRef.current}`.trim();
    const endedAt = Date.now();
    const durationMs = startedAtRef.current > 0 ? Math.max(0, endedAt - startedAtRef.current) : 0;
    const timestampsMs = [...timestampsRef.current];
    if (combined) {
      callbacksRef.current.onFinalResult?.({
        transcript: combined,
        timestampsMs,
        durationMs,
      });
    }
  }, [clearSilenceTimer]);

  const stop = useCallback(() => {
    clearSilenceTimer();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // Ignore already-stopped state
      }
    }
    setListening(false);
    emitFinalIfNeeded();
  }, [clearSilenceTimer, emitFinalIfNeeded]);

  /** Cancel active recognition silently without emitting onFinalResult (B-10). */
  const abort = useCallback(() => {
    clearSilenceTimer();
    emittedRef.current = true;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.abort();
      } catch {
        // Ignore abort errors
      }
    }
    finalTextRef.current = "";
    interimTextRef.current = "";
    timestampsRef.current = [];
    startedAtRef.current = 0;
    setListening(false);
    setInterimTranscript("");
  }, [clearSilenceTimer]);

  const start = useCallback(() => {
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      callbacksRef.current.onError?.(
        "unsupported",
        "Browser ini belum mendukung pengenalan suara. Gunakan mode ketik di bawah.",
      );
      return false;
    }

    clearSilenceTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors
      }
    }

    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;

    finalTextRef.current = "";
    interimTextRef.current = "";
    timestampsRef.current = [];
    startedAtRef.current = Date.now();
    emittedRef.current = false;
    setTranscript("");
    setInterimTranscript("");

    rec.onresult = (event) => {
      let finals = finalTextRef.current;
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const piece = res[0]?.transcript ?? "";
        if (res.isFinal) {
          finals = `${finals} ${piece}`.trim();
        } else {
          interim = `${interim} ${piece}`.trim();
        }
      }
      finalTextRef.current = finals;
      interimTextRef.current = interim;
      timestampsRef.current.push(Date.now());

      const combined = `${finals} ${interim}`.trim();
      setTranscript(finals);
      setInterimTranscript(interim);
      callbacksRef.current.onInterim?.(combined);

      // Auto-finish turn after silence >= silenceEndMs (docs/07 §3: default 1.5s)
      if (combined.length > 0 && silenceEndMs > 0) {
        clearSilenceTimer();
        silenceTimerRef.current = setTimeout(() => {
          stop();
        }, silenceEndMs);
      }
    };

    rec.onerror = (event) => {
      const code = event.error ?? "unknown";
      clearSilenceTimer();
      setListening(false);
      recognitionRef.current = null;
      if (code === "not-allowed" || code === "service-not-allowed") {
        callbacksRef.current.onError?.(
          "not_allowed",
          "Izin mikrofon ditolak. Aktifkan mikrofon di browser atau jawab dengan mengetik.",
        );
      } else if (code === "no-speech") {
        callbacksRef.current.onError?.(
          "no_speech",
          "Tidak terdengar apa-apa. Coba dekatkan mikrofon atau jawab dengan mengetik.",
        );
      } else if (code !== "aborted") {
        callbacksRef.current.onError?.(
          "unknown",
          "Pengenalan suara terhenti sementara. Kamu bisa coba lagi atau mengetik jawaban.",
        );
      }
    };

    rec.onend = () => {
      recognitionRef.current = null;
      setListening(false);
      emitFinalIfNeeded();
    };

    try {
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
      return true;
    } catch {
      recognitionRef.current = null;
      setListening(false);
      callbacksRef.current.onError?.(
        "unknown",
        "Gagal menyalakan mikrofon. Gunakan mode ketik sebagai alternatif.",
      );
      return false;
    }
  }, [clearSilenceTimer, emitFinalIfNeeded, lang, silenceEndMs, stop]);

  const reset = useCallback(() => {
    clearSilenceTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    finalTextRef.current = "";
    interimTextRef.current = "";
    timestampsRef.current = [];
    startedAtRef.current = 0;
    emittedRef.current = true;
    setListening(false);
    setTranscript("");
    setInterimTranscript("");
  }, [clearSilenceTimer]);

  useEffect(() => {
    return () => {
      clearSilenceTimer();
      emittedRef.current = true;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
    };
  }, [clearSilenceTimer]);

  return {
    supported,
    listening,
    transcript,
    interimTranscript,
    start,
    stop,
    abort,
    reset,
  };
}

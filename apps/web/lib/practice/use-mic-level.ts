/** Live microphone volume meter via AudioContext + AnalyserNode (no recording; docs/07 §2, docs/10 8.2). */

"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type WindowWithWebkitAudio = Window & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as WindowWithWebkitAudio;
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

const subscribeNoop = () => () => {};
const getClientMicSupported = () =>
  typeof navigator !== "undefined" &&
  Boolean(navigator.mediaDevices?.getUserMedia) &&
  getAudioContextCtor() !== null;
const getServerMicSupported = () => false;

/** Compute normalized RMS amplitude (0..1) from time-domain byte samples. */
export function rmsLevelFromSamples(samples: Uint8Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const centered = (samples[i] - 128) / 128;
    sumSq += centered * centered;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  // Amplify gently for human speech range while clamping strictly to [0, 1]
  return Math.min(1, Math.round(rms * 2.8 * 1000) / 1000);
}

export function useMicLevel() {
  const supported = useSyncExternalStore(
    subscribeNoop,
    getClientMicSupported,
    getServerMicSupported,
  );

  const [active, setActive] = useState(false);
  const [level, setLevel] = useState(0);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (ctxRef.current) {
      void ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    setActive(false);
    setLevel(0);
  }, []);

  const start = useCallback(async (): Promise<boolean> => {
    const AudioCtx = getAudioContextCtor();
    if (!supported || !AudioCtx) {
      return false;
    }
    stop();
    setPermissionDenied(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      streamRef.current = stream;
      ctxRef.current = ctx;
      setActive(true);

      const buffer = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!streamRef.current) return;
        analyser.getByteTimeDomainData(buffer);
        setLevel(rmsLevelFromSamples(buffer));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
      return true;
    } catch {
      setPermissionDenied(true);
      stop();
      return false;
    }
  }, [stop, supported]);

  useEffect(() => stop, [stop]);

  return {
    supported,
    active,
    level,
    permissionDenied,
    start,
    stop,
  };
}

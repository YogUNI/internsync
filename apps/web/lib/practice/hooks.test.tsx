// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type BrowserSpeechRecognition,
  useSpeechRecognition,
} from "./use-speech-recognition";
import { useTts } from "./use-tts";

class MockSpeechRecognition implements BrowserSpeechRecognition {
  static latest: MockSpeechRecognition | null = null;
  lang = "";
  continuous = false;
  interimResults = false;
  onresult: BrowserSpeechRecognition["onresult"] = null;
  onerror: BrowserSpeechRecognition["onerror"] = null;
  onend: BrowserSpeechRecognition["onend"] = null;
  stopped = false;

  constructor() {
    MockSpeechRecognition.latest = this;
  }

  start(): void {
    this.stopped = false;
  }

  stop(): void {
    this.stopped = true;
    this.onend?.();
  }

  abort(): void {
    this.stopped = true;
  }
}

describe("useSpeechRecognition and useTts hooks (docs/10 8.2)", () => {
  afterEach(() => {
    vi.useRealTimers();
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
    MockSpeechRecognition.latest = null;
  });

  it("captures interim speech and auto-ends after 1.5s silence", () => {
    vi.useFakeTimers();
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition =
      MockSpeechRecognition;

    const onInterim = vi.fn();
    const onFinalResult = vi.fn();

    const { result } = renderHook(() =>
      useSpeechRecognition({
        lang: "id-ID",
        silenceEndMs: 1500,
        onInterim,
        onFinalResult,
      }),
    );

    expect(result.current.supported).toBe(true);

    act(() => {
      result.current.start();
    });
    expect(result.current.listening).toBe(true);
    expect(MockSpeechRecognition.latest?.lang).toBe("id-ID");
    expect(MockSpeechRecognition.latest?.continuous).toBe(true);
    expect(MockSpeechRecognition.latest?.interimResults).toBe(true);

    act(() => {
      MockSpeechRecognition.latest?.onresult?.({
        resultIndex: 0,
        results: {
          length: 1,
          0: { isFinal: true, length: 1, 0: { transcript: "Saya siap magang" } },
        },
      });
    });

    expect(onInterim).toHaveBeenCalledWith("Saya siap magang");

    // Advance 1.5s silence -> auto-stop & emit final transcript with timestamps
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(onFinalResult).toHaveBeenCalledTimes(1);
    expect(onFinalResult.mock.calls[0][0].transcript).toBe("Saya siap magang");
    expect(onFinalResult.mock.calls[0][0].timestampsMs).toHaveLength(1);
    expect(result.current.listening).toBe(false);
  });

  it("invokes onEnd safely when speechSynthesis is unsupported", async () => {
    const onEnd = vi.fn();
    const { result } = renderHook(() => useTts("id-ID"));
    expect(result.current.supported).toBe(false);

    act(() => {
      result.current.speak("Halo, silakan perkenalkan dirimu.", { onEnd });
    });
    await Promise.resolve();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

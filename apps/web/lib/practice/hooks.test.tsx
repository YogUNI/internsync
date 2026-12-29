// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type BrowserSpeechRecognition,
  useSpeechRecognition,
} from "./use-speech-recognition";
import {
  formatTtsRateLabel,
  pickBestIndonesianVoice,
  useTts,
} from "./use-tts";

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

class MockUtterance {
  text: string;
  lang = "";
  rate = 1;
  voice: SpeechSynthesisVoice | null = null;
  onboundary: ((event: { charIndex: number; charLength?: number }) => void) | null =
    null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

describe("useSpeechRecognition and useTts hooks (docs/10 8.2, MAT-14B)", () => {
  afterEach(() => {
    vi.useRealTimers();
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
    delete (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;
    delete (window as unknown as { SpeechSynthesisUtterance?: unknown })
      .SpeechSynthesisUtterance;
    window.localStorage.clear();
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

  it("prefers natural/neural Indonesian voices over generic fallback", () => {
    const voices = [
      { name: "English US", lang: "en-US", localService: true },
      { name: "Generic ID", lang: "id-ID", localService: false },
      {
        name: "Microsoft Gadis Online (Natural) - Indonesian",
        lang: "id-ID",
        localService: false,
      },
    ] as unknown as SpeechSynthesisVoice[];

    const picked = pickBestIndonesianVoice(voices, "id-ID");
    expect(picked?.name).toContain("Gadis");
    expect(formatTtsRateLabel(0.9)).toBe("0,9×");
    expect(formatTtsRateLabel(1.0)).toBe("1,0×");
    expect(formatTtsRateLabel(1.15)).toBe("1,15×");
  });

  it("forwards onBoundary, honors rate & mute, and supports forceUnmuted replay", async () => {
    let latestUtterance: MockUtterance | null = null;
    const speakSpy = vi.fn((u: MockUtterance) => {
      latestUtterance = u;
    });
    const cancelSpy = vi.fn();

    (window as unknown as { SpeechSynthesisUtterance: unknown })
      .SpeechSynthesisUtterance = MockUtterance;
    (window as unknown as { speechSynthesis: unknown }).speechSynthesis = {
      speak: speakSpy,
      cancel: cancelSpy,
      getVoices: () => [
        { name: "Google Bahasa Indonesia", lang: "id-ID", localService: false },
      ],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    const onBoundary = vi.fn();
    const onEnd = vi.fn();
    const { result } = renderHook(() => useTts("id-ID"));

    act(() => {
      result.current.setRate(1.15);
    });
    act(() => {
      result.current.speak("Ceritakan proyek kampusmu.", { onBoundary, onEnd });
    });

    expect(speakSpy).toHaveBeenCalledTimes(1);
    expect(latestUtterance!.rate).toBe(1.15);
    expect(latestUtterance!.voice?.name).toBe("Google Bahasa Indonesia");

    act(() => {
      latestUtterance!.onboundary?.({ charIndex: 10, charLength: 6 });
    });
    expect(onBoundary).toHaveBeenCalledWith({
      text: "Ceritakan proyek kampusmu.",
      charIndex: 10,
      charLength: 6,
    });

    act(() => {
      latestUtterance!.onend?.();
    });
    expect(onEnd).toHaveBeenCalledTimes(1);

    // Muting skips speechSynthesis.speak and resolves onEnd cleanly
    const onMutedEnd = vi.fn();
    act(() => {
      result.current.setMuted(true);
    });
    act(() => {
      result.current.speak("Pertanyaan berikutnya.", { onEnd: onMutedEnd });
    });
    await Promise.resolve();
    expect(speakSpy).toHaveBeenCalledTimes(1);
    expect(onMutedEnd).toHaveBeenCalledTimes(1);

    // Replay with forceUnmuted re-enables sound and speaks again
    act(() => {
      result.current.speak("Pertanyaan berikutnya.", { forceUnmuted: true });
    });
    expect(result.current.muted).toBe(false);
    expect(speakSpy).toHaveBeenCalledTimes(2);
  });
});

// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  INITIAL_PRACTICE_STATE,
  NO_SPEECH_NOTICE,
  practiceReducer,
  useSessionMachine,
} from "./session-machine";

const MOCK_SESSION = {
  session_id: "11111111-1111-1111-1111-111111111111",
  scenario: "wawancara" as const,
  style: "standar" as const,
  persona: { name: "Pewawancara HR", voice: "id-ID" },
  first_question: "Kenapa kamu tertarik melamar posisi ini?",
  store_transcript: false,
};

describe("practice session state machine (docs/07 §3)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("walks through idle -> asking -> waiting_for_user -> listening -> thinking -> finished", () => {
    let s = practiceReducer(INITIAL_PRACTICE_STATE, {
      type: "SESSION_STARTED",
      payload: MOCK_SESSION,
    });
    expect(s.phase).toBe("asking");
    expect(s.turns).toHaveLength(1);

    s = practiceReducer(s, { type: "SPEECH_ENDED" });
    expect(s.phase).toBe("waiting_for_user");

    s = practiceReducer(s, { type: "START_LISTENING" });
    expect(s.phase).toBe("listening");

    s = practiceReducer(s, { type: "INTERIM_TRANSCRIPT", text: "Saya tertarik karena" });
    expect(s.interimTranscript).toBe("Saya tertarik karena");

    s = practiceReducer(s, {
      type: "SUBMIT_ANSWER",
      transcript: "Saya tertarik karena proyek media.",
      metrics: { wpm: 130, pauses: 1, fillers: 0, duration_s: 15 },
    });
    expect(s.phase).toBe("thinking");
    expect(s.turns).toHaveLength(2);

    s = practiceReducer(s, { type: "TOKEN_RECEIVED", text: "Apa " });
    s = practiceReducer(s, { type: "TOKEN_RECEIVED", text: "hasilnya?" });
    expect(s.streamingText).toBe("Apa hasilnya?");

    s = practiceReducer(s, {
      type: "TURN_DONE",
      payload: { question: "Apa hasilnya?", turn: 1, finished: false },
    });
    expect(s.phase).toBe("asking");
    expect(s.currentQuestion).toBe("Apa hasilnya?");
    expect(s.turnCount).toBe(1);

    s = practiceReducer(s, { type: "SPEECH_ENDED" });
    s = practiceReducer(s, {
      type: "SUBMIT_ANSWER",
      transcript: "Jangkauan naik 30 persen.",
      metrics: { wpm: 125, pauses: 0, fillers: 0, duration_s: 12 },
    });
    s = practiceReducer(s, {
      type: "TURN_DONE",
      payload: { question: "Terima kasih, sesi selesai.", turn: 3, finished: true },
    });
    expect(s.phase).toBe("finished");
  });

  it("fires 6s thinking timeout and 8s no-speech reminder in useSessionMachine", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() =>
      useSessionMachine({ thinkingTimeoutMs: 6000, noSpeechTimeoutMs: 8000 }),
    );

    act(() => {
      result.current.startSession(MOCK_SESSION);
      result.current.markSpeechEnded();
      result.current.startListening();
    });
    expect(result.current.state.phase).toBe("listening");

    // 8s silence without speech -> reminder + return to waiting_for_user
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(result.current.state.phase).toBe("waiting_for_user");
    expect(result.current.state.notice).toBe(NO_SPEECH_NOTICE);

    // Submit answer -> thinking -> after 6s thinkingSlow becomes true
    act(() => {
      result.current.submitAnswer("Saya siap menjawab.", {
        wpm: 120,
        pauses: 0,
        fillers: 0,
        duration_s: 10,
      });
    });
    expect(result.current.state.phase).toBe("thinking");
    expect(result.current.state.thinkingSlow).toBe(false);

    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(result.current.state.thinkingSlow).toBe(true);
  });

  it("rolls back optimistic user turn on TURN_FAILED without leaving ghost turn (B-10)", () => {
    let s = practiceReducer(INITIAL_PRACTICE_STATE, {
      type: "SESSION_STARTED",
      payload: MOCK_SESSION,
    });
    s = practiceReducer(s, { type: "SPEECH_ENDED" });
    s = practiceReducer(s, {
      type: "SUBMIT_ANSWER",
      transcript: "Jawaban yang gagal terkirim.",
      metrics: { wpm: 120, pauses: 0, fillers: 0, duration_s: 5 },
    });
    expect(s.phase).toBe("thinking");
    expect(s.turns).toHaveLength(2);

    s = practiceReducer(s, {
      type: "TURN_FAILED",
      message: "Koneksi terputus sementara.",
    });
    expect(s.phase).toBe("waiting_for_user");
    expect(s.turns).toHaveLength(1);
    expect(s.error).toBe("Koneksi terputus sementara.");
  });
});

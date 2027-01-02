/** Practice session state machine & React hook (docs/07 §3, docs/10 8.2). */

"use client";

import { useCallback, useEffect, useReducer } from "react";
import type {
  CreatePracticeSessionOut,
  PracticeScenario,
  PracticeStyle,
  PracticeSummary,
  PracticeTurnDoneEvent,
} from "../api/practice";
import type { TurnMetricsPayload } from "./metrics";

export type PracticePhase =
  | "idle"
  | "asking"
  | "waiting_for_user"
  | "listening"
  | "thinking"
  | "finished";

export type SessionTurnItem = {
  role: "interviewer" | "user";
  text: string;
  metrics?: TurnMetricsPayload;
};

export type PracticeMachineState = {
  phase: PracticePhase;
  sessionId: string | null;
  scenario: PracticeScenario;
  style: PracticeStyle;
  personaName: string;
  personaVoice: string;
  storeTranscript: boolean;
  currentQuestion: string;
  streamingText: string;
  interimTranscript: string;
  turnCount: number;
  turns: SessionTurnItem[];
  summary: PracticeSummary | null;
  notice: string | null;
  error: string | null;
  thinkingSlow: boolean;
};

export const NO_SPEECH_NOTICE =
  "Tidak terdengar apa-apa. Coba dekatkan mikrofon atau jawab dengan mengetik.";

export const THINKING_TIMEOUT_MS = 6000;
export const NO_SPEECH_TIMEOUT_MS = 8000;

export const INITIAL_PRACTICE_STATE: PracticeMachineState = {
  phase: "idle",
  sessionId: null,
  scenario: "wawancara",
  style: "standar",
  personaName: "Pewawancara HR",
  personaVoice: "id-ID",
  storeTranscript: false,
  currentQuestion: "",
  streamingText: "",
  interimTranscript: "",
  turnCount: 0,
  turns: [],
  summary: null,
  notice: null,
  error: null,
  thinkingSlow: false,
};

export type PracticeAction =
  | { type: "SESSION_STARTED"; payload: CreatePracticeSessionOut }
  | { type: "SPEECH_ENDED" }
  | { type: "START_LISTENING" }
  | { type: "STOP_LISTENING" }
  | { type: "INTERIM_TRANSCRIPT"; text: string }
  | { type: "NO_SPEECH_DETECTED" }
  | { type: "SUBMIT_ANSWER"; transcript: string; metrics: TurnMetricsPayload }
  | { type: "TOKEN_RECEIVED"; text: string }
  | { type: "THINKING_TIMEOUT" }
  | { type: "TURN_DONE"; payload: PracticeTurnDoneEvent }
  | { type: "TURN_FAILED"; message: string }
  | { type: "SUMMARY_READY"; summary: PracticeSummary }
  | { type: "SET_ERROR"; message: string }
  | { type: "SET_NOTICE"; message: string | null }
  | { type: "RESET" };

export function practiceReducer(
  state: PracticeMachineState,
  action: PracticeAction,
): PracticeMachineState {
  switch (action.type) {
    case "SESSION_STARTED": {
      const { session_id, scenario, style, persona, first_question, store_transcript } =
        action.payload;
      return {
        ...INITIAL_PRACTICE_STATE,
        phase: "asking",
        sessionId: session_id,
        scenario,
        style,
        personaName: persona.name,
        personaVoice: persona.voice ?? "id-ID",
        storeTranscript: store_transcript,
        currentQuestion: first_question,
        turns: [{ role: "interviewer", text: first_question }],
      };
    }

    case "SPEECH_ENDED": {
      if (state.phase !== "asking") return state;
      return { ...state, phase: "waiting_for_user" };
    }

    case "START_LISTENING": {
      if (state.phase !== "waiting_for_user" && state.phase !== "asking") return state;
      return {
        ...state,
        phase: "listening",
        interimTranscript: "",
        notice: null,
        error: null,
      };
    }

    case "STOP_LISTENING": {
      if (state.phase !== "listening") return state;
      return { ...state, phase: "waiting_for_user" };
    }

    case "INTERIM_TRANSCRIPT": {
      if (state.phase !== "listening") return state;
      return { ...state, interimTranscript: action.text, notice: null };
    }

    case "NO_SPEECH_DETECTED": {
      if (state.phase !== "listening") return state;
      return {
        ...state,
        phase: "waiting_for_user",
        notice: NO_SPEECH_NOTICE,
      };
    }

    case "SUBMIT_ANSWER": {
      if (
        state.phase !== "waiting_for_user" &&
        state.phase !== "listening" &&
        state.phase !== "asking"
      ) {
        return state;
      }
      const text = action.transcript.trim();
      if (!text) return state;
      return {
        ...state,
        phase: "thinking",
        streamingText: "",
        interimTranscript: "",
        notice: null,
        error: null,
        thinkingSlow: false,
        turns: [...state.turns, { role: "user", text, metrics: action.metrics }],
      };
    }

    case "TOKEN_RECEIVED": {
      if (state.phase !== "thinking") return state;
      return {
        ...state,
        streamingText: state.streamingText + action.text,
      };
    }

    case "THINKING_TIMEOUT": {
      if (state.phase !== "thinking") return state;
      return { ...state, thinkingSlow: true };
    }

    case "TURN_DONE": {
      if (state.phase !== "thinking") return state;
      const { question, turn, finished } = action.payload;
      return {
        ...state,
        phase: finished ? "finished" : "asking",
        currentQuestion: question,
        streamingText: "",
        turnCount: turn,
        thinkingSlow: false,
        turns: [...state.turns, { role: "interviewer", text: question }],
      };
    }

    case "TURN_FAILED": {
      const rolledBackTurns =
        state.phase === "thinking" &&
        state.turns.length > 0 &&
        state.turns[state.turns.length - 1]?.role === "user"
          ? state.turns.slice(0, -1)
          : state.turns;
      return {
        ...state,
        phase: state.sessionId === null ? "idle" : "waiting_for_user",
        streamingText: "",
        thinkingSlow: false,
        turns: rolledBackTurns,
        error: action.message,
      };
    }

    case "SUMMARY_READY": {
      return {
        ...state,
        phase: "finished",
        summary: action.summary,
        thinkingSlow: false,
        error: null,
      };
    }

    case "SET_ERROR": {
      const fallbackPhase: PracticePhase =
        state.sessionId === null
          ? "idle"
          : state.phase === "finished"
            ? "finished"
            : "waiting_for_user";
      return {
        ...state,
        phase: fallbackPhase,
        thinkingSlow: false,
        error: action.message,
      };
    }

    case "SET_NOTICE": {
      return { ...state, notice: action.message };
    }

    case "RESET": {
      return INITIAL_PRACTICE_STATE;
    }

    default:
      return state;
  }
}

export function useSessionMachine(options?: {
  thinkingTimeoutMs?: number;
  noSpeechTimeoutMs?: number;
}) {
  const thinkingMs = options?.thinkingTimeoutMs ?? THINKING_TIMEOUT_MS;
  const noSpeechMs = options?.noSpeechTimeoutMs ?? NO_SPEECH_TIMEOUT_MS;

  const [state, dispatch] = useReducer(practiceReducer, INITIAL_PRACTICE_STATE);

  // 6s thinking timeout -> reveal fallback prompt text (docs/07 §3)
  useEffect(() => {
    if (state.phase !== "thinking" || state.thinkingSlow) return;
    const id = setTimeout(() => dispatch({ type: "THINKING_TIMEOUT" }), thinkingMs);
    return () => clearTimeout(id);
  }, [state.phase, state.thinkingSlow, thinkingMs]);

  // 8s silence without any interim transcript -> friendly mic reminder (docs/07 §3)
  useEffect(() => {
    if (state.phase !== "listening" || state.interimTranscript.trim().length > 0) return;
    const id = setTimeout(() => dispatch({ type: "NO_SPEECH_DETECTED" }), noSpeechMs);
    return () => clearTimeout(id);
  }, [state.phase, state.interimTranscript, noSpeechMs]);

  const startSession = useCallback((payload: CreatePracticeSessionOut) => {
    dispatch({ type: "SESSION_STARTED", payload });
  }, []);
  const markSpeechEnded = useCallback(() => dispatch({ type: "SPEECH_ENDED" }), []);
  const startListening = useCallback(() => dispatch({ type: "START_LISTENING" }), []);
  const stopListening = useCallback(() => dispatch({ type: "STOP_LISTENING" }), []);
  const setInterim = useCallback(
    (text: string) => dispatch({ type: "INTERIM_TRANSCRIPT", text }),
    [],
  );
  const submitAnswer = useCallback((transcript: string, metrics: TurnMetricsPayload) => {
    dispatch({ type: "SUBMIT_ANSWER", transcript, metrics });
  }, []);
  const appendToken = useCallback((text: string) => dispatch({ type: "TOKEN_RECEIVED", text }), []);
  const completeTurn = useCallback((payload: PracticeTurnDoneEvent) => {
    dispatch({ type: "TURN_DONE", payload });
  }, []);
  const failTurn = useCallback((message: string) => {
    dispatch({ type: "TURN_FAILED", message });
  }, []);
  const setSummary = useCallback((summary: PracticeSummary) => {
    dispatch({ type: "SUMMARY_READY", summary });
  }, []);
  const setError = useCallback((message: string) => dispatch({ type: "SET_ERROR", message }), []);
  const setNotice = useCallback(
    (message: string | null) => dispatch({ type: "SET_NOTICE", message }),
    [],
  );
  const reset = useCallback(() => dispatch({ type: "RESET" }), []);

  return {
    state,
    dispatch,
    startSession,
    markSpeechEnded,
    startListening,
    stopListening,
    setInterim,
    submitAnswer,
    appendToken,
    completeTurn,
    failTurn,
    setSummary,
    setError,
    setNotice,
    reset,
  };
}

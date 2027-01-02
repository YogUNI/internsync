"use client";

import {
  BookOpen,
  Box,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flag,
  History,
  Keyboard,
  ListChecks,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Presentation,
  Send,
  ShieldCheck,
  Smile,
  Volume2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { Mascot } from "@/components/brand/mascot";
import { DataFlowNote } from "@/components/domain/data-flow-note";
import { FeedbackPrompt } from "@/components/domain/feedback-prompt";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatIndonesianDate } from "@/lib/api/fields";
import {
  createPracticeSession,
  finishPracticeSession,
  streamPracticeTurn,
  type PracticeScenario,
  type PracticeStyle,
  type PracticeSummary,
} from "@/lib/api/practice";
import { problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { useConsents } from "@/lib/hooks/use-consents";
import { createLipSyncController } from "@/lib/practice/lipsync";
import { computeMetrics, type TurnMetricsPayload } from "@/lib/practice/metrics";
import {
  evaluatePauseReaction,
  evaluateTurnReaction,
  LONG_PAUSE_MS,
  type AdaptiveReaction,
} from "@/lib/practice/reactions";
import { useSessionMachine } from "@/lib/practice/session-machine";
import {
  formatTurnMetricsPill,
  getScenarioCheatSheet,
} from "@/lib/practice/summary-tools";
import { useMicLevel } from "@/lib/practice/use-mic-level";
import { useSpeechRecognition } from "@/lib/practice/use-speech-recognition";
import { type TtsRate, useTts } from "@/lib/practice/use-tts";
import {
  loadAvatarModePreference,
  saveAvatarModePreference,
  type AvatarRenderMode,
} from "@/lib/practice/webgl-guard";
import { cn } from "@/lib/utils";

import { AvatarStageSwitch } from "./avatar-stage-switch";
import { PracticeSummaryView } from "./practice-summary-view";

export type PostingOption = {
  id: string;
  title: string | null;
  company: string | null;
};

export type PracticeHistoryItem = {
  id: string;
  scenario: PracticeScenario;
  style: PracticeStyle;
  startedAt: string;
  endedAt?: string | null;
  postingId?: string | null;
  postingTitle?: string | null;
  postingCompany?: string | null;
  summary: PracticeSummary;
};

function formatHistoryDate(iso: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
  if (!match) return "";
  return formatIndonesianDate(match[1]);
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const SCENARIOS: {
  key: PracticeScenario;
  title: string;
  description: string;
  Icon: typeof Briefcase;
}[] = [
  {
    key: "wawancara",
    title: "Wawancara magang",
    description:
      "Pertanyaan HR dan user seputar pengalaman proyek, motivasi melamar, dan cara menghadapi kendala dengan kerangka STAR.",
    Icon: Briefcase,
  },
  {
    key: "presentasi",
    title: "Presentasi & studi kasus magang",
    description:
      "Latihan pitch portofolio atau presentasi studi kasus seleksi magang 3 sampai 5 menit dengan pemantauan tempo, jeda, dan kata pengisi.",
    Icon: Presentation,
  },
];

const STYLES: {
  key: PracticeStyle;
  label: string;
  detail: string;
}[] = [
  {
    key: "ramah",
    label: "Ramah",
    detail:
      "Penguji memberi jeda nyaman dan umpan balik hangat untuk membantu kamu membangun rasa percaya diri.",
  },
  {
    key: "standar",
    label: "Standar",
    detail:
      "Alur wawancara realistis seperti rekruter magang pada umumnya, lengkap dengan ringkasan struktur jawaban.",
  },
  {
    key: "tegas",
    label: "Tegas",
    detail:
      "Pertanyaan lanjutan tajam untuk menguji konsistensi argumen dan kesiapan menghadapi tekanan wawancara.",
  },
];

export function PracticeRoomClient({
  postings = [],
  history = [],
  initialPostingId = "",
}: {
  postings?: PostingOption[];
  history?: PracticeHistoryItem[];
  initialPostingId?: string;
}) {
  const { token, ready: tokenReady } = useAccessToken();
  const { consents, setConsent } = useConsents(true);

  const matchedInitialPosting =
    initialPostingId && postings.some((item) => item.id === initialPostingId)
      ? initialPostingId
      : "";

  const [selectedScenario, setSelectedScenario] = useState<PracticeScenario>("wawancara");
  const [selectedStyle, setSelectedStyle] = useState<PracticeStyle>("standar");
  const [selectedPostingId, setSelectedPostingId] = useState<string>(
    matchedInitialPosting,
  );
  const [starting, setStarting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastMetrics, setLastMetrics] = useState<TurnMetricsPayload | null>(null);
  const [togglingConsent, setTogglingConsent] = useState(false);
  const [viewingHistory, setViewingHistory] = useState<PracticeHistoryItem | null>(null);
  const [reactionsEnabled, setReactionsEnabled] = useState(true);
  const [activeReaction, setActiveReaction] = useState<AdaptiveReaction | null>(null);
  const [avatarMode, setAvatarMode] = useState<AvatarRenderMode>("3d");
  const [avatarAutoFallbackNotice, setAvatarAutoFallbackNotice] = useState<string | null>(null);
  const [testingMic, setTestingMic] = useState(false);
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
  const [confirmFinishZeroOpen, setConfirmFinishZeroOpen] = useState(false);

  const typedTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const {
    state,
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
  } = useSessionMachine();

  const tts = useTts("id-ID");
  const mic = useMicLevel();
  const [lipSync] = useState(() => createLipSyncController());
  const sessionIdRef = useRef<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  const micStopRef = useRef<() => void>(() => {});
  const speechAbortRef = useRef<() => void>(() => {});

  const speakWithLipSync = useCallback(
    (
      text: string,
      options?: {
        lang?: string;
        rate?: TtsRate;
        forceUnmuted?: boolean;
        onEnd?: () => void;
      },
    ) => {
      tts.speak(text, {
        lang: options?.lang ?? state.personaVoice,
        rate: options?.rate,
        forceUnmuted: options?.forceUnmuted,
        onStart: (spoken) => lipSync.onSpeechStart(spoken),
        onBoundary: ({ charIndex, charLength }) =>
          lipSync.onBoundary(charIndex, charLength),
        onEnd: () => {
          lipSync.onSpeechEnd();
          options?.onEnd?.();
        },
      });
    },
    [lipSync, state.personaVoice, tts],
  );

  useEffect(() => {
    sessionIdRef.current = state.sessionId;
  }, [state.sessionId]);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      typeof window.scrollTo === "function" &&
      window.scrollY > 0
    ) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [viewingHistory, state.phase]);

  const handleFinishSession = useCallback(
    async (explicitSessionId?: string) => {
      const sid = explicitSessionId ?? sessionIdRef.current;
      const accessToken = tokenRef.current;
      if (!sid || !accessToken) return;
      tts.cancel();
      lipSync.onSpeechEnd();
      speechAbortRef.current();
      mic.stop();
      setFinishing(true);
      try {
        const res = await finishPracticeSession(sid, accessToken);
        setSummary(res.summary);
      } catch (err) {
        setError(problemMessage(err));
      } finally {
        setFinishing(false);
      }
    },
    [lipSync, mic, setError, setSummary, tts],
  );

  const sendTurn = useCallback(
    async (transcript: string, metrics: TurnMetricsPayload): Promise<boolean> => {
      const sid = sessionIdRef.current;
      const accessToken = tokenRef.current;
      const cleaned = transcript.trim();
      if (!sid || !accessToken || !cleaned) return false;

      tts.cancel();
      lipSync.onSpeechEnd();
      mic.stop();
      setLastMetrics(metrics);
      const nextReaction = evaluateTurnReaction({
        scenario: state.scenario,
        transcript: cleaned,
        metrics,
        enabled: reactionsEnabled,
      });
      setActiveReaction(nextReaction);
      submitAnswer(cleaned, metrics);

      try {
        const done = await streamPracticeTurn(
          sid,
          { transcript: cleaned, metrics },
          accessToken,
          {
            onToken: (chunk) => appendToken(chunk),
          },
        );
        completeTurn(done);
        if (done.finished) {
          await handleFinishSession(sid);
        } else {
          speakWithLipSync(done.question, {
            lang: state.personaVoice,
            onEnd: () => markSpeechEnded(),
          });
        }
        return true;
      } catch (err) {
        failTurn(problemMessage(err));
        return false;
      }
    },
    [
      appendToken,
      completeTurn,
      failTurn,
      handleFinishSession,
      lipSync,
      markSpeechEnded,
      mic,
      reactionsEnabled,
      speakWithLipSync,
      state.personaVoice,
      state.scenario,
      submitAnswer,
      tts,
    ],
  );

  const speech = useSpeechRecognition({
    lang: "id-ID",
    onInterim: (text) => setInterim(text),
    onFinalResult: ({ transcript, timestampsMs, durationMs }) => {
      mic.stop();
      const metrics = computeMetrics(transcript, timestampsMs, { durationMs });
      void sendTurn(transcript, metrics);
    },
    onError: (reason, message) => {
      mic.stop();
      stopListening();
      if (reason === "no_speech") {
        setNotice(message);
      } else {
        setError(message);
      }
    },
  });

  useEffect(() => {
    micStopRef.current = mic.stop;
    speechAbortRef.current = speech.abort;
  }, [mic.stop, speech.abort]);

  // Ensure microphone and speech recognition are aborted silently when leaving listening phase (B-10)
  useEffect(() => {
    if (state.phase !== "listening") {
      if (!(state.phase === "idle" && testingMic)) {
        micStopRef.current();
      }
      speechAbortRef.current();
    }
  }, [state.phase, testingMic]);

  // Surface microphone permission denial clearly to the user
  useEffect(() => {
    if (mic.permissionDenied) {
      setNotice(
        "Izin mikrofon ditolak browser. Kamu tetap bisa menjawab dengan mode ketik di bawah.",
      );
    }
  }, [mic.permissionDenied, setNotice]);

  // Live session timer during S7
  useEffect(() => {
    if (state.phase === "idle" || state.phase === "finished" || paused) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [paused, state.phase]);

  // Non-interrupting patient nod when the student pauses >= 5s while listening/waiting (docs/07 §8)
  useEffect(() => {
    if (!reactionsEnabled || paused) return;
    if (state.phase !== "listening" && state.phase !== "waiting_for_user") return;

    const timer = window.setTimeout(() => {
      const pauseReaction = evaluatePauseReaction({
        silenceMs: LONG_PAUSE_MS,
        phase: state.phase,
        enabled: true,
      });
      if (pauseReaction) {
        setActiveReaction((current) => current ?? pauseReaction);
      }
    }, LONG_PAUSE_MS);

    return () => window.clearTimeout(timer);
  }, [paused, reactionsEnabled, state.interimTranscript, state.phase, typedAnswer]);

  const handleToggleVoice = useCallback(async () => {
    if (paused) return;
    if (state.phase === "listening") {
      speech.stop();
      mic.stop();
      return;
    }
    if (state.phase !== "waiting_for_user" && state.phase !== "asking") return;
    tts.cancel();
    lipSync.onSpeechEnd();
    startListening();
    const ok = speech.start();
    if (!ok) {
      stopListening();
      return;
    }
    await mic.start();
  }, [lipSync, mic, paused, speech, startListening, state.phase, stopListening, tts]);

  // Keyboard shortcut: Space starts/stops speaking when focus is not on an input (docs/07 §10)
  useEffect(() => {
    if (state.phase !== "waiting_for_user" && state.phase !== "listening") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? "";
      if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT" || tag === "BUTTON") {
        return;
      }
      if (!speech.supported) return;
      event.preventDefault();
      void handleToggleVoice();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleToggleVoice, speech.supported, state.phase]);

  const handleStartSession = async () => {
    if (!token) {
      setError("Sesi masukmu belum siap. Muat ulang halaman atau masuk kembali.");
      return;
    }
    if (testingMic) {
      mic.stop();
      setTestingMic(false);
    }
    setStarting(true);
    setError("");
    setPaused(false);
    setElapsedSeconds(0);
    setLastMetrics(null);
    setActiveReaction(null);
    setAvatarAutoFallbackNotice(null);
    setCheatSheetOpen(false);
    setConfirmFinishZeroOpen(false);
    setViewingHistory(null);
    const savedMode = loadAvatarModePreference();
    setAvatarMode(savedMode);
    tts.hydratePreferences();
    lipSync.reset();
    try {
      const created = await createPracticeSession(
        {
          scenario: selectedScenario,
          style: selectedStyle,
          posting_id:
            selectedScenario === "wawancara" && selectedPostingId
              ? selectedPostingId
              : null,
          store_transcript: consents.store_practice_transcript,
        },
        token,
      );
      startSession(created);
      speakWithLipSync(created.first_question, {
        lang: created.persona.voice ?? "id-ID",
        onEnd: () => markSpeechEnded(),
      });
    } catch (err) {
      setError(problemMessage(err));
    } finally {
      setStarting(false);
    }
  };

  const syncTextareaHeight = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(220, Math.max(84, el.scrollHeight))}px`;
  };

  const submitTypedAnswer = async () => {
    const cleaned = typedAnswer.trim();
    if (!cleaned || paused || state.phase === "thinking" || finishing) return;
    const metrics = computeMetrics(cleaned, [], { durationMs: 0 });
    const ok = await sendTurn(cleaned, metrics);
    if (ok) {
      setTypedAnswer("");
      if (typedTextareaRef.current) {
        typedTextareaRef.current.style.height = "84px";
      }
    }
  };

  const handleSubmitTyped = async (event: React.FormEvent) => {
    event.preventDefault();
    await submitTypedAnswer();
  };

  const handleToggleMicTest = async () => {
    if (testingMic) {
      mic.stop();
      setTestingMic(false);
      return;
    }
    const ok = await mic.start();
    setTestingMic(ok);
  };

  const handleRequestFinishSession = () => {
    if (state.turnCount === 0) {
      setConfirmFinishZeroOpen(true);
      return;
    }
    void handleFinishSession();
  };

  const handleRestart = () => {
    tts.cancel();
    lipSync.reset();
    speech.reset();
    mic.stop();
    setTestingMic(false);
    setTypedAnswer("");
    if (typedTextareaRef.current) {
      typedTextareaRef.current.style.height = "84px";
    }
    setSheetOpen(false);
    setCheatSheetOpen(false);
    setConfirmFinishZeroOpen(false);
    setPaused(false);
    setElapsedSeconds(0);
    setLastMetrics(null);
    setActiveReaction(null);
    setViewingHistory(null);
    reset();
  };

  const handleChangeTtsRate = useCallback(
    (nextRate: TtsRate) => {
      tts.setRate(nextRate);
      if (tts.speaking && state.currentQuestion.trim()) {
        speakWithLipSync(state.currentQuestion, {
          lang: state.personaVoice,
          rate: nextRate,
          onEnd: state.phase === "asking" ? () => markSpeechEnded() : undefined,
        });
      }
    },
    [
      markSpeechEnded,
      speakWithLipSync,
      state.currentQuestion,
      state.personaVoice,
      state.phase,
      tts,
    ],
  );

  const handleToggleTtsMute = useCallback(() => {
    const nextMuted = !tts.muted;
    tts.setMuted(nextMuted);
    if (nextMuted) {
      lipSync.onSpeechEnd();
      if (state.phase === "asking") {
        markSpeechEnded();
      }
    }
  }, [lipSync, markSpeechEnded, state.phase, tts]);

  const handleReplayQuestion = useCallback(() => {
    if (paused || !state.currentQuestion.trim()) return;
    speakWithLipSync(state.currentQuestion, {
      lang: state.personaVoice,
      forceUnmuted: true,
      onEnd: state.phase === "asking" ? () => markSpeechEnded() : undefined,
    });
  }, [
    markSpeechEnded,
    paused,
    speakWithLipSync,
    state.currentQuestion,
    state.personaVoice,
    state.phase,
  ]);

  const handleToggleAvatarMode = () => {
    setAvatarMode((prev) => {
      const next: AvatarRenderMode = prev === "3d" ? "2d" : "3d";
      saveAvatarModePreference(next);
      setAvatarAutoFallbackNotice(null);
      return next;
    });
  };

  const handleAvatarAutoFallback = useCallback((reason: string) => {
    setAvatarMode("2d");
    setAvatarAutoFallbackNotice(reason);
  }, []);

  const handleToggleReactions = () => {
    setReactionsEnabled((prev) => {
      const next = !prev;
      if (!next) {
        setActiveReaction(null);
      }
      return next;
    });
  };

  const handleTogglePause = () => {
    setPaused((prev) => {
      const next = !prev;
      if (next) {
        tts.cancel();
        lipSync.onSpeechEnd();
        speech.abort();
        mic.stop();
        if (state.phase === "listening") {
          stopListening();
        }
      }
      return next;
    });
  };

  const handleToggleTranscriptConsent = async () => {
    if (typeof setConsent !== "function" || togglingConsent) return;
    setTogglingConsent(true);
    try {
      await setConsent("store_practice_transcript", !consents.store_practice_transcript);
    } catch {
      setError("Belum bisa memperbarui izin transkrip. Coba lagi.");
    } finally {
      setTogglingConsent(false);
    }
  };

  const activeScenarioMeta =
    SCENARIOS.find((s) => s.key === state.scenario) ?? SCENARIOS[0];
  const activeStyleMeta =
    STYLES.find((s) => s.key === selectedStyle) ?? STYLES[1];
  const activeSessionStyleMeta =
    STYLES.find((s) => s.key === state.style) ?? STYLES[1];

  // Viewing a saved past session summary from S6 history
  if (viewingHistory) {
    const histScenario =
      SCENARIOS.find((s) => s.key === viewingHistory.scenario) ?? SCENARIOS[0];
    const histStyle =
      STYLES.find((s) => s.key === viewingHistory.style) ?? STYLES[1];
    const histIndex = history.findIndex((item) => item.id === viewingHistory.id);
    const previousSameScenario =
      histIndex >= 0
        ? history
            .slice(histIndex + 1)
            .find((item) => item.scenario === viewingHistory.scenario)
        : undefined;
    const subtitleParts = [`Gaya ${histStyle.label}`];
    if (viewingHistory.postingTitle) {
      subtitleParts.push(
        viewingHistory.postingCompany
          ? `${viewingHistory.postingTitle} (${viewingHistory.postingCompany})`
          : viewingHistory.postingTitle,
      );
    }
    const formattedDate = formatHistoryDate(viewingHistory.startedAt);
    if (formattedDate) subtitleParts.push(formattedDate);

    return (
      <PracticeSummaryView
        summary={viewingHistory.summary}
        scenarioLabel={histScenario.title}
        sessionSubtitle={subtitleParts.join(" · ")}
        previousSummary={previousSameScenario?.summary ?? null}
        isHistory
        onBack={() => setViewingHistory(null)}
        onRestart={() => {
          setSelectedScenario(viewingHistory.scenario);
          setSelectedStyle(viewingHistory.style);
          if (
            viewingHistory.postingId &&
            postings.some((p) => p.id === viewingHistory.postingId)
          ) {
            setSelectedPostingId(viewingHistory.postingId);
          }
          setViewingHistory(null);
        }}
      />
    );
  }

  // S8: End-of-session summary view (or recovery CTA if /finish failed)
  if (state.phase === "finished" && state.summary) {
    const previousForScenario = history.find(
      (item) => item.scenario === state.scenario,
    );
    return (
      <div className="flex flex-col gap-5">
        <PracticeSummaryView
          summary={state.summary}
          scenarioLabel={activeScenarioMeta.title}
          previousSummary={previousForScenario?.summary ?? null}
          onRestart={handleRestart}
        />
        {state.sessionId ? (
          <FeedbackPrompt
            targetType="practice"
            targetId={state.sessionId}
            token={token}
            heading="Apakah rangkuman Ruang Latihan ini membantu?"
          />
        ) : null}
      </div>
    );
  }

  if (state.phase === "finished" && !state.summary) {
    return (
      <section
        data-testid="practice-finish-recovery"
        className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-2xl border border-line bg-white p-8 text-center shadow-card"
      >
        <Mascot
          pose="curious"
          alt="Maskot INTERNSYNC membantu memuat ulang rangkuman sesi"
          size={112}
          className="w-24"
        />
        <div className="flex flex-col gap-1.5">
          <h1 className="font-head text-xl font-bold text-navy">
            Rangkuman belum sempat dimuat
          </h1>
          <p className="font-body text-sm leading-relaxed text-ink-muted">
            {state.error ||
              "Sesi latihanmu sudah selesai, tetapi koneksi sempat terputus saat menyiapkan rangkuman."}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            disabled={finishing}
            onClick={() => void handleFinishSession()}
            className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-60"
          >
            {finishing ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Coba muat ulang rangkuman
          </button>
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex min-h-11 items-center rounded-pill border border-line bg-white px-5 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
          >
            Mulai sesi baru
          </button>
        </div>
      </section>
    );
  }

  // S7: Active practice stage
  if (state.phase !== "idle") {
    const activeCheatSheet = getScenarioCheatSheet(state.scenario);
    const canAnswer =
      !paused &&
      (state.phase === "waiting_for_user" ||
        state.phase === "listening" ||
        state.phase === "asking");

    return (
      <section className="flex flex-col gap-6 pb-12" aria-label="Sesi Ruang Latihan aktif">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white px-4 py-3 shadow-card">
          <div className="flex flex-wrap items-center gap-4 font-mono text-xs text-navy">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Clock className="size-3.5 text-action" aria-hidden="true" />
              <span data-testid="practice-timer">{formatTimer(elapsedSeconds)}</span>
            </span>
            <span className="text-ink-muted">
              Giliran dijawab: <strong className="text-navy">{state.turnCount}</strong>
            </span>
            {lastMetrics ? (
              <span className="text-ink-muted">
                Terakhir:{" "}
                <strong className="text-navy">
                  {lastMetrics.wpm > 0 ? `${Math.round(lastMetrics.wpm)} kpm` : "mode ketik"}
                </strong>
                {" · "}
                {lastMetrics.fillers} pengisi · {lastMetrics.pauses} jeda
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={avatarMode === "3d"}
              aria-label="Karakter 3D VRM"
              data-testid="practice-avatar-mode-toggle"
              onClick={handleToggleAvatarMode}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                avatarMode === "3d"
                  ? "border-navy bg-navy text-white"
                  : "border-line bg-white text-ink-muted hover:bg-cloud hover:text-navy",
              )}
            >
              <Box className="size-3.5" aria-hidden="true" />
              Karakter: {avatarMode === "3d" ? "3D VRM" : "2D"}
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={reactionsEnabled}
              aria-label="Reaksi karakter"
              onClick={handleToggleReactions}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                reactionsEnabled
                  ? "border-navy bg-navy text-white"
                  : "border-line bg-white text-ink-muted hover:bg-cloud hover:text-navy",
              )}
            >
              <Smile className="size-3.5" aria-hidden="true" />
              Reaksi: {reactionsEnabled ? "Aktif" : "Mati"}
            </button>
            <button
              type="button"
              onClick={handleTogglePause}
              aria-pressed={paused}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-line bg-white px-3.5 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud"
            >
              {paused ? (
                <>
                  <Play className="size-3.5" aria-hidden="true" />
                  Lanjutkan
                </>
              ) : (
                <>
                  <Pause className="size-3.5" aria-hidden="true" />
                  Jeda
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="flex min-w-0 flex-col gap-5">
            <AvatarStageSwitch
              key={`avatar-stage-${avatarMode}`}
              mode={avatarMode}
              phase={state.phase}
              scenario={state.scenario}
              style={state.style}
              personaName={state.personaName}
              scenarioLabel={activeScenarioMeta.title}
              styleLabel={activeSessionStyleMeta.label}
              currentQuestion={state.currentQuestion}
              streamingText={state.streamingText}
              interimTranscript={state.interimTranscript}
              turnCount={state.turnCount}
              micLevel={mic.level}
              thinkingSlow={state.thinkingSlow}
              reaction={reactionsEnabled ? activeReaction : null}
              lipSync={lipSync}
              ttsSupported={tts.supported}
              ttsSpeaking={tts.speaking}
              ttsRate={tts.rate}
              ttsMuted={tts.muted}
              onChangeTtsRate={handleChangeTtsRate}
              onToggleTtsMute={handleToggleTtsMute}
              onReplayQuestion={handleReplayQuestion}
              onSkipSpeech={() => {
                tts.cancel();
                lipSync.onSpeechEnd();
                markSpeechEnded();
              }}
              onAutoFallback={handleAvatarAutoFallback}
            />

            {avatarAutoFallbackNotice ? (
              <div
                role="status"
                data-testid="avatar-fallback-notice"
                className="rounded-md border border-line-strong bg-cloud/75 px-4 py-2.5 font-body text-xs text-navy"
              >
                {avatarAutoFallbackNotice}
              </div>
            ) : null}

            {state.notice ? (
              <div
                role="status"
                className="rounded-md border border-warn/40 bg-warn-bg px-4 py-3 font-body text-sm text-navy"
              >
                {state.notice}
              </div>
            ) : null}

            {state.error ? (
              <div
                role="alert"
                className="rounded-md border border-danger/40 bg-danger-bg px-4 py-3 font-body text-sm text-danger"
              >
                {state.error}
              </div>
            ) : null}

            <div className="flex flex-col gap-4 rounded-lg border border-line bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-head text-base text-navy">Jawab pertanyaan</h2>
                  <p className="font-body text-xs text-ink-muted">
                    {speech.supported
                      ? "Gunakan suara (pintasan Spasi) atau ketik jawaban di bawah."
                      : "Browser ini belum mendukung pengenalan suara; gunakan mode ketik di bawah."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-expanded={cheatSheetOpen}
                    data-testid="practice-cheatsheet-toggle"
                    onClick={() => setCheatSheetOpen((prev) => !prev)}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                      cheatSheetOpen
                        ? "border-action bg-cloud text-action"
                        : "border-line bg-white text-navy hover:bg-cloud",
                    )}
                  >
                    <BookOpen className="size-3.5 text-action" aria-hidden="true" />
                    Panduan {activeCheatSheet.shortTitle}
                    <ChevronDown
                      className={cn(
                        "size-3.5 transition-transform duration-200",
                        cheatSheetOpen && "rotate-180",
                      )}
                      aria-hidden="true"
                    />
                  </button>

                  {speech.supported ? (
                    <button
                      type="button"
                      disabled={!canAnswer || finishing}
                      onClick={() => void handleToggleVoice()}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-2 rounded-sm px-4 font-body text-sm font-semibold transition-colors disabled:opacity-50",
                        state.phase === "listening"
                          ? "bg-danger text-white"
                          : "bg-navy text-white hover:bg-navy-2",
                      )}
                    >
                      {state.phase === "listening" ? (
                        <>
                          <MicOff className="size-4" aria-hidden="true" />
                          Selesai menjawab
                        </>
                      ) : (
                        <>
                          <Mic className="size-4" aria-hidden="true" />
                          Mulai bicara
                        </>
                      )}
                    </button>
                  ) : null}
                </div>
              </div>

              {cheatSheetOpen ? (
                <div
                  data-testid="practice-cheatsheet-panel"
                  className="flex flex-col gap-3 rounded-xl border border-blue/25 bg-cloud/55 p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-head text-sm font-semibold text-navy">
                      {activeCheatSheet.heading}
                    </p>
                    <span className="font-mono text-xs text-action">
                      Boleh diintip saat bingung
                    </span>
                  </div>
                  <ol className="grid gap-2.5 sm:grid-cols-2">
                    {activeCheatSheet.steps.map((step) => (
                      <li
                        key={step.code}
                        className="flex items-start gap-2.5 rounded-lg border border-line bg-white/90 p-3"
                      >
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-navy font-mono text-xs font-semibold text-sky">
                          {step.code}
                        </span>
                        <div className="min-w-0">
                          <p className="font-head text-xs font-semibold text-navy">
                            {step.title}
                          </p>
                          <p className="mt-0.5 font-body text-xs leading-relaxed text-ink-muted">
                            {step.prompt}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <p className="font-body text-xs text-navy">
                    Tips: {activeCheatSheet.tip}
                  </p>
                </div>
              ) : null}

              <form onSubmit={handleSubmitTyped} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <label
                    htmlFor="practice-typed-answer"
                    className="inline-flex items-center gap-1.5 font-body text-xs font-semibold text-navy"
                  >
                    <Keyboard className="size-3.5 text-action" aria-hidden="true" />
                    Mode ketik (alternatif)
                  </label>
                  <span className="font-mono text-xs text-ink-muted">
                    Ctrl+Enter untuk kirim
                  </span>
                </div>
                <textarea
                  ref={typedTextareaRef}
                  id="practice-typed-answer"
                  rows={3}
                  spellCheck={false}
                  value={typedAnswer}
                  disabled={paused || state.phase === "thinking" || finishing}
                  onChange={(e) => {
                    setTypedAnswer(e.target.value);
                    syncTextareaHeight(e.currentTarget);
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                      e.preventDefault();
                      void submitTypedAnswer();
                    }
                  }}
                  placeholder="Tulis jawabanmu dengan struktur jelas (mis. situasi, peran, aksi, dan hasil)..."
                  className="min-h-[84px] max-h-[220px] w-full resize-none overflow-y-auto rounded-md border border-line bg-cloud/35 px-3.5 py-2.5 font-body text-sm text-navy placeholder:text-ink-muted focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSheetOpen(true)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-sm border border-line bg-white px-3.5 font-body text-sm font-semibold text-navy hover:bg-cloud lg:hidden"
                    >
                      <ListChecks className="size-4" aria-hidden="true" />
                      Transkrip ({state.turns.length})
                    </button>
                    <button
                      type="button"
                      disabled={finishing}
                      onClick={handleRequestFinishSession}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-sm border border-line bg-white px-3.5 font-body text-sm font-semibold text-navy hover:bg-cloud disabled:opacity-50"
                    >
                      {finishing ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Flag className="size-4" aria-hidden="true" />
                      )}
                      Akhiri & lihat rangkuman
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      !typedAnswer.trim() || state.phase === "thinking" || finishing
                    }
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-50"
                  >
                    {state.phase === "thinking" ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="size-4" aria-hidden="true" />
                    )}
                    Kirim jawaban
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Desktop transcript sidebar */}
          <aside className="hidden flex-col gap-3 rounded-lg border border-line bg-white p-5 shadow-card lg:flex">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-head text-base text-navy">Transkrip sesi</h2>
              <span className="font-mono text-xs text-ink-muted">
                {state.storeTranscript ? "Disimpan" : "Sementara"}
              </span>
            </div>
            <ol className="flex max-h-[460px] flex-col gap-3 overflow-y-auto pr-1">
              {state.turns.map((item, idx) => {
                const pill =
                  item.role === "user" ? formatTurnMetricsPill(item.metrics) : null;
                return (
                  <li
                    key={`${item.role}-${idx}`}
                    className={cn(
                      "rounded-md border p-3",
                      item.role === "interviewer"
                        ? "border-line bg-cloud/45"
                        : "border-blue/30 bg-white",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <p className="font-mono text-xs font-semibold text-action">
                        {item.role === "interviewer" ? state.personaName : "Kamu"}
                      </p>
                      {pill ? (
                        <span
                          data-testid="turn-metrics-pill"
                          className="rounded-pill bg-cloud px-2 py-0.5 font-mono text-xs text-ink-muted"
                        >
                          {pill}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 font-body text-sm leading-relaxed text-navy">
                      {item.text}
                    </p>
                  </li>
                );
              })}
            </ol>
          </aside>
        </div>

        {/* Accessible mobile bottom sheet transcript (docs/10 8.3) */}
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="bottom"
            showCloseButton={false}
            aria-label="Transkrip sesi latihan"
            className="flex max-h-[75vh] flex-col gap-3 lg:hidden"
          >
            <SheetHeader className="flex-row items-center justify-between gap-2 border-b border-line pb-3">
              <div className="flex flex-col gap-0.5">
                <SheetTitle>Transkrip sesi latihan</SheetTitle>
                <SheetDescription>
                  {state.storeTranscript
                    ? "Transkrip disimpan di akunmu."
                    : "Transkrip sementara, tidak disimpan setelah selesai."}
                </SheetDescription>
              </div>
              <SheetClose asChild>
                <button
                  type="button"
                  aria-label="Tutup transkrip"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-sm border border-line text-navy hover:bg-cloud"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </SheetClose>
            </SheetHeader>
            <ol className="flex flex-col gap-3 overflow-y-auto">
              {state.turns.map((item, idx) => {
                const pill =
                  item.role === "user" ? formatTurnMetricsPill(item.metrics) : null;
                return (
                  <li
                    key={`mobile-${item.role}-${idx}`}
                    className={cn(
                      "rounded-md border p-3",
                      item.role === "interviewer"
                        ? "border-line bg-cloud/45"
                        : "border-blue/30 bg-white",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <p className="font-mono text-xs font-semibold text-action">
                        {item.role === "interviewer" ? state.personaName : "Kamu"}
                      </p>
                      {pill ? (
                        <span className="rounded-pill bg-cloud px-2 py-0.5 font-mono text-xs text-ink-muted">
                          {pill}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 font-body text-sm leading-relaxed text-navy">
                      {item.text}
                    </p>
                  </li>
                );
              })}
            </ol>
          </SheetContent>
        </Sheet>

        {/* Safe confirmation dialog when ending with 0 answered turns (MAT-14C) */}
        <Dialog
          open={confirmFinishZeroOpen}
          onOpenChange={setConfirmFinishZeroOpen}
        >
          <DialogContent
            showCloseButton={false}
            data-testid="confirm-finish-zero-dialog"
          >
            <DialogHeader>
              <DialogTitle>Akhiri sesi tanpa jawaban?</DialogTitle>
              <DialogDescription>
                Kamu belum menjawab satu pertanyaan pun. Kalau diakhiri sekarang,
                rangkuman belum bisa mengukur struktur dan tempo jawabanmu.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <button
                type="button"
                onClick={() => {
                  setConfirmFinishZeroOpen(false);
                  void handleFinishSession();
                }}
                className="inline-flex min-h-11 items-center justify-center rounded-pill border border-line bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
              >
                Tetap akhiri
              </button>
              <button
                type="button"
                onClick={() => setConfirmFinishZeroOpen(false)}
                className="inline-flex min-h-11 items-center justify-center rounded-pill bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
              >
                Lanjut menjawab
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </section>
    );
  }

  // S6: Setup / scenario picker
  return (
    <section className="flex flex-col gap-6 pb-12">
      <header className="relative overflow-hidden rounded-[32px] bg-navy p-6 text-white shadow-card sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-sky/12 blur-3xl"
        />
        <div className="relative grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="inline-flex w-fit items-center gap-1.5 rounded-pill border border-white/15 bg-navy-2/80 px-3 py-1 font-mono text-xs tracking-wide text-sky">
              <Mic className="size-3.5 shrink-0" aria-hidden="true" />
              Panggung latihan interaktif
            </p>
            <h1 className="font-head text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
              Ruang Latihan
            </h1>
            <p className="max-w-xl font-body text-sm leading-relaxed text-cloud/90">
              Latih jawaban wawancara magang atau presentasi studi kasus bersama penguji
              virtual. Dapatkan ringkasan tempo, jeda, kata pengisi, dan struktur
              jawaban tanpa menilai kepribadianmu.
            </p>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-navy-2/90 p-4 sm:min-w-72">
            <Mascot
              pose="laptop"
              alt="Maskot Ruang Latihan INTERNSYNC"
              size={84}
              priority
              className="w-16 shrink-0 sm:w-20"
            />
            <div className="flex flex-col gap-1">
              <span className="inline-flex w-fit items-center gap-1 rounded-pill bg-sky px-2.5 py-0.5 font-mono text-xs font-semibold text-navy">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Privasi suara terjaga
              </span>
              <p className="font-body text-xs leading-relaxed text-cloud">
                Audio tidak pernah disimpan; batas 10 sesi per hari.
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-head text-lg text-navy">Pilih situasi latihan</h2>
          <p className="font-mono text-xs text-ink-muted">3 pertanyaan inti</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {SCENARIOS.map(({ key, title, description, Icon }) => {
            const active = selectedScenario === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedScenario(key)}
                className={cn(
                  "flex min-h-36 flex-col items-start gap-3 rounded-[24px] border p-5 text-left transition-colors",
                  active
                    ? "border-blue bg-white shadow-card ring-1 ring-blue/25"
                    : "border-line bg-white hover:border-line-strong",
                )}
              >
                <span
                  className={cn(
                    "flex size-10 items-center justify-center rounded-xl",
                    active ? "bg-navy text-sky" : "bg-cloud text-action",
                  )}
                >
                  <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-1">
                  <span className="font-head text-base text-navy">{title}</span>
                  <span className="font-body text-sm leading-relaxed text-ink-muted">
                    {description}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-5 rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="flex flex-col gap-2">
            <h2 className="font-head text-base text-navy">Gaya penguji</h2>
            <div
              role="group"
              aria-label="Gaya penguji"
              className="flex flex-wrap gap-2"
            >
              {STYLES.map((style) => {
                const active = selectedStyle === style.key;
                return (
                  <button
                    key={style.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedStyle(style.key)}
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-pill border px-4 font-body text-sm font-semibold transition-colors",
                      active
                        ? "border-navy bg-navy text-white"
                        : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-navy",
                    )}
                  >
                    {style.label}
                  </button>
                );
              })}
            </div>
            <p
              data-testid="style-description"
              className="rounded-md border border-line bg-cloud/55 px-4 py-3 font-body text-sm leading-relaxed text-navy"
            >
              {activeStyleMeta.detail}
            </p>
          </div>

          {selectedScenario === "wawancara" && postings.length > 0 ? (
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              <label
                htmlFor="practice-posting-select"
                className="font-head text-sm text-navy"
              >
                Sesuaikan dengan lowongan tersimpan (opsional)
              </label>
              <select
                id="practice-posting-select"
                value={selectedPostingId}
                onChange={(e) => setSelectedPostingId(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-line bg-white px-3 font-body text-sm text-navy focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
              >
                <option value="">Bank pertanyaan wawancara umum</option>
                {postings.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title || "Lowongan tanpa judul"}
                    {p.company ? ` (${p.company})` : ""}
                  </option>
                ))}
              </select>
              {selectedPostingId ? (() => {
                const activePosting = postings.find(
                  (p) => p.id === selectedPostingId,
                );
                if (!activePosting) return null;
                return (
                  <p
                    data-testid="practice-posting-banner"
                    className="rounded-xl border border-action/25 bg-cloud/70 px-3.5 py-2.5 font-body text-xs leading-relaxed text-navy"
                  >
                    Disesuaikan untuk{" "}
                    <span className="font-semibold">
                      {activePosting.title || "lowongan terpilih"}
                      {activePosting.company ? ` (${activePosting.company})` : ""}
                    </span>
                    . Pertanyaan wawancara mengikuti bidang dan keterampilan pada
                    lowongan ini.
                  </p>
                );
              })() : null}
            </div>
          ) : null}

          {/* Pre-Flight Audio & Microphone Check (MAT-14C, zero recording stored) */}
          <div
            data-testid="preflight-audio-card"
            className="flex flex-col gap-3 rounded-xl border border-line bg-cloud/45 px-4 py-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <Volume2 className="size-4 shrink-0 text-action" aria-hidden="true" />
                  <span className="font-head text-xs font-semibold text-navy">
                    Cek mikrofon & audio browser
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      "rounded-pill px-2.5 py-0.5 font-mono text-xs font-semibold",
                      speech.supported
                        ? "bg-ok-bg text-ok"
                        : "bg-white text-ink-muted",
                    )}
                  >
                    Suara ke teks: {speech.supported ? "Siap (id-ID)" : "Pakai mode ketik"}
                  </span>
                  <span
                    className={cn(
                      "rounded-pill px-2.5 py-0.5 font-mono text-xs font-semibold",
                      tts.supported
                        ? "bg-ok-bg text-ok"
                        : "bg-white text-ink-muted",
                    )}
                  >
                    Suara penguji: {tts.supported ? "Siap (id-ID)" : "Teks saja"}
                  </span>
                </div>
              </div>

              {mic.supported ? (
                <button
                  type="button"
                  data-testid="preflight-mic-test-btn"
                  aria-pressed={testingMic}
                  onClick={() => void handleToggleMicTest()}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                    testingMic
                      ? "border-navy bg-navy text-white"
                      : "border-line bg-white text-navy hover:bg-cloud",
                  )}
                >
                  {testingMic ? (
                    <>
                      <MicOff className="size-3.5 text-sky" aria-hidden="true" />
                      Hentikan tes
                    </>
                  ) : (
                    <>
                      <Mic className="size-3.5 text-action" aria-hidden="true" />
                      Tes mikrofon
                    </>
                  )}
                </button>
              ) : null}
            </div>

            {testingMic ? (
              <div className="flex flex-col gap-2 rounded-lg border border-blue/25 bg-white px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-body text-xs font-medium text-navy">
                    Mikrofon aktif. Coba ucapkan satu kalimat singkat.
                  </span>
                  <div
                    role="meter"
                    aria-label="Level tes mikrofon"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(mic.level * 100)}
                    className="flex h-5 items-end gap-1"
                  >
                    {[0.12, 0.24, 0.36, 0.5, 0.64, 0.78, 0.9, 1.0].map((bar) => (
                      <span
                        key={bar}
                        className={cn(
                          "w-1.5 rounded-pill transition-all duration-100",
                          mic.level >= bar * 0.65
                            ? "h-4 bg-action"
                            : "h-1.5 bg-line",
                        )}
                      />
                    ))}
                  </div>
                </div>
                <p className="font-body text-xs text-ink-muted">
                  Hanya mengukur volume di browser; tidak ada rekaman suara yang disimpan.
                </p>
              </div>
            ) : null}

            {mic.permissionDenied ? (
              <p className="font-body text-xs text-warn">
                Izin mikrofon ditolak browser. Kamu tetap bisa berlatih penuh memakai mode ketik.
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-cloud/45 px-4 py-3">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0 text-action"
                aria-hidden="true"
              />
              <p className="font-body text-xs leading-relaxed text-ink-muted">
                Penyimpanan transkrip saat ini{" "}
                <span className="font-semibold text-navy">
                  {consents.store_practice_transcript ? "aktif" : "mati (bawaan)"}
                </span>
                . Kamu bisa mengubahnya langsung di sini atau di{" "}
                <Link href="/akun" className="font-semibold text-action underline">
                  halaman Akun
                </Link>
                .
              </p>
            </div>
            {typeof setConsent === "function" ? (
              <button
                type="button"
                role="switch"
                aria-checked={consents.store_practice_transcript}
                aria-label="Simpan transkrip latihan"
                disabled={togglingConsent}
                onClick={() => void handleToggleTranscriptConsent()}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors disabled:opacity-50",
                  consents.store_practice_transcript
                    ? "border-navy bg-navy text-white"
                    : "border-line bg-white text-navy hover:bg-cloud",
                )}
              >
                {consents.store_practice_transcript ? "Matikan" : "Aktifkan"}
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-cloud/45 px-4 py-3">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <Box
                className="mt-0.5 size-4 shrink-0 text-action"
                aria-hidden="true"
              />
              <p className="font-body text-xs leading-relaxed text-ink-muted">
                <span className="font-semibold text-navy">Tampilan penguji 3D VRM</span>{" "}
                ({avatarMode === "3d" ? "aktif" : "mode 2D hemat daya"}): karakter 3D
                studio PBR di browser, otomatis beralih ke 2D bila WebGL tidak didukung
                atau performa perangkat turun di bawah 20 fps.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={avatarMode === "3d"}
              aria-label="Tampilan penguji 3D VRM"
              data-testid="setup-avatar-mode-toggle"
              onClick={handleToggleAvatarMode}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                avatarMode === "3d"
                  ? "border-navy bg-navy text-white"
                  : "border-line bg-white text-navy hover:bg-cloud",
              )}
            >
              {avatarMode === "3d" ? "Pakai 2D" : "Aktifkan 3D"}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-cloud/45 px-4 py-3">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <Smile
                className="mt-0.5 size-4 shrink-0 text-action"
                aria-hidden="true"
              />
              <p className="font-body text-xs leading-relaxed text-ink-muted">
                <span className="font-semibold text-navy">Reaksi karakter</span>{" "}
                ({reactionsEnabled ? "aktif" : "mati"}): isyarat ekspresi dan
                catatan singkat soal tempo, jeda, istilah teknis, atau hasil.
                Hanya isyarat penyampaian, bukan penghakiman.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reactionsEnabled}
              aria-label="Reaksi karakter"
              onClick={handleToggleReactions}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                reactionsEnabled
                  ? "border-navy bg-navy text-white"
                  : "border-line bg-white text-navy hover:bg-cloud",
              )}
            >
              {reactionsEnabled ? "Matikan" : "Aktifkan"}
            </button>
          </div>

          {state.error ? (
            <div
              role="alert"
              className="rounded-md border border-danger/40 bg-danger-bg px-4 py-3 font-body text-sm text-danger"
            >
              {state.error}
            </div>
          ) : null}

          <button
            type="button"
            disabled={starting || !tokenReady}
            onClick={() => void handleStartSession()}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-55"
          >
            {starting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Menyiapkan penguji...
              </>
            ) : (
              <>
                <Mic className="size-4" aria-hidden="true" />
                Mulai latihan sekarang
              </>
            )}
          </button>
        </div>

        <DataFlowNote />
      </div>

      {history.length > 0 ? (
        <div
          data-testid="practice-history"
          className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="size-4 text-action" aria-hidden="true" />
              <h2 className="font-head text-base font-bold text-navy">
                Riwayat sesi terakhir
              </h2>
            </div>
            <span className="font-mono text-xs text-ink-muted">
              {history.length} sesi tersimpan
            </span>
          </div>
          <ul className="divide-y divide-line">
            {history.map((item) => {
              const meta =
                SCENARIOS.find((s) => s.key === item.scenario) ?? SCENARIOS[0];
              const styleMeta =
                STYLES.find((s) => s.key === item.style) ?? STYLES[1];
              const score =
                typeof item.summary.structure?.score === "number"
                  ? item.summary.structure.score
                  : 0;
              const of =
                typeof item.summary.structure?.of === "number"
                  ? item.summary.structure.of
                  : 4;
              const avgWpm =
                typeof item.summary.tempo?.avg_wpm === "number"
                  ? item.summary.tempo.avg_wpm
                  : 0;
              const dateLabel = formatHistoryDate(item.startedAt);
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-0"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-head text-sm font-semibold text-navy">
                        {meta.title} · Gaya {styleMeta.label}
                      </span>
                      {dateLabel ? (
                        <span className="rounded-pill bg-cloud px-2.5 py-0.5 font-mono text-xs text-ink-muted">
                          {dateLabel}
                        </span>
                      ) : null}
                    </div>
                    {item.postingTitle ? (
                      <span className="truncate font-body text-xs font-medium text-action">
                        {item.postingTitle}
                        {item.postingCompany ? ` · ${item.postingCompany}` : ""}
                      </span>
                    ) : null}
                    <span className="font-mono text-xs text-ink-muted">
                      Struktur {score}/{of} · {item.summary.turns_answered} giliran
                      {avgWpm > 0 ? ` · ${avgWpm} kpm` : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingHistory(item)}
                    className="inline-flex min-h-11 shrink-0 items-center rounded-pill border border-line bg-white px-4 font-body text-xs font-semibold text-navy transition-colors hover:border-action hover:text-action"
                  >
                    Lihat rangkuman
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

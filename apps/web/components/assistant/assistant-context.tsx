"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
import {
  streamAssistantChat,
  type AssistantHistoryTurn,
  type AssistantRagSource,
  type AssistantSuggestedActionPayload,
  type AssistantThinkingEvent,
} from "@/lib/api/assistant";
import { submitFeedback } from "@/lib/api/client";
import type { OpportunityItem } from "@/lib/api/opportunities";
import {
  AssistantParseResultSchema,
  type AssistantIntent,
  type AssistantParseResult,
  type SlangReplacement,
} from "@/lib/assistant/action-protocol";
import {
  confirmSensitiveAction,
  executeAssistantIntent,
  executeUndoAction,
  type ExecutedStep,
  type PendingConfirmation,
  type UndoPayload,
} from "@/lib/assistant/action-executor";
import {
  clearAssistantHistory,
  deleteAssistantSession,
  loadAssistantHistory,
  upsertAssistantSession,
  type SavedChatSession,
} from "@/lib/assistant/history-store";
import {
  answerFromKnowledgeBase,
  PROMPT_INJECTION_REPLY,
} from "@/lib/assistant/knowledge";
import {
  isHardOos,
  isMultiIntentConsultMessage,
  parseUtteranceLocally,
  resolvePendingSlotReply,
  type PendingSlotPrompt,
} from "@/lib/assistant/local-engine";
import {
  dispatchPortfolioDesignPatch,
  type PortfolioStylePreset,
} from "@/lib/portfolio/design-bridge";
import { createClient } from "@/lib/supabase/client";

const LOCAL_ACTION_CONFIDENCE_THRESHOLD = 0.72;

const CASUAL_GREETING_RE =
  /^(?:(?:halo+|hai+|hey+|hi+|p+|ping+|tes+|test+|testing+|bingung+|galau+|bantu+|bantuan+|tolong+|pagi+|siang+|sore+|malam+|selamat\s+(?:pagi|siang|sore|malam)|assalamualaikum|salam|bro+|kak+|min+|bang+|apa\s+kabar|gimana\s+kabar(?:nya)?|makasih+|terima\s+kasih|thanks+|thx+|oke+|ok+|sip+|mantap+|siap+|hehe+|wkwk+|haha+|ya+|nih+|dong+|[^\w\s])\s*)+$/i;

function shouldUseInstantReveal(): boolean {
  if (typeof window === "undefined") return true;
  if (process.env.NODE_ENV === "test") return true;
  try {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
  } catch {
    return false;
  }
}

function shouldEscalateToServer(
  rawText: string,
  parsed: AssistantParseResult,
  hasActiveConsultation: boolean,
): boolean {
  if (parsed.promptInjectionBlocked) return false;

  if (CASUAL_GREETING_RE.test(rawText.trim())) return true;

  const hardOos = isHardOos(rawText) || isHardOos(parsed.normalizedText);
  if (hardOos && parsed.intent === "out_of_scope") return false;

  // Profile & experience review reads real Supabase profile rows strictly locally (Golden Rule #3: 0 PII to AI)
  const isProfileReview =
    parsed.intent === "explain_feature" && parsed.slots.topic === "profile_review";
  if (isProfileReview) return false;

  // P0-6: Multi-intent consultation + web action escalates to SSE so consultation is never dropped
  if (isMultiIntentConsultMessage(rawText, parsed.normalizedText)) {
    return true;
  }

  // P0-3: General feature/concept questions (`explain_feature`) flow to SSE LLM + RAG when online
  // (static `answerFromKnowledgeBase` is preserved as automatic offline fallback).
  if (parsed.intent === "explain_feature" && !parsed.needsClarification) {
    return true;
  }

  // Confident direct web action (11+ local actions) -> instant < 2 ms local execution (0 LLM)
  const isLocalActionIntent =
    parsed.intent !== "career_consult" &&
    parsed.intent !== "out_of_scope" &&
    parsed.intent !== "explain_feature";
  if (
    isLocalActionIntent &&
    !parsed.needsClarification &&
    parsed.confidence >= LOCAL_ACTION_CONFIDENCE_THRESHOLD
  ) {
    return false;
  }

  // Explicit consultation intent -> always stream from server RAG + LLM
  if (parsed.intent === "career_consult" && !parsed.needsClarification) {
    return true;
  }

  // Multi-turn follow-up continuity inside an active consultation thread
  if (hasActiveConsultation && !hardOos) {
    return true;
  }

  // Natural free-form student typing (>= 3 words, not hard OOS, not confident local action)
  const wordCount = rawText.trim().split(/\s+/).filter(Boolean).length;
  if (!hardOos && wordCount >= 3) {
    return true;
  }

  return false;
}

export type AssistantViewMode = "popout" | "fullscreen";

export type AssistantMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
  intent?: AssistantIntent;
  confidence?: number;
  slangReplacements?: SlangReplacement[];
  steps?: ExecutedStep[];
  chips?: string[];
  targetLink?: { label: string; href: string };
  undo?: UndoPayload;
  undone?: boolean;
  confirmation?: PendingConfirmation;
  confirmationResolved?: "confirmed" | "cancelled";
  opportunities?: OpportunityItem[];
  portfolioPresets?: PortfolioStylePreset[];
  recommendedPresetId?: string;
  appliedPresetId?: string;
  clarificationOptions?: AssistantIntent[];
  rawPrompt?: string;
  isBusy?: boolean;
  // Asisten v2 (MAT-24): SSE thinking timer, streaming, RAG sources, 1-click suggested actions, feedback
  isConsultation?: boolean;
  isStreaming?: boolean;
  thinkingStartedAt?: number;
  thinkingDurationMs?: number;
  thinkingStages?: AssistantThinkingEvent[];
  sources?: AssistantRagSource[];
  suggestedActions?: AssistantSuggestedActionPayload[];
  suggestedFollowups?: string[];
  executedActionIndexes?: number[];
  usedLlm?: boolean;
  fallbackMode?: string | null;
  feedbackChoice?: "up" | "down" | null;
  feedbackNote?: string | null;
};

type AssistantContextValue = {
  isOpen: boolean;
  mode: AssistantViewMode;
  busy: boolean;
  streaming: boolean;
  messages: AssistantMessage[];
  activeSessionId: string;
  savedSessions: SavedChatSession[];
  open: (nextMode?: AssistantViewMode) => void;
  close: () => void;
  toggleOpen: () => void;
  toggleMode: () => void;
  resetChat: () => void;
  selectSession: (sessionId: string) => void;
  removeSession: (sessionId: string) => void;
  clearHistory: () => void;
  stopStreaming: () => void;
  sendMessage: (rawText: string, currentPathname?: string) => Promise<void>;
  pickClarification: (
    messageId: string,
    intent: AssistantIntent,
    currentPathname?: string,
  ) => Promise<void>;
  runSuggestedAction: (
    messageId: string,
    actionIndex: number,
    currentPathname?: string,
  ) => Promise<void>;
  sendFeedback: (messageId: string, helpful: boolean) => Promise<void>;
  triggerUndo: (messageId: string) => Promise<void>;
  applyPortfolioPreset: (
    messageId: string,
    presetId: string,
    currentPathname?: string,
  ) => void;
  resolveConfirmation: (messageId: string, confirm: boolean) => Promise<void>;
  navigateTo: (href: string) => void;
};

const AssistantContext = createContext<AssistantContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const hex = (n: number) =>
    Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;
}

function collectConsultationHistory(messages: AssistantMessage[]): AssistantHistoryTurn[] {
  const turns: AssistantHistoryTurn[] = [];
  for (let i = 0; i < messages.length; i += 1) {
    const msg = messages[i];
    if (msg.isBusy || !msg.text.trim()) continue;

    if (msg.role === "assistant") {
      // Strictly forward only consultation replies; skip local action, profile_review, & slot-fill replies
      if (!msg.isConsultation) continue;
      turns.push({
        role: "assistant",
        content: msg.text.slice(0, 800),
      });
      continue;
    }

    // For user turns: if paired with a non-consultation local action reply (e.g. "ubah IPK jadi 3.85"),
    // exclude it so zero profile mutation text is ever sent to an external LLM (Golden Rule #3).
    let pairedAssistant: AssistantMessage | undefined;
    for (let j = i + 1; j < messages.length; j += 1) {
      if (messages[j].role === "user") break;
      if (!messages[j].isBusy && messages[j].text.trim()) {
        pairedAssistant = messages[j];
        break;
      }
    }
    if (pairedAssistant && !pairedAssistant.isConsultation) {
      continue;
    }

    turns.push({
      role: "user",
      content: msg.text.slice(0, 800),
    });
  }
  return turns.slice(-6);
}

function buildOfflineSuggestedFollowups(rawText: string): string[] {
  const lower = rawText.toLowerCase();
  if (/(wawancara|interview|star|grogi|presentasi|hrd)/.test(lower)) {
    return [
      "Contoh jawaban perkenalkan diri dalam 60 detik",
      "Cara pakai metode STAR biar nggak ngeblank pas jawab",
    ];
  }
  if (/(cv|ats|portofolio|resume|github|linkedin)/.test(lower)) {
    return [
      "Contoh nulis poin proyek pakai rumus XYZ di CV",
      "Cara bikin portofolio kuat meski belum ada klien",
    ];
  }
  if (/(kelayakan|syarat|bedah|peta|papan|privasi|akun)/.test(lower)) {
    return [
      "Apa beda status Memenuhi, Perlu dicek, dan Belum memenuhi?",
      "Apakah profil dan CV-ku pernah dikirim ke AI?",
    ];
  }
  return [
    "Bantu aku mulai persiapan magang dari nol",
    "Tips bikin CV ATS buat mahasiswa tanpa pengalaman",
  ];
}

function buildOfflineConsultationReply(parsed: AssistantParseResult): string {
  const actionsHint =
    parsed.suggestedActions.length > 0
      ? "\n\nKalau mau langsung eksekusi di aplikasi, kamu bisa klik kartu aksi di bawah ya."
      : "";
  if (parsed.intent === "explain_feature") {
    const kb = answerFromKnowledgeBase(parsed.slots.topic);
    return `${kb.reply}${actionsHint}`;
  }
  return (
    "Lagi belum tersambung ke server konsultasi nih, jadi aku bantu secara lokal dulu ya!\n\n" +
    "- Cek dan rapikan profil atau unggah CV PDF secara lokal di `/akun`.\n" +
    "- Tempel lowongan incaran di `/beranda` biar 17 syaratnya kebedah rapi plus cek kelayakan deterministik.\n" +
    "- Latihan wawancara metode STAR tanpa simpan rekaman suara di `/latihan`." +
    actionsHint
  );
}

export function AssistantProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null);
  const getSupabase = useCallback(() => {
    if (!supabaseRef.current) {
      supabaseRef.current = createClient();
    }
    return supabaseRef.current;
  }, []);

  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<AssistantViewMode>("popout");
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string>("chat-initial");
  const [savedSessions, setSavedSessions] = useState<SavedChatSession[]>([]);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const messagesRef = useRef<AssistantMessage[]>([]);
  const activeSessionIdRef = useRef<string>("chat-initial");
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  const persistMessages = useCallback((nextMessages: AssistantMessage[], sessionId?: string) => {
    let sid = sessionId ?? activeSessionIdRef.current;
    if (sid === "chat-initial") {
      sid = makeId("chat");
      activeSessionIdRef.current = sid;
      setActiveSessionId(sid);
    }
    if (nextMessages.length === 0) return;
    setSavedSessions(upsertAssistantSession(sid, nextMessages));
  }, []);

  const lastUndoRef = useRef<UndoPayload | null>(null);
  const pendingSlotPromptRef = useRef<PendingSlotPrompt | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const revealStateRef = useRef<{
    timer: number | null;
    resolveDrain: (() => void) | null;
  }>({ timer: null, resolveDrain: null });

  const stopRevealTimer = useCallback((resolvePending = true) => {
    const state = revealStateRef.current;
    if (state.timer !== null) {
      window.clearInterval(state.timer);
      state.timer = null;
    }
    if (resolvePending && state.resolveDrain) {
      const doneFn = state.resolveDrain;
      state.resolveDrain = null;
      doneFn();
    }
  }, []);

  useEffect(() => {
    return () => {
      stopRevealTimer(true);
    };
  }, [stopRevealTimer]);

  const getActivePath = useCallback((explicitPath?: string): string => {
    if (explicitPath) return explicitPath;
    if (typeof window !== "undefined") return window.location.pathname || "/";
    return "/";
  }, []);

  const navigateTo = useCallback(
    (href: string) => {
      if (!href) return;
      const baseHref = href.split("#")[0];
      const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
      if (baseHref && baseHref !== currentPath) {
        triggerRouteTransition();
      }
      router.push(href);
    },
    [router],
  );

  const refresh = useCallback(() => {
    router.refresh();
  }, [router]);

  const open = useCallback((nextMode?: AssistantViewMode) => {
    if (nextMode) setMode(nextMode);
    setSavedSessions(loadAssistantHistory());
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const toggleOpen = useCallback(() => {
    setIsOpen((prev) => {
      if (!prev) {
        setSavedSessions(loadAssistantHistory());
      }
      return !prev;
    });
  }, []);

  const toggleMode = useCallback(() => {
    setMode((prev) => (prev === "popout" ? "fullscreen" : "popout"));
  }, []);

  const stopStreaming = useCallback(() => {
    stopRevealTimer(true);
    abortRef.current?.abort();
    abortRef.current = null;
  }, [stopRevealTimer]);

  const resetChat = useCallback(() => {
    stopRevealTimer(true);
    abortRef.current?.abort();
    abortRef.current = null;
    if (messagesRef.current.length > 0) {
      setSavedSessions(upsertAssistantSession(activeSessionId, messagesRef.current));
    }
    setActiveSessionId(makeId("chat"));
    setMessages([]);
    setBusy(false);
    setStreaming(false);
    lastUndoRef.current = null;
    pendingSlotPromptRef.current = null;
  }, [activeSessionId, stopRevealTimer]);

  const selectSession = useCallback(
    (sessionId: string) => {
      stopRevealTimer(true);
      abortRef.current?.abort();
      abortRef.current = null;
      const all = loadAssistantHistory();
      const found = all.find((s) => s.id === sessionId);
      if (!found) return;
      setActiveSessionId(found.id);
      setMessages(found.messages);
      setSavedSessions(all);
      setBusy(false);
      setStreaming(false);
      lastUndoRef.current = null;
      pendingSlotPromptRef.current = null;
    },
    [stopRevealTimer],
  );

  const removeSession = useCallback(
    (sessionId: string) => {
      const next = deleteAssistantSession(sessionId);
      setSavedSessions(next);
      if (sessionId === activeSessionId) {
        setActiveSessionId(makeId("chat"));
        setMessages([]);
      }
    },
    [activeSessionId],
  );

  const clearHistory = useCallback(() => {
    setSavedSessions(clearAssistantHistory());
  }, []);

  const runConsultationStream = useCallback(
    async (
      assistantId: string,
      rawText: string,
      parsed: AssistantParseResult,
      activePath: string,
      priorMessages: AssistantMessage[],
    ) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setStreaming(true);

      let token: string | null = null;
      try {
        const { data } = await getSupabase().auth.getSession();
        token = data.session?.access_token ?? null;
      } catch {
        token = null;
      }

      const history = collectConsultationHistory(priorMessages);
      const startedAt = Date.now();
      const instantReveal = shouldUseInstantReveal();
      let streamedText = "";
      let renderedLen = 0;
      let streamEnded = false;
      let recordedDurationMs: number | undefined;

      const startRevealLoop = () => {
        if (instantReveal || revealStateRef.current.timer !== null) return;
        revealStateRef.current.timer = window.setInterval(() => {
          if (controller.signal.aborted) {
            stopRevealTimer(true);
            return;
          }
          const backlog = streamedText.length - renderedLen;
          if (backlog <= 0) {
            if (streamEnded) {
              stopRevealTimer(true);
            }
            return;
          }
          let step = 3;
          if (streamEnded && backlog > 90) {
            step = Math.min(backlog, Math.max(6, Math.ceil(backlog / 12)));
          } else if (backlog > 80) {
            step = 7;
          } else if (backlog > 32) {
            step = 4;
          }
          renderedLen = Math.min(streamedText.length, renderedLen + step);
          const visibleText = streamedText.slice(0, renderedLen);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: visibleText,
                    thinkingDurationMs: recordedDurationMs,
                  }
                : m,
            ),
          );
          if (renderedLen >= streamedText.length && streamEnded) {
            stopRevealTimer(true);
          }
        }, 18);
      };

      try {
        const done = await streamAssistantChat(
          {
            message: rawText,
            history,
            active_route: activePath,
          },
          token,
          {
            signal: controller.signal,
            onThinking: (stage) => {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        thinkingStages: [...(m.thinkingStages ?? []), stage],
                      }
                    : m,
                ),
              );
            },
            onSources: (items) => {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, sources: items } : m,
                ),
              );
            },
            onToken: (chunk) => {
              if (recordedDurationMs === undefined) {
                recordedDurationMs = Math.max(100, Date.now() - startedAt);
              }
              streamedText += chunk;
              if (instantReveal) {
                renderedLen = streamedText.length;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? {
                          ...m,
                          text: streamedText,
                          thinkingDurationMs: recordedDurationMs,
                        }
                      : m,
                  ),
                );
              } else {
                startRevealLoop();
              }
            },
            onSuggestedActions: (actions) => {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, suggestedActions: actions } : m,
                ),
              );
            },
          },
        );

        streamEnded = true;
        if (
          !instantReveal &&
          !controller.signal.aborted &&
          renderedLen < streamedText.length
        ) {
          await new Promise<void>((resolve) => {
            revealStateRef.current.resolveDrain = resolve;
            startRevealLoop();
          });
        }
        stopRevealTimer(false);

        const finalDurationMs =
          recordedDurationMs ?? Math.max(100, Date.now() - startedAt);
        setMessages((prev) => {
          const next = prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: streamedText || m.text,
                  isBusy: false,
                  isStreaming: false,
                  thinkingDurationMs: finalDurationMs,
                  intent: done.intent,
                  confidence: done.confidence,
                  sources: done.sources,
                  suggestedActions: done.suggested_actions,
                  suggestedFollowups: done.suggested_followups ?? [],
                  usedLlm: done.used_llm,
                  fallbackMode: done.fallback_mode ?? null,
                }
              : m,
          );
          persistMessages(next);
          return next;
        });
      } catch (err) {
        stopRevealTimer(true);
        const isAbort =
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && err.name === "AbortError");
        const finalDurationMs =
          recordedDurationMs ?? Math.max(100, Date.now() - startedAt);

        if (isAbort) {
          setMessages((prev) => {
            const next = prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    isBusy: false,
                    isStreaming: false,
                    thinkingDurationMs: finalDurationMs,
                    text: streamedText || "Jawaban dihentikan.",
                  }
                : m,
            );
            persistMessages(next);
            return next;
          });
          return;
        }

        // Seamless local fallback when API is unreachable/offline
        const localActions: AssistantSuggestedActionPayload[] =
          parsed.suggestedActions.map((a) => ({
            intent: a.intent,
            label: a.label,
            description: a.description,
            slots: a.slots,
            safety_level: a.safetyLevel,
            target_route: a.targetRoute ?? null,
          }));
        setMessages((prev) => {
          const next = prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  isBusy: false,
                  isStreaming: false,
                  thinkingDurationMs: finalDurationMs,
                  text: streamedText || buildOfflineConsultationReply(parsed),
                  suggestedActions: localActions,
                  suggestedFollowups: buildOfflineSuggestedFollowups(rawText),
                  usedLlm: false,
                  fallbackMode: "offline_local_fallback",
                }
              : m,
          );
          persistMessages(next);
          return next;
        });
      } finally {
        stopRevealTimer(false);
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setStreaming(false);
      }
    },
    [getSupabase, persistMessages, stopRevealTimer],
  );

  const runParsed = useCallback(
    async (
      assistantId: string,
      parsed: AssistantParseResult,
      rawText: string,
      activePath: string,
      priorMessages: AssistantMessage[] = [],
      forceConsult = false,
    ) => {
      if (parsed.promptInjectionBlocked) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  isBusy: false,
                  isStreaming: false,
                  text: PROMPT_INJECTION_REPLY,
                  intent: "out_of_scope",
                  confidence: parsed.confidence,
                  steps: undefined,
                }
              : m,
          ),
        );
        return;
      }

      // Path 3: career_consult or Smart Free-Form Escalation / Follow-Up -> SSE via /v1/assistant/chat
      if (forceConsult || (parsed.intent === "career_consult" && !parsed.needsClarification)) {
        const consultStart = Date.now();
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: "",
                  isConsultation: true,
                  isStreaming: true,
                  thinkingStartedAt: consultStart,
                  thinkingDurationMs: undefined,
                  steps: undefined,
                  thinkingStages: [
                    {
                      stage: "connect",
                      label: "Sedang berpikir...",
                    },
                  ],
                }
              : m,
          ),
        );
        await runConsultationStream(
          assistantId,
          rawText,
          parsed,
          activePath,
          priorMessages,
        );
        return;
      }

      if (parsed.needsClarification) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  isBusy: false,
                  isStreaming: false,
                  text: "Biar aku nggak salah langkah, maksudmu yang mana ya? Pilih aja di bawah ini:",
                  intent: parsed.intent,
                  confidence: parsed.confidence,
                  slangReplacements: parsed.slangReplacements,
                  clarificationOptions: parsed.clarificationOptions,
                  rawPrompt: rawText,
                  steps: undefined,
                }
              : m,
          ),
        );
        return;
      }

      // Path 1 & Path 2 (12 Web Actions + OOS): 100% local execution, zero LLM API calls
      const outcome = await executeAssistantIntent(parsed, {
        supabase: getSupabase(),
        queryClient,
        pathname: activePath,
        rawText,
        navigate: navigateTo,
        refresh,
        lastUndo: lastUndoRef.current,
        onUndoConsumed: () => {
          lastUndoRef.current = null;
        },
        onStepUpdate: (steps) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, steps } : m)),
          );
        },
      });

      if (outcome.undo) {
        lastUndoRef.current = outcome.undo;
      }
      pendingSlotPromptRef.current = outcome.pendingSlotPrompt ?? null;

      setMessages((prev) => {
        const next = prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                isBusy: false,
                isStreaming: false,
                text: outcome.reply,
                intent: parsed.intent,
                confidence: parsed.confidence,
                slangReplacements: parsed.slangReplacements,
                steps: outcome.steps,
                chips: outcome.chips,
                targetLink: outcome.targetLink,
                undo: outcome.undo,
                confirmation: outcome.confirmation,
                opportunities: outcome.opportunities,
                portfolioPresets: outcome.portfolioPresets,
                recommendedPresetId: outcome.recommendedPresetId,
              }
            : m,
        );
        persistMessages(next);
        return next;
      });
    },
    [getSupabase, navigateTo, persistMessages, queryClient, refresh, runConsultationStream],
  );

  const sendMessage = useCallback(
    async (rawText: string, currentPathname?: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || busy) return;

      stopRevealTimer(true);
      const userId = makeId("user");
      const assistantId = makeId("asst");
      const now = new Date().toISOString();
      const activePath = getActivePath(currentPathname);
      const priorMessages = messagesRef.current;

      // Multi-turn conversational slot-filling (100% browser-local memory, 0 PII to server)
      const activePending = pendingSlotPromptRef.current;
      if (activePending) {
        const resolution = resolvePendingSlotReply(activePending, trimmed);
        if (resolution.kind === "cancelled") {
          pendingSlotPromptRef.current = null;
          setMessages((prev) => {
            const next: AssistantMessage[] = [
              ...prev,
              { id: userId, role: "user", text: trimmed, createdAt: now },
              {
                id: assistantId,
                role: "assistant",
                text: resolution.reply,
                createdAt: now,
                steps: [],
              },
            ];
            persistMessages(next);
            return next;
          });
          return;
        }
        if (resolution.kind === "reprompt") {
          setMessages((prev) => {
            const next: AssistantMessage[] = [
              ...prev,
              { id: userId, role: "user", text: trimmed, createdAt: now },
              {
                id: assistantId,
                role: "assistant",
                text: resolution.reply,
                createdAt: now,
                steps: [],
              },
            ];
            persistMessages(next);
            return next;
          });
          return;
        }
        pendingSlotPromptRef.current = null;
        if (resolution.kind === "resolved") {
          setMessages((prev) => [
            ...prev,
            { id: userId, role: "user", text: trimmed, createdAt: now },
            {
              id: assistantId,
              role: "assistant",
              text: "Sebentar ya, lagi aku proses...",
              createdAt: now,
              intent: resolution.parsed.intent,
              confidence: resolution.parsed.confidence,
              slangReplacements: resolution.parsed.slangReplacements,
              steps: [{ id: "understand", label: "Memahami permintaanmu", status: "running" }],
              isBusy: true,
              isConsultation: false,
              isStreaming: false,
            },
          ]);
          setBusy(true);
          try {
            await runParsed(
              assistantId,
              resolution.parsed,
              trimmed,
              activePath,
              priorMessages,
              false,
            );
          } finally {
            setBusy(false);
          }
          return;
        }
      }

      const parsed = parseUtteranceLocally(trimmed);
      const lastAssistant = [...priorMessages].reverse().find((m) => m.role === "assistant");
      const hasActiveConsultation = Boolean(lastAssistant?.isConsultation);
      const isConsult = shouldEscalateToServer(trimmed, parsed, hasActiveConsultation);

      setMessages((prev) => [
        ...prev,
        { id: userId, role: "user", text: trimmed, createdAt: now },
        {
          id: assistantId,
          role: "assistant",
          text: isConsult ? "" : "Sebentar ya, lagi aku proses...",
          createdAt: now,
          intent: parsed.intent,
          confidence: parsed.confidence,
          slangReplacements: parsed.slangReplacements,
          steps: isConsult
            ? undefined
            : [{ id: "understand", label: "Memahami permintaanmu", status: "running" }],
          isBusy: true,
          isConsultation: isConsult,
          isStreaming: isConsult,
        },
      ]);

      setBusy(true);
      try {
        await runParsed(assistantId, parsed, trimmed, activePath, priorMessages, isConsult);
      } finally {
        setBusy(false);
      }
    },
    [busy, getActivePath, persistMessages, runParsed, stopRevealTimer],
  );

  const pickClarification = useCallback(
    async (
      messageId: string,
      chosenIntent: AssistantIntent,
      currentPathname?: string,
    ) => {
      if (busy) return;
      const target = messagesRef.current.find((m) => m.id === messageId);
      if (!target) return;

      const rawText = target.rawPrompt ?? target.text;
      const activePath = getActivePath(currentPathname);
      const reParsed = parseUtteranceLocally(rawText, 0);
      const forced: AssistantParseResult = {
        ...reParsed,
        intent: chosenIntent,
        needsClarification: false,
        clarificationOptions: [],
        confidence: Math.max(reParsed.confidence, 0.8),
      };

      setBusy(true);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, clarificationOptions: [], isBusy: true }
            : m,
        ),
      );
      try {
        await runParsed(messageId, forced, rawText, activePath, messagesRef.current);
      } finally {
        setBusy(false);
      }
    },
    [busy, getActivePath, runParsed],
  );

  const runSuggestedAction = useCallback(
    async (messageId: string, actionIndex: number, currentPathname?: string) => {
      if (busy) return;
      const target = messagesRef.current.find((m) => m.id === messageId);
      const action = target?.suggestedActions?.[actionIndex];
      if (!action) return;
      if (target.executedActionIndexes?.includes(actionIndex)) return;

      const activePath = getActivePath(currentPathname);
      const assistantId = makeId("asst");
      const now = new Date().toISOString();

      const parsedAction = AssistantParseResultSchema.parse({
        intent: action.intent,
        confidence: 0.95,
        needsClarification: false,
        clarificationOptions: [],
        normalizedText: action.label,
        slangReplacements: [],
        slots: action.slots,
        safetyLevel: action.safety_level,
        actionPlan: [{ id: "execute", label: action.label, targetRoute: action.target_route }],
        suggestedActions: [],
        promptInjectionBlocked: false,
      });

      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                executedActionIndexes: [...(m.executedActionIndexes ?? []), actionIndex],
              }
            : m,
        ),
        {
          id: assistantId,
          role: "assistant",
          text: `Menjalankan "${action.label}"...`,
          createdAt: now,
          intent: action.intent,
          confidence: 0.95,
          steps: [{ id: "exec", label: action.label, status: "running" }],
          isBusy: true,
        },
      ]);

      setBusy(true);
      try {
        await runParsed(assistantId, parsedAction, action.label, activePath);
      } finally {
        setBusy(false);
      }
    },
    [busy, getActivePath, runParsed],
  );

  const sendFeedback = useCallback(
    async (messageId: string, helpful: boolean) => {
      const target = messagesRef.current.find((m) => m.id === messageId);
      if (!target || target.feedbackChoice) return;

      const choice: "up" | "down" = helpful ? "up" : "down";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                feedbackChoice: choice,
                feedbackNote: "Makasih ya masukannya!",
              }
            : m,
        ),
      );

      // Privacy-safe metadata ONLY: vote + intent + top doc_id (zero chat/profile text)
      const topDoc = target.sources?.[0]?.doc_id ?? "none";
      const note = `intent:${target.intent ?? "career_consult"}|doc:${topDoc}`;
      try {
        const { data } = await getSupabase().auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        await submitFeedback(
          {
            target_type: "assistant",
            target_id: makeUuid(),
            helpful,
            note,
          },
          token,
        );
      } catch {
        // Non-blocking: never disrupt the student's chat flow if feedback telemetry fails
      }
    },
    [getSupabase],
  );

  const triggerUndo = useCallback(
    async (messageId: string) => {
      if (busy) return;
      const target = messagesRef.current.find((m) => m.id === messageId);
      if (!target?.undo || target.undone) return;

      setBusy(true);
      try {
        const res = await executeUndoAction(target.undo, {
          supabase: getSupabase(),
          queryClient,
          refresh,
        });
        if (res.ok) {
          lastUndoRef.current = null;
        }
        setMessages((prev) => [
          ...prev.map((m) => (m.id === messageId ? { ...m, undone: res.ok } : m)),
          {
            id: makeId("asst"),
            role: "assistant",
            text: res.reply,
            createdAt: new Date().toISOString(),
            steps: [
              {
                id: "undo",
                label: "Mengembalikan data sebelumnya",
                status: res.ok ? "done" : "error",
              },
            ],
          },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [busy, getSupabase, queryClient, refresh],
  );

  const applyPortfolioPreset = useCallback(
    (messageId: string, presetId: string, currentPathname?: string) => {
      const target = messagesRef.current.find((m) => m.id === messageId);
      const preset = target?.portfolioPresets?.find((p) => p.id === presetId);
      if (!preset) return;

      const activePath = getActivePath(currentPathname);
      const onPortfolioPage =
        activePath === "/portofolio" || activePath.startsWith("/portofolio/");

      dispatchPortfolioDesignPatch(preset.patch, {
        focusSection: "hero",
        summary: `Preset ${preset.label}`,
        queueForNavigation: !onPortfolioPage,
      });

      if (!onPortfolioPage) {
        navigateTo("/portofolio");
      }

      const undoPayload: UndoPayload = {
        kind: "portfolio_design",
        summary: `Preset ${preset.label}`,
      };
      lastUndoRef.current = undoPayload;

      setMessages((prev) => {
        const next = prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                appliedPresetId: preset.id,
                undo: undoPayload,
                undone: false,
                chips: [`Preset aktif: ${preset.label}`],
              }
            : m,
        );
        persistMessages(next);
        return next;
      });
    },
    [getActivePath, navigateTo, persistMessages],
  );

  const resolveConfirmation = useCallback(
    async (messageId: string, confirm: boolean) => {
      if (busy) return;
      const target = messagesRef.current.find((m) => m.id === messageId);
      const confirmation = target?.confirmation;
      if (!confirmation || target?.confirmationResolved) return;

      if (!confirm) {
        setMessages((prev) => [
          ...prev.map((m) =>
            m.id === messageId
              ? { ...m, confirmationResolved: "cancelled" as const }
              : m,
          ),
          {
            id: makeId("asst"),
            role: "assistant",
            text: `Oke, penarikan lamaran "${confirmation.title}" dibatalkan. Statusnya tetap aman.`,
            createdAt: new Date().toISOString(),
          },
        ]);
        return;
      }

      setBusy(true);
      try {
        const outcome = await confirmSensitiveAction(confirmation, {
          supabase: getSupabase(),
          queryClient,
          navigate: navigateTo,
          refresh,
        });
        setMessages((prev) => [
          ...prev.map((m) =>
            m.id === messageId
              ? { ...m, confirmationResolved: "confirmed" as const }
              : m,
          ),
          {
            id: makeId("asst"),
            role: "assistant",
            text: outcome.reply,
            createdAt: new Date().toISOString(),
            steps: outcome.steps,
            chips: outcome.chips,
            targetLink: outcome.targetLink,
          },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [busy, getSupabase, navigateTo, queryClient, refresh],
  );

  const value = useMemo<AssistantContextValue>(
    () => ({
      isOpen,
      mode,
      busy,
      streaming,
      messages,
      activeSessionId,
      savedSessions,
      open,
      close,
      toggleOpen,
      toggleMode,
      resetChat,
      selectSession,
      removeSession,
      clearHistory,
      stopStreaming,
      sendMessage,
      pickClarification,
      runSuggestedAction,
      sendFeedback,
      triggerUndo,
      applyPortfolioPreset,
      resolveConfirmation,
      navigateTo,
    }),
    [
      isOpen,
      mode,
      busy,
      streaming,
      messages,
      activeSessionId,
      savedSessions,
      open,
      close,
      toggleOpen,
      toggleMode,
      resetChat,
      selectSession,
      removeSession,
      clearHistory,
      stopStreaming,
      sendMessage,
      pickClarification,
      runSuggestedAction,
      sendFeedback,
      triggerUndo,
      applyPortfolioPreset,
      resolveConfirmation,
      navigateTo,
    ],
  );

  return (
    <AssistantContext.Provider value={value}>
      {children}
    </AssistantContext.Provider>
  );
}

export function useAssistant(): AssistantContextValue {
  const ctx = useContext(AssistantContext);
  if (!ctx) {
    throw new Error("useAssistant must be used inside AssistantProvider");
  }
  return ctx;
}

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
import { PROMPT_INJECTION_REPLY } from "@/lib/assistant/knowledge";
import { isHardOos, parseUtteranceLocally } from "@/lib/assistant/local-engine";
import { createClient } from "@/lib/supabase/client";

const LOCAL_ACTION_CONFIDENCE_THRESHOLD = 0.72;

function shouldEscalateToServer(
  rawText: string,
  parsed: AssistantParseResult,
  hasActiveConsultation: boolean,
): boolean {
  if (parsed.promptInjectionBlocked) return false;

  const hardOos = isHardOos(rawText) || isHardOos(parsed.normalizedText);
  if (hardOos && parsed.intent === "out_of_scope") return false;

  // Confident direct web action (12 intents + explain_feature) -> instant < 2 ms local execution (0 LLM)
  const isLocalActionIntent =
    parsed.intent !== "career_consult" && parsed.intent !== "out_of_scope";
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
  clarificationOptions?: AssistantIntent[];
  rawPrompt?: string;
  isBusy?: boolean;
  // Asisten v2 (MAT-24): SSE thinking, streaming, RAG sources, 1-click suggested actions, feedback
  isConsultation?: boolean;
  isStreaming?: boolean;
  thinkingStages?: AssistantThinkingEvent[];
  sources?: AssistantRagSource[];
  suggestedActions?: AssistantSuggestedActionPayload[];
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
  open: (nextMode?: AssistantViewMode) => void;
  close: () => void;
  toggleOpen: () => void;
  toggleMode: () => void;
  resetChat: () => void;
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
  for (const msg of messages) {
    if (msg.isBusy || !msg.text.trim()) continue;
    // Skip internal profile/action mutation logs so zero profile details enter consultation history
    if (msg.role === "assistant" && !msg.isConsultation && msg.steps && msg.steps.length > 0) {
      continue;
    }
    turns.push({
      role: msg.role,
      content: msg.text.slice(0, 800),
    });
  }
  return turns.slice(-6);
}

function buildOfflineConsultationReply(parsed: AssistantParseResult): string {
  const actionsHint =
    parsed.suggestedActions.length > 0
      ? "\n\nKalau mau langsung eksekusi di aplikasi, kamu bisa klik kartu aksi di bawah ya."
      : "";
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
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const messagesRef = useRef<AssistantMessage[]>([]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const lastUndoRef = useRef<UndoPayload | null>(null);
  const abortRef = useRef<AbortController | null>(null);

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
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const toggleOpen = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  const toggleMode = useCallback(() => {
    setMode((prev) => (prev === "popout" ? "fullscreen" : "popout"));
  }, []);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const resetChat = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    setBusy(false);
    setStreaming(false);
    lastUndoRef.current = null;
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
      let streamedText = "";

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
              streamedText += chunk;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, text: streamedText } : m,
                ),
              );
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

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  isBusy: false,
                  isStreaming: false,
                  intent: done.intent,
                  confidence: done.confidence,
                  sources: done.sources,
                  suggestedActions: done.suggested_actions,
                  usedLlm: done.used_llm,
                  fallbackMode: done.fallback_mode ?? null,
                }
              : m,
          ),
        );
      } catch (err) {
        const isAbort =
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && err.name === "AbortError");

        if (isAbort) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    isBusy: false,
                    isStreaming: false,
                    text: streamedText || "Jawaban dihentikan.",
                  }
                : m,
            ),
          );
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
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  isBusy: false,
                  isStreaming: false,
                  text: streamedText || buildOfflineConsultationReply(parsed),
                  suggestedActions: localActions,
                  usedLlm: false,
                  fallbackMode: "offline_local_fallback",
                }
              : m,
          ),
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setStreaming(false);
      }
    },
    [getSupabase],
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
                  steps: [
                    {
                      id: "guard",
                      label: "Pelindung aturan sistem menolak perintah ini secara lokal",
                      status: "done",
                    },
                  ],
                }
              : m,
          ),
        );
        return;
      }

      // Path 3: career_consult or Smart Free-Form Escalation / Follow-Up -> SSE via /v1/assistant/chat
      if (forceConsult || (parsed.intent === "career_consult" && !parsed.needsClarification)) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: "",
                  isConsultation: true,
                  isStreaming: true,
                  steps: undefined,
                  thinkingStages: [
                    {
                      stage: "connect",
                      label: "Lagi baca pesanmu dan nyari referensi yang pas...",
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
                  text: "Aku ingin memastikan maksudmu dulu biar tidak salah langkah. Pilih aksi yang paling pas di bawah ini:",
                  intent: parsed.intent,
                  confidence: parsed.confidence,
                  slangReplacements: parsed.slangReplacements,
                  clarificationOptions: parsed.clarificationOptions,
                  rawPrompt: rawText,
                  steps: [
                    {
                      id: "clarify",
                      label: "Keyakinan di bawah ambang aman: meminta klarifikasi",
                      status: "done",
                    },
                  ],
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

      setMessages((prev) =>
        prev.map((m) =>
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
              }
            : m,
        ),
      );
    },
    [getSupabase, navigateTo, queryClient, refresh, runConsultationStream],
  );

  const sendMessage = useCallback(
    async (rawText: string, currentPathname?: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || busy) return;

      const userId = makeId("user");
      const assistantId = makeId("asst");
      const now = new Date().toISOString();
      const activePath = getActivePath(currentPathname);
      const priorMessages = messagesRef.current;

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
          text: isConsult ? "" : "Sedang memproses perintahmu secara lokal...",
          createdAt: now,
          intent: parsed.intent,
          confidence: parsed.confidence,
          slangReplacements: parsed.slangReplacements,
          steps: isConsult
            ? undefined
            : [{ id: "understand", label: "Memahami pesan secara lokal", status: "running" }],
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
    [busy, getActivePath, runParsed],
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
                feedbackNote: "Terima kasih atas masukanmu.",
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
                label: "Mengembalikan snapshot data sebelumnya",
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
      open,
      close,
      toggleOpen,
      toggleMode,
      resetChat,
      stopStreaming,
      sendMessage,
      pickClarification,
      runSuggestedAction,
      sendFeedback,
      triggerUndo,
      resolveConfirmation,
      navigateTo,
    }),
    [
      isOpen,
      mode,
      busy,
      streaming,
      messages,
      open,
      close,
      toggleOpen,
      toggleMode,
      resetChat,
      stopStreaming,
      sendMessage,
      pickClarification,
      runSuggestedAction,
      sendFeedback,
      triggerUndo,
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

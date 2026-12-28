"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
import {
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
import { parseUtteranceLocally } from "@/lib/assistant/local-engine";
import { createClient } from "@/lib/supabase/client";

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
};

type AssistantContextValue = {
  isOpen: boolean;
  mode: AssistantViewMode;
  busy: boolean;
  messages: AssistantMessage[];
  open: (nextMode?: AssistantViewMode) => void;
  close: () => void;
  toggleOpen: () => void;
  toggleMode: () => void;
  resetChat: () => void;
  sendMessage: (rawText: string, currentPathname?: string) => Promise<void>;
  pickClarification: (
    messageId: string,
    intent: AssistantIntent,
    currentPathname?: string,
  ) => Promise<void>;
  triggerUndo: (messageId: string) => Promise<void>;
  resolveConfirmation: (messageId: string, confirm: boolean) => Promise<void>;
  navigateTo: (href: string) => void;
};

const AssistantContext = createContext<AssistantContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const lastUndoRef = useRef<UndoPayload | null>(null);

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

  const resetChat = useCallback(() => {
    setMessages([]);
    lastUndoRef.current = null;
  }, []);

  const runParsed = useCallback(
    async (
      assistantId: string,
      parsed: AssistantParseResult,
      rawText: string,
      activePath: string,
    ) => {
      if (parsed.needsClarification) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  isBusy: false,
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
    [getSupabase, navigateTo, queryClient, refresh],
  );

  const sendMessage = useCallback(
    async (rawText: string, currentPathname?: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || busy) return;

      const userId = makeId("user");
      const assistantId = makeId("asst");
      const now = new Date().toISOString();
      const activePath = getActivePath(currentPathname);

      const parsed = parseUtteranceLocally(trimmed);

      setMessages((prev) => [
        ...prev,
        { id: userId, role: "user", text: trimmed, createdAt: now },
        {
          id: assistantId,
          role: "assistant",
          text: "Sedang memproses perintahmu secara lokal...",
          createdAt: now,
          intent: parsed.intent,
          confidence: parsed.confidence,
          slangReplacements: parsed.slangReplacements,
          steps: [{ id: "understand", label: "Memahami pesan secara lokal", status: "running" }],
          isBusy: true,
        },
      ]);

      setBusy(true);
      try {
        await runParsed(assistantId, parsed, trimmed, activePath);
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
      const target = messages.find((m) => m.id === messageId);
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
        await runParsed(messageId, forced, rawText, activePath);
      } finally {
        setBusy(false);
      }
    },
    [busy, getActivePath, messages, runParsed],
  );

  const triggerUndo = useCallback(
    async (messageId: string) => {
      if (busy) return;
      const target = messages.find((m) => m.id === messageId);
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
    [busy, getSupabase, messages, queryClient, refresh],
  );

  const resolveConfirmation = useCallback(
    async (messageId: string, confirm: boolean) => {
      if (busy) return;
      const target = messages.find((m) => m.id === messageId);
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
    [busy, getSupabase, messages, navigateTo, queryClient, refresh],
  );

  const value = useMemo<AssistantContextValue>(
    () => ({
      isOpen,
      mode,
      busy,
      messages,
      open,
      close,
      toggleOpen,
      toggleMode,
      resetChat,
      sendMessage,
      pickClarification,
      triggerUndo,
      resolveConfirmation,
      navigateTo,
    }),
    [
      isOpen,
      mode,
      busy,
      messages,
      open,
      close,
      toggleOpen,
      toggleMode,
      resetChat,
      sendMessage,
      pickClarification,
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

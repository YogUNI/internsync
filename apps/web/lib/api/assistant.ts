/**
 * Typed SSE client for POST /v1/assistant/chat (MAT-24).
 *
 * Streams `thinking`, `sources`, `token`, `suggested_actions`, and `done` events
 * without ever sending user profile DB rows (Golden Rule #3).
 */

import type { ActionSafety, AssistantIntent } from "@/lib/assistant/action-protocol";

import { apiBaseUrl } from "./client";
import { parseSseBlock } from "./practice";
import { ApiProblem, parseProblem } from "./problem";

export type AssistantHistoryTurn = {
  role: "user" | "assistant";
  content: string;
};

export type AssistantChatRequestBody = {
  message: string;
  history?: AssistantHistoryTurn[];
  active_route?: string | null;
};

export type AssistantThinkingEvent = {
  stage: string;
  label: string;
  normalized_text?: string;
  slang_count?: number;
  intent?: string;
  router?: string;
};

export type AssistantRagSource = {
  chunk_id: string;
  doc_id: string;
  doc_title: string;
  section_title: string;
  score: number;
};

export type AssistantSuggestedActionPayload = {
  intent: AssistantIntent;
  label: string;
  description: string;
  slots: Record<string, unknown>;
  safety_level: ActionSafety;
  target_route?: string | null;
};

export type AssistantDoneEvent = {
  intent: AssistantIntent;
  confidence: number;
  router: string;
  used_llm: boolean;
  fallback_mode?: string | null;
  prompt_injection_blocked: boolean;
  sources: AssistantRagSource[];
  suggested_actions: AssistantSuggestedActionPayload[];
  suggested_followups: string[];
  latency_ms: number;
};

export type StreamAssistantHandlers = {
  onThinking?: (stage: AssistantThinkingEvent) => void;
  onSources?: (items: AssistantRagSource[]) => void;
  onToken?: (text: string) => void;
  onSuggestedActions?: (actions: AssistantSuggestedActionPayload[]) => void;
  onDone?: (payload: AssistantDoneEvent) => void;
  signal?: AbortSignal;
};

export async function streamAssistantChat(
  body: AssistantChatRequestBody,
  token?: string | null,
  handlers?: StreamAssistantHandlers,
): Promise<AssistantDoneEvent> {
  const headers: Record<string, string> = {
    Accept: "text/event-stream",
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${apiBaseUrl()}/v1/assistant/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      message: body.message,
      history: (body.history ?? []).slice(-6),
      active_route: body.active_route ?? null,
    }),
    signal: handlers?.signal,
  });

  if (!response.ok) {
    throw await parseProblem(response);
  }

  let donePayload: AssistantDoneEvent | null = null;
  let lastSources: AssistantRagSource[] = [];
  let lastActions: AssistantSuggestedActionPayload[] = [];

  const handleBlock = (block: string) => {
    const parsed = parseSseBlock(block);
    if (!parsed || typeof parsed.data !== "object" || parsed.data === null) return;
    const obj = parsed.data as Record<string, unknown>;

    if (parsed.event === "thinking") {
      if (typeof obj.stage === "string" && typeof obj.label === "string") {
        handlers?.onThinking?.({
          stage: obj.stage,
          label: obj.label,
          normalized_text:
            typeof obj.normalized_text === "string" ? obj.normalized_text : undefined,
          slang_count:
            typeof obj.slang_count === "number" ? obj.slang_count : undefined,
          intent: typeof obj.intent === "string" ? obj.intent : undefined,
          router: typeof obj.router === "string" ? obj.router : undefined,
        });
      }
      return;
    }

    if (parsed.event === "sources") {
      const items = Array.isArray(obj.items)
        ? (obj.items as AssistantRagSource[])
        : [];
      lastSources = items;
      handlers?.onSources?.(items);
      return;
    }

    if (parsed.event === "token") {
      if (typeof obj.text === "string" && obj.text.length > 0) {
        handlers?.onToken?.(obj.text);
      }
      return;
    }

    if (parsed.event === "suggested_actions") {
      const actions = Array.isArray(obj.actions)
        ? (obj.actions as AssistantSuggestedActionPayload[])
        : [];
      lastActions = actions;
      handlers?.onSuggestedActions?.(actions);
      return;
    }

    if (parsed.event === "done") {
      const rawFollowups = Array.isArray(obj.suggested_followups)
        ? obj.suggested_followups
        : [];
      const suggestedFollowups = rawFollowups
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 2);

      donePayload = {
        intent: (typeof obj.intent === "string"
          ? obj.intent
          : "career_consult") as AssistantIntent,
        confidence: typeof obj.confidence === "number" ? obj.confidence : 0.8,
        router: typeof obj.router === "string" ? obj.router : "tier_a",
        used_llm: Boolean(obj.used_llm),
        fallback_mode:
          typeof obj.fallback_mode === "string" ? obj.fallback_mode : null,
        prompt_injection_blocked: Boolean(obj.prompt_injection_blocked),
        sources: Array.isArray(obj.sources)
          ? (obj.sources as AssistantRagSource[])
          : lastSources,
        suggested_actions: Array.isArray(obj.suggested_actions)
          ? (obj.suggested_actions as AssistantSuggestedActionPayload[])
          : lastActions,
        suggested_followups: suggestedFollowups,
        latency_ms: typeof obj.latency_ms === "number" ? obj.latency_ms : 0,
      };
      handlers?.onDone?.(donePayload);
    }
  };

  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        if (block.trim()) handleBlock(block);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) handleBlock(buffer);
  } else {
    const text = await response.text();
    for (const block of text.split(/\r?\n\r?\n/)) {
      if (block.trim()) handleBlock(block);
    }
  }

  if (!donePayload) {
    throw new ApiProblem({
      status: 502,
      code: "internal_error",
      title: "Incomplete stream",
      detail: "Aliran jawaban asisten terputus sebelum selesai.",
    });
  }
  return donePayload;
}

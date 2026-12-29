/**
 * Browser-local Assistant chat history storage & Indonesian relative time formatters.
 *
 * Privacy guarantee (Golden Rule #3): chat history lives strictly in the student's own
 * browser `localStorage` and is NEVER uploaded to any external AI provider.
 */

import type { AssistantMessage } from "@/components/assistant/assistant-context";

const STORAGE_KEY = "internsync_assistant_history_v1";
const MAX_SESSIONS = 20;
const MAX_MESSAGES_PER_SESSION = 60;

export type SavedChatSession = {
  id: string;
  title: string;
  updatedAt: string;
  messages: AssistantMessage[];
};

const SHORT_MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Format an ISO timestamp into friendly Indonesian relative/clock text. */
export function formatRelativeTimeId(iso: string, nowMs = Date.now()): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - dt.getTime()) / 1000));
  if (diffSec < 15) return "Baru saja";
  if (diffSec < 60) return `${diffSec} detik lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;

  const clock = `${pad2(dt.getHours())}.${pad2(dt.getMinutes())}`;
  const nowDate = new Date(nowMs);
  const yesterday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - 1);
  const isYesterday =
    dt.getFullYear() === yesterday.getFullYear() &&
    dt.getMonth() === yesterday.getMonth() &&
    dt.getDate() === yesterday.getDate();
  if (isYesterday) return `Kemarin · ${clock}`;

  return `${dt.getDate()} ${SHORT_MONTHS_ID[dt.getMonth()]} · ${clock}`;
}

/** Format thinking duration in ms to natural Indonesian string (`1,4 detik`, `1 menit 5 detik`). */
export function formatThinkingDurationId(ms: number): string {
  const safeMs = Math.max(100, Math.round(ms));
  const totalSec = safeMs / 1000;
  if (totalSec < 10) {
    return `${totalSec.toFixed(1).replace(".", ",")} detik`;
  }
  const roundedSec = Math.round(totalSec);
  if (roundedSec < 60) {
    return `${roundedSec} detik`;
  }
  const mins = Math.floor(roundedSec / 60);
  const remSec = roundedSec % 60;
  return remSec > 0 ? `${mins} menit ${remSec} detik` : `${mins} menit`;
}

function deriveSessionTitle(messages: AssistantMessage[]): string {
  const firstUser = messages.find((m) => m.role === "user" && m.text.trim().length > 0);
  if (!firstUser) return "Obrolan baru";
  const singleLine = firstUser.text.replace(/\s+/g, " ").trim();
  return singleLine.length > 56 ? `${singleLine.slice(0, 53)}...` : singleLine;
}

function sanitizeForStorage(messages: AssistantMessage[]): AssistantMessage[] {
  return messages
    .filter((m) => !m.isBusy && !m.isStreaming && m.text.trim().length > 0)
    .slice(-MAX_MESSAGES_PER_SESSION)
    .map((m) => ({
      ...m,
      isBusy: false,
      isStreaming: false,
      undo: undefined,
      confirmation: undefined,
      slangReplacements: undefined,
    }));
}

export function loadAssistantHistory(): SavedChatSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedChatSession =>
        Boolean(
          item &&
            typeof item === "object" &&
            typeof (item as SavedChatSession).id === "string" &&
            typeof (item as SavedChatSession).title === "string" &&
            typeof (item as SavedChatSession).updatedAt === "string" &&
            Array.isArray((item as SavedChatSession).messages),
        ),
    );
  } catch {
    return [];
  }
}

function writeHistory(sessions: SavedChatSession[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, MAX_SESSIONS)));
  } catch {
    // Ignore storage quota / private-mode errors gracefully
  }
}

export function upsertAssistantSession(
  sessionId: string,
  messages: AssistantMessage[],
): SavedChatSession[] {
  const cleanMessages = sanitizeForStorage(messages);
  const existing = loadAssistantHistory();
  if (cleanMessages.length === 0) return existing;

  const updatedAt = cleanMessages[cleanMessages.length - 1]?.createdAt ?? new Date().toISOString();
  const nextSession: SavedChatSession = {
    id: sessionId,
    title: deriveSessionTitle(cleanMessages),
    updatedAt,
    messages: cleanMessages,
  };

  const merged = [nextSession, ...existing.filter((s) => s.id !== sessionId)].slice(
    0,
    MAX_SESSIONS,
  );
  writeHistory(merged);
  return merged;
}

export function deleteAssistantSession(sessionId: string): SavedChatSession[] {
  const next = loadAssistantHistory().filter((s) => s.id !== sessionId);
  writeHistory(next);
  return next;
}

export function clearAssistantHistory(): SavedChatSession[] {
  writeHistory([]);
  return [];
}

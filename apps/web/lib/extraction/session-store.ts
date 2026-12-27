/** Guest extraction kept in browser storage with a strict 60-minute TTL (ADR 0005, docs/15 P0-07).
 *  Uses localStorage so clicking an email magic link in a new tab preserves the ticket & draft edits. */

import type { ExtractionRef, RequirementsResult } from "@/lib/api/client";
import type { FieldName } from "@/lib/api/fields";

const GUEST_KEY = "internsync:guest-extraction";
const TEXT_PREFIX = "internsync:text:";
const FRESH_KEY = "internsync:fresh-extraction";
const GUEST_TTL_MS = 60 * 60 * 1000;
const FRESH_TTL_MS = 2 * 60 * 1000;

export type GuestExtraction = {
  ticket: string;
  result: RequirementsResult;
  pipeline_version: string;
  text: string;
  created_at: string;
  draft?: Partial<Record<FieldName, unknown>>;
};

function persistentStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function tabStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function saveGuestExtraction(
  response: ExtractionRef,
  text: string,
): GuestExtraction {
  const stored: GuestExtraction = {
    ticket: response.ticket,
    result: (response.result ?? {}) as RequirementsResult,
    pipeline_version: response.pipeline_version,
    text,
    created_at: new Date().toISOString(),
  };
  persistentStorage()?.setItem(GUEST_KEY, JSON.stringify(stored));
  return stored;
}

export function saveManualGuestExtraction(text: string): GuestExtraction {
  const stored: GuestExtraction = {
    ticket: "manual-fallback",
    result: {} as RequirementsResult,
    pipeline_version: "manual",
    text,
    created_at: new Date().toISOString(),
  };
  persistentStorage()?.setItem(GUEST_KEY, JSON.stringify(stored));
  return stored;
}

export function readGuestExtraction(): GuestExtraction | null {
  const store = persistentStorage();
  const raw = store?.getItem(GUEST_KEY) ?? tabStorage()?.getItem(GUEST_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as GuestExtraction;
    if (!parsed.ticket || typeof parsed.result !== "object") return null;
    const createdMs = Date.parse(parsed.created_at ?? "");
    if (!Number.isNaN(createdMs) && Date.now() - createdMs > GUEST_TTL_MS) {
      clearGuestExtraction();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveGuestDraft(draft: Partial<Record<FieldName, unknown>>): void {
  const current = readGuestExtraction();
  if (!current) return;
  persistentStorage()?.setItem(
    GUEST_KEY,
    JSON.stringify({ ...current, draft }),
  );
}

export function clearGuestExtraction(): void {
  persistentStorage()?.removeItem(GUEST_KEY);
  tabStorage()?.removeItem(GUEST_KEY);
}

export function saveSourceText(id: string, text: string): void {
  tabStorage()?.setItem(`${TEXT_PREFIX}${id}`, text);
}

export function readSourceText(id: string): string | undefined {
  return tabStorage()?.getItem(`${TEXT_PREFIX}${id}`) ?? undefined;
}

export function clearSourceText(id: string): void {
  tabStorage()?.removeItem(`${TEXT_PREFIX}${id}`);
}

export function markFreshExtraction(key: string): void {
  tabStorage()?.setItem(
    FRESH_KEY,
    JSON.stringify({ key, at: Date.now() }),
  );
}

export function consumeFreshExtraction(key: string): boolean {
  const store = tabStorage();
  const raw = store?.getItem(FRESH_KEY);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as { key?: string; at?: number };
    if (parsed.key !== key) return false;
    store?.removeItem(FRESH_KEY);
    if (typeof parsed.at === "number" && Date.now() - parsed.at > FRESH_TTL_MS) {
      return false;
    }
    return true;
  } catch {
    store?.removeItem(FRESH_KEY);
    return false;
  }
}

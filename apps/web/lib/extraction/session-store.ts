/** Guest & session extraction storage with 60-minute TTL (ADR 0005, docs/15 P0-07, MAT-01/02).
 *  Uses localStorage for guest tickets so magic-link new tabs keep the ticket & draft edits. */

import type { ExtractionRef, RequirementsResult } from "@/lib/api/client";
import type { FieldName } from "@/lib/api/fields";

const GUEST_KEY = "internsync:guest-extraction";
const TEXT_PREFIX = "internsync:text:";
const META_PREFIX = "internsync:meta:";
const FRESH_KEY = "internsync:fresh-extraction";
const GUEST_TTL_MS = 60 * 60 * 1000;
const FRESH_TTL_MS = 2 * 60 * 1000;

export type SourceMode = "text" | "url" | "image";

export type SourceMeta = {
  mode: SourceMode;
  /** Real posting text (pasted or URL extracted_text). Never a poster filename label. */
  rawText?: string;
  /** Original public URL when mode === "url". */
  sourceUrl?: string;
  /** Browser-local data URL preview when mode === "image" (never sent on confirm). */
  posterDataUrl?: string;
  /** Original uploaded filename when mode === "image". */
  posterName?: string;
};

export type GuestExtraction = {
  ticket: string;
  result: RequirementsResult;
  pipeline_version: string;
  /** Real posting text (empty string for poster uploads so confirm never sends a bogus label). */
  text: string;
  sourceMode?: SourceMode;
  sourceUrl?: string;
  posterDataUrl?: string;
  posterName?: string;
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

function safeSetItem(storage: Storage | null, key: string, value: string): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function saveGuestExtraction(
  response: ExtractionRef,
  source: string | SourceMeta,
): GuestExtraction {
  const meta: SourceMeta =
    typeof source === "string" ? { mode: "text", rawText: source } : source;

  const stored: GuestExtraction = {
    ticket: response.ticket,
    result: (response.result ?? {}) as RequirementsResult,
    pipeline_version: response.pipeline_version,
    text: meta.mode === "image" ? "" : (meta.rawText ?? ""),
    sourceMode: meta.mode,
    sourceUrl: meta.sourceUrl,
    posterDataUrl: meta.posterDataUrl,
    posterName: meta.posterName,
    created_at: new Date().toISOString(),
  };

  const store = persistentStorage();
  if (!safeSetItem(store, GUEST_KEY, JSON.stringify(stored)) && stored.posterDataUrl) {
    // Large poster exceeded localStorage quota: keep ticket & metadata without preview bytes.
    const compact: GuestExtraction = { ...stored, posterDataUrl: undefined };
    safeSetItem(store, GUEST_KEY, JSON.stringify(compact));
    return compact;
  }
  return stored;
}

export function saveManualGuestExtraction(text: string): GuestExtraction {
  const stored: GuestExtraction = {
    ticket: "manual-fallback",
    result: {} as RequirementsResult,
    pipeline_version: "manual",
    text,
    sourceMode: "text",
    created_at: new Date().toISOString(),
  };
  safeSetItem(persistentStorage(), GUEST_KEY, JSON.stringify(stored));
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
  safeSetItem(persistentStorage(), GUEST_KEY, JSON.stringify({ ...current, draft }));
}

export function clearGuestExtraction(): void {
  persistentStorage()?.removeItem(GUEST_KEY);
  tabStorage()?.removeItem(GUEST_KEY);
}

export function saveSourceMeta(id: string, meta: SourceMeta): void {
  const store = tabStorage();
  if (!safeSetItem(store, `${META_PREFIX}${id}`, JSON.stringify(meta)) && meta.posterDataUrl) {
    const compact: SourceMeta = { ...meta, posterDataUrl: undefined };
    safeSetItem(store, `${META_PREFIX}${id}`, JSON.stringify(compact));
  }
  if (meta.mode !== "image" && meta.rawText) {
    safeSetItem(store, `${TEXT_PREFIX}${id}`, meta.rawText);
  } else {
    store?.removeItem(`${TEXT_PREFIX}${id}`);
  }
}

export function readSourceMeta(id: string): SourceMeta | undefined {
  const store = tabStorage();
  const raw = store?.getItem(`${META_PREFIX}${id}`);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as SourceMeta;
      if (parsed && typeof parsed.mode === "string") {
        return parsed;
      }
    } catch {
      // Fall back to legacy text entry below
    }
  }
  const legacyText = store?.getItem(`${TEXT_PREFIX}${id}`);
  if (legacyText) {
    return { mode: "text", rawText: legacyText };
  }
  return undefined;
}

export function clearSourceMeta(id: string): void {
  tabStorage()?.removeItem(`${META_PREFIX}${id}`);
  tabStorage()?.removeItem(`${TEXT_PREFIX}${id}`);
}

export function saveSourceText(id: string, text: string): void {
  saveSourceMeta(id, { mode: "text", rawText: text });
}

export function readSourceText(id: string): string | undefined {
  const meta = readSourceMeta(id);
  if (!meta || meta.mode === "image") return undefined;
  return meta.rawText;
}

export function clearSourceText(id: string): void {
  clearSourceMeta(id);
}

export function markFreshExtraction(key: string): void {
  safeSetItem(tabStorage(), FRESH_KEY, JSON.stringify({ key, at: Date.now() }));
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

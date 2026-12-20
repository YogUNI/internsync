/** Guest extraction kept in this tab only (docs/10 3.10 §6). */

import type { ExtractionRef, RequirementsResult } from "@/lib/api/client";

const GUEST_KEY = "internsync:guest-extraction";
const TEXT_PREFIX = "internsync:text:";

export type GuestExtraction = {
  ticket: string;
  result: RequirementsResult;
  pipeline_version: string;
  text: string;
  created_at: string;
};

function storage(): Storage | null {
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
  storage()?.setItem(GUEST_KEY, JSON.stringify(stored));
  return stored;
}

export function readGuestExtraction(): GuestExtraction | null {
  const raw = storage()?.getItem(GUEST_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as GuestExtraction;
    if (!parsed.ticket || typeof parsed.result !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearGuestExtraction(): void {
  storage()?.removeItem(GUEST_KEY);
}

export function saveSourceText(id: string, text: string): void {
  storage()?.setItem(`${TEXT_PREFIX}${id}`, text);
}

export function readSourceText(id: string): string | undefined {
  return storage()?.getItem(`${TEXT_PREFIX}${id}`) ?? undefined;
}

export function clearSourceText(id: string): void {
  storage()?.removeItem(`${TEXT_PREFIX}${id}`);
}
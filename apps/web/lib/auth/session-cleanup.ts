/**
 * Clears sensitive client-side session caches on Sign Out (docs/25 L-03)
 * so shared campus devices never expose prior assistant chats or guest tickets.
 */

const LOCAL_STORAGE_KEYS_TO_CLEAR = [
  "internsync_assistant_history_v1",
  "internsync:guest-extraction",
] as const;

const SESSION_STORAGE_KEYS_TO_CLEAR = [
  "internsync_assistant_tooltip_dismissed_v1",
  "internsync_tab_presence_id",
] as const;

export function clearClientSessionStorage(): void {
  if (typeof window === "undefined") return;
  for (const key of LOCAL_STORAGE_KEYS_TO_CLEAR) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }
  for (const key of SESSION_STORAGE_KEYS_TO_CLEAR) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
  }
}

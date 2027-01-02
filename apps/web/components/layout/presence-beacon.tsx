"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { apiBaseUrl } from "@/lib/api/client";
import { createClient } from "@/lib/supabase/client";

const SESSION_KEY = "internsync_tab_presence_id";
const HEARTBEAT_INTERVAL_MS = 45_000;
const ROUTE_DEBOUNCE_MS = 1_200;

function getOrCreateTabSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    window.sessionStorage.setItem(SESSION_KEY, generated);
    return generated;
  } catch {
    return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

/**
 * Zero-PII ephemeral presence beacon (docs/24, ADR 0019).
 * - Disabled on `/admin/*` and in test environments.
 * - Pauses automatically when browser tab is hidden.
 * - Sends `navigator.sendBeacon` leave signal on `pagehide`.
 */
export function PresenceBeacon() {
  const pathname = usePathname() || "/";
  const routeRef = useRef(pathname);
  const sessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    routeRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined" || process.env.NODE_ENV === "test") {
      return;
    }
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      return;
    }

    const sessionId = sessionIdRef.current ?? getOrCreateTabSessionId();
    sessionIdRef.current = sessionId;

    let cancelled = false;

    async function sendPing() {
      if (cancelled) return;
      if (document.visibilityState !== "visible") return;
      const currentRoute = routeRef.current || "/";
      if (currentRoute === "/admin" || currentRoute.startsWith("/admin/")) {
        return;
      }

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      try {
        const supabase = createClient();
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      } catch {
        // Proceed as anonymous visitor if auth lookup fails
      }

      try {
        await fetch(`${apiBaseUrl()}/v1/presence/heartbeat`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            session_id: sessionId,
            route: currentRoute,
          }),
          keepalive: true,
        });
      } catch {
        // Best-effort telemetry; never disrupt user navigation
      }
    }

    const routeTimer = window.setTimeout(() => {
      void sendPing();
    }, ROUTE_DEBOUNCE_MS);

    const intervalId = window.setInterval(() => {
      void sendPing();
    }, HEARTBEAT_INTERVAL_MS);

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void sendPing();
      }
    }

    function handlePageHide() {
      try {
        const url = `${apiBaseUrl()}/v1/presence/leave`;
        const payload = JSON.stringify({ session_id: sessionId });
        if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
          navigator.sendBeacon(url, payload);
        }
      } catch {
        // Ignore unload errors
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      cancelled = true;
      window.clearTimeout(routeTimer);
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [pathname]);

  return null;
}

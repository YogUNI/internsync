"use client";

import { Wifi, WifiOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/**
 * Non-blocking PWA connectivity indicator (UX-17).
 * Surfaces when the browser loses network access and briefly confirms reconnect.
 */
export function OfflineBanner() {
  const [status, setStatus] = useState<"online" | "offline" | "reconnected">(
    "online",
  );
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    let reconnectTimer: number | undefined;

    const handleOffline = () => {
      wasOfflineRef.current = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      setStatus("offline");
    };

    const handleOnline = () => {
      if (!wasOfflineRef.current) return;
      wasOfflineRef.current = false;
      setStatus("reconnected");
      reconnectTimer = window.setTimeout(() => {
        setStatus("online");
      }, 3500);
    };

    const rafId = window.requestAnimationFrame(() => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        wasOfflineRef.current = true;
        setStatus("offline");
      }
    });

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  if (status === "online") return null;

  const isOffline = status === "offline";

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-banner"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 sm:bottom-6"
    >
      <div
        className={
          isOffline
            ? "pointer-events-auto inline-flex max-w-xl items-center gap-2.5 rounded-pill border border-warn/40 bg-warn-bg px-4 py-2.5 font-body text-xs font-semibold text-warn shadow-float sm:text-sm"
            : "pointer-events-auto inline-flex max-w-xl items-center gap-2.5 rounded-pill border border-ok/40 bg-ok-bg px-4 py-2.5 font-body text-xs font-semibold text-ok shadow-float sm:text-sm"
        }
      >
        {isOffline ? (
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
        ) : (
          <Wifi className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span>
          {isOffline
            ? "Koneksi internet terputus. Perubahan ke server akan tertunda sampai kamu tersambung lagi."
            : "Koneksi kembali tersambung."}
        </span>
      </div>
    </div>
  );
}

"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

const ROUTE_START_EVENT = "internsync:route-start";
const MIN_VISIBLE_MS = 280;
const FALLBACK_HIDE_MS = 3500;

/**
 * Programmatically signal a client-side route navigation (e.g. before router.push)
 * so the centered minimalist route transition loader appears immediately.
 */
export function triggerRouteTransition(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(ROUTE_START_EVENT));
}

/**
 * Clean, calm centered loading emblem shared by the global route transition overlay
 * and App Router loading.tsx streaming boundaries.
 */
export function CenteredLoadingEmblem({
  label = "Memuat halaman…",
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  const reduced = useReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      data-testid="centered-route-loader"
      className={
        compact
          ? "flex flex-col items-center gap-3 rounded-[24px] border border-line-strong/80 bg-white px-6 py-5 shadow-float"
          : "flex flex-col items-center gap-3.5 rounded-[28px] border border-line-strong/80 bg-white px-8 py-6 shadow-float"
      }
    >
      <div className="relative flex size-14 items-center justify-center">
        {/* Static subtle base track ring */}
        <svg
          viewBox="0 0 56 56"
          className="absolute inset-0 size-14"
          aria-hidden="true"
        >
          <circle
            cx="28"
            cy="28"
            r="24"
            fill="none"
            stroke="var(--line)"
            strokeWidth="2.5"
          />
        </svg>

        {/* Smooth orbiting dual-tone accent arc */}
        <motion.svg
          viewBox="0 0 56 56"
          className="absolute inset-0 size-14"
          aria-hidden="true"
          animate={reduced ? undefined : { rotate: 360 }}
          transition={
            reduced
              ? undefined
              : { duration: 1.05, repeat: Infinity, ease: "linear" }
          }
        >
          <circle
            cx="28"
            cy="28"
            r="24"
            fill="none"
            stroke="var(--action)"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeDasharray="48 112"
          />
          <circle
            cx="28"
            cy="28"
            r="24"
            fill="none"
            stroke="var(--sky)"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeDasharray="16 144"
            strokeDashoffset="-58"
          />
        </motion.svg>

        {/* Crisp brand mark gently breathing at center */}
        <motion.div
          animate={
            reduced ? undefined : { scale: [1, 1.05, 1], opacity: [0.92, 1, 0.92] }
          }
          transition={
            reduced
              ? undefined
              : { duration: 1.6, repeat: Infinity, ease: "easeInOut" }
          }
          className="relative flex size-9 items-center justify-center rounded-full bg-cloud"
        >
          <Image
            src="/images/brand/logo-mark.png"
            alt=""
            width={26}
            height={26}
            unoptimized
            priority
            className="size-6 object-contain"
          />
        </motion.div>
      </div>

      <span className="font-mono text-xs font-medium tracking-wide text-ink-muted">
        {label}
      </span>
    </div>
  );
}

/**
 * Lightweight global route transition indicator:
 * - Listens to internal anchor clicks & programmatic triggerRouteTransition()
 * - Shows a crisp centered minimalist loader with a smooth minimum display window
 * - Automatically dismisses when the new pathname commits (or after safe fallback timeout)
 */
export function RouteTransitionLoader() {
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(false);

  const startedAtRef = useRef<number>(0);
  const hideTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const prevPathnameRef = useRef<string>(pathname);

  const clearTimers = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (fallbackTimerRef.current) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const showLoader = useCallback(() => {
    clearTimers();
    startedAtRef.current = Date.now();
    setVisible(true);
    fallbackTimerRef.current = window.setTimeout(() => {
      setVisible(false);
    }, FALLBACK_HIDE_MS);
  }, [clearTimers]);

  // Dismiss smoothly once pathname changes
  useEffect(() => {
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;

    if (!visible) return;
    const elapsed = Date.now() - startedAtRef.current;
    const remaining = Math.max(0, MIN_VISIBLE_MS - elapsed);

    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      clearTimers();
      setVisible(false);
    }, remaining);
  }, [pathname, visible, clearTimers]);

  // Pre-warm the tiny logo mark so it renders on frame 1 of any route transition
  useEffect(() => {
    if (typeof window === "undefined") return;
    const preloader = new window.Image();
    preloader.src = "/images/brand/logo-mark.png";
  }, []);

  // Detect internal link clicks and programmatic navigation events
  useEffect(() => {
    function handleDocumentClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (
        anchor.target === "_blank" ||
        anchor.hasAttribute("download") ||
        anchor.getAttribute("rel")?.includes("external")
      ) {
        return;
      }

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:")) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.href);
        if (dest.origin !== window.location.origin) return;
        // Skip same-pathname hash scroll jumps
        if (
          dest.pathname === window.location.pathname &&
          dest.search === window.location.search
        ) {
          return;
        }
        showLoader();
      } catch {
        // Ignore malformed URLs
      }
    }

    function handleCustomStart() {
      showLoader();
    }

    document.addEventListener("click", handleDocumentClick, true);
    window.addEventListener(ROUTE_START_EVENT, handleCustomStart);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
      window.removeEventListener(ROUTE_START_EVENT, handleCustomStart);
      clearTimers();
    };
  }, [showLoader, clearTimers]);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          key="route-transition-backdrop"
          initial={reduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0 }}
          transition={
            reduced ? { duration: 0 } : { duration: 0.18, ease: "easeOut" }
          }
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-cloud/55 px-4"
        >
          <motion.div
            initial={
              reduced ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.94, y: 6 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              reduced ? { opacity: 0, scale: 1 } : { opacity: 0, scale: 0.96, y: -4 }
            }
            transition={
              reduced
                ? { duration: 0 }
                : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
            }
          >
            <CenteredLoadingEmblem />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

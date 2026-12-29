"use client";

import { ArrowLeft, ArrowRight, Check, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import {
  computeSpotlightLayout,
  consumePendingTourStart,
  hasCompletedTour,
  markTourCompleted,
  TOUR_START_EVENT,
  TOUR_STEPS,
  type RectLike,
  type SpotlightGeometry,
} from "@/lib/onboarding/tour";
import { cn } from "@/lib/utils";

const EASE_TOUR: [number, number, number, number] = [0.22, 1, 0.36, 1];
const DEFAULT_POPOVER_HEIGHT = 232;

function findVisibleTarget(selectors: readonly string[]): HTMLElement | null {
  if (typeof document === "undefined") return null;
  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    if (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      rect.width > 0 &&
      rect.height > 0
    ) {
      return el;
    }
  }
  return null;
}

export type SpotlightTourProps = {
  /** Only auto-launches on /beranda for signed-in users who have not seen the tour yet. */
  signedIn: boolean;
  /** Disables automatic timer launch (useful when testing manual triggers). */
  disableAutoStart?: boolean;
};

/**
 * Interactive 4-Step Spotlight Onboarding Tour ala Gojek / Shopee (MAT-26C / G1.3).
 * - SVG cutout mask in official --navy token + --sky focus ring around live UI anchors.
 * - Mandatory Lewati button on every step, Kembali/Lanjut, Esc + Arrow keys + Tab focus trap.
 * - Respects prefers-reduced-motion and auto-runs once for new signed-in students on /beranda.
 */
export function SpotlightTour({
  signedIn,
  disableAutoStart = false,
}: SpotlightTourProps) {
  const pathname = usePathname() || "/beranda";
  const reduced = useReducedMotion();
  const maskId = useId();
  const titleId = useId();
  const descId = useId();

  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [geometry, setGeometry] = useState<SpotlightGeometry>(() =>
    computeSpotlightLayout(null, { width: 1280, height: 720 }, DEFAULT_POPOVER_HEIGHT, "center"),
  );

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  const currentStep = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const measureCurrentStep = useCallback(
    (shouldScrollIntoView: boolean) => {
      if (typeof window === "undefined") return;
      const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
      const target = findVisibleTarget(step.selectors);

      if (target && shouldScrollIntoView && typeof target.scrollIntoView === "function") {
        const rect = target.getBoundingClientRect();
        const outside = rect.top < 72 || rect.bottom > window.innerHeight - 64;
        if (outside) {
          target.scrollIntoView({
            behavior: reduced ? "auto" : "smooth",
            block: "nearest",
          });
        }
      }

      const targetRect: RectLike | null = target
        ? (() => {
            const r = target.getBoundingClientRect();
            return {
              top: r.top,
              left: r.left,
              width: r.width,
              height: r.height,
            };
          })()
        : null;

      const isDesktop = window.innerWidth >= 1024;
      const placement = isDesktop ? step.desktopPlacement : step.mobilePlacement;
      const measuredHeight =
        dialogRef.current?.getBoundingClientRect().height || DEFAULT_POPOVER_HEIGHT;

      setGeometry(
        computeSpotlightLayout(
          targetRect,
          { width: window.innerWidth, height: window.innerHeight },
          measuredHeight,
          placement,
        ),
      );
    },
    [stepIndex, reduced],
  );

  const startTour = useCallback(() => {
    lastFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setStepIndex(0);
    setOpen(true);
  }, []);

  const closeTour = useCallback(() => {
    markTourCompleted();
    setOpen(false);
    const prev = lastFocusedRef.current;
    if (prev && document.contains(prev)) {
      window.setTimeout(() => prev.focus(), 0);
    }
  }, []);

  const handleNext = useCallback(() => {
    if (stepIndex >= TOUR_STEPS.length - 1) {
      closeTour();
      return;
    }
    setStepIndex((idx) => Math.min(TOUR_STEPS.length - 1, idx + 1));
  }, [stepIndex, closeTour]);

  const handlePrev = useCallback(() => {
    setStepIndex((idx) => Math.max(0, idx - 1));
  }, []);

  // Listen for manual replay triggers (Sidebar "Panduan alur" or /akun "Ulangi tur panduan")
  useEffect(() => {
    function onStartEvent() {
      startTour();
    }
    window.addEventListener(TOUR_START_EVENT, onStartEvent);
    return () => window.removeEventListener(TOUR_START_EVENT, onStartEvent);
  }, [startTour]);

  // Auto-launch once for new signed-in students on /beranda, or when pending replay arrives
  useEffect(() => {
    if (pathname !== "/beranda") return;

    if (consumePendingTourStart()) {
      const timer = window.setTimeout(() => startTour(), 220);
      return () => window.clearTimeout(timer);
    }

    if (disableAutoStart || !signedIn || hasCompletedTour()) return;

    const timer = window.setTimeout(() => {
      if (!hasCompletedTour()) {
        startTour();
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [pathname, signedIn, disableAutoStart, startTour]);

  // Re-measure target cutout whenever step opens, changes, resizes, or scrolls
  useEffect(() => {
    if (!open) return;

    const rafId = window.requestAnimationFrame(() => measureCurrentStep(true));
    const settleTimer = window.setTimeout(() => measureCurrentStep(false), 260);

    function handleViewportChange() {
      measureCurrentStep(false);
    }

    const scrollPane = document.querySelector<HTMLElement>(
      '[data-testid="workspace-scroll-pane"]',
    );

    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    scrollPane?.addEventListener("scroll", handleViewportChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
      scrollPane?.removeEventListener("scroll", handleViewportChange);
    };
  }, [open, stepIndex, measureCurrentStep]);

  // Focus management + Tab focus trap + Esc / Arrow keyboard controls
  useEffect(() => {
    if (!open) return;

    const focusTimer = window.setTimeout(() => {
      primaryBtnRef.current?.focus();
    }, 30);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeTour();
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNext();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        handlePrev();
        return;
      }
      if (event.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const firstEl = focusables[0];
        const lastEl = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === firstEl) {
          event.preventDefault();
          lastEl.focus();
        } else if (!event.shiftKey && document.activeElement === lastEl) {
          event.preventDefault();
          firstEl.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, closeTour, handleNext, handlePrev]);

  const cutout = geometry.cutout;

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="spotlight-tour-layer"
          data-testid="spotlight-tour-overlay"
          initial={reduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0 }}
          transition={reduced ? { duration: 0 } : { duration: 0.2, ease: EASE_TOUR }}
          className="fixed inset-0 z-50"
        >
          {/* Full-viewport SVG dim mask with smooth rounded cutout */}
          <svg
            aria-hidden="true"
            className="pointer-events-auto fixed inset-0 size-full"
          >
            <defs>
              <mask id={maskId}>
                <rect x="0" y="0" width="100%" height="100%" fill="white" />
                {cutout ? (
                  <rect
                    x={cutout.left}
                    y={cutout.top}
                    width={cutout.width}
                    height={cutout.height}
                    rx={18}
                    ry={18}
                    fill="black"
                  />
                ) : null}
              </mask>
            </defs>
            <rect
              x="0"
              y="0"
              width="100%"
              height="100%"
              fill="var(--navy)"
              fillOpacity={0.62}
              mask={`url(#${maskId})`}
            />
          </svg>

          {/* Crisp Sky highlight ring around the active UI element */}
          {cutout ? (
            <motion.div
              aria-hidden="true"
              data-testid="spotlight-cutout-ring"
              initial={false}
              animate={{
                top: cutout.top,
                left: cutout.left,
                width: cutout.width,
                height: cutout.height,
              }}
              transition={
                reduced ? { duration: 0 } : { duration: 0.26, ease: EASE_TOUR }
              }
              className="pointer-events-none fixed rounded-[18px] border-2 border-sky shadow-float"
            />
          ) : null}

          {/* Floating Editorial Spotlight Card */}
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            data-testid="spotlight-tour-dialog"
            initial={
              reduced
                ? { opacity: 1 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              top: geometry.popover.top,
              left: geometry.popover.left,
              width: geometry.popover.width,
            }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            transition={
              reduced ? { duration: 0 } : { duration: 0.24, ease: EASE_TOUR }
            }
            className="fixed overflow-hidden rounded-[22px] border border-line-strong bg-white shadow-float"
          >
            {/* Compact Deep Navy Accent Strip */}
            <div className="flex items-center justify-between gap-2 bg-navy px-4 py-1.5 text-white">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-full bg-navy-2 text-sky">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                </span>
                <span className="font-mono text-xs font-medium text-sky">
                  {currentStep.eyebrow}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <span
                  data-testid="spotlight-step-counter"
                  className="rounded-pill bg-navy-2 px-2.5 py-0.5 font-mono text-xs text-cloud"
                >
                  {stepIndex + 1} dari {TOUR_STEPS.length}
                </span>
                <button
                  type="button"
                  onClick={closeTour}
                  aria-label="Tutup panduan"
                  className="-mr-1.5 inline-flex size-11 items-center justify-center rounded-full text-cloud/80 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex flex-col gap-4 p-4 sm:p-5">
              <div>
                <h2
                  id={titleId}
                  className="font-head text-base font-bold leading-snug text-navy"
                >
                  {currentStep.title}
                </h2>
                <p
                  id={descId}
                  className="mt-1.5 font-body text-sm leading-relaxed text-ink-muted"
                >
                  {currentStep.body}
                </p>
              </div>

              {/* Progress Dots */}
              <div
                aria-hidden="true"
                className="flex items-center gap-1.5"
              >
                {TOUR_STEPS.map((step, idx) => (
                  <span
                    key={step.id}
                    className={cn(
                      "h-1.5 rounded-pill transition-all duration-200 motion-reduce:transition-none",
                      idx === stepIndex
                        ? "w-7 bg-action"
                        : idx < stepIndex
                          ? "w-2.5 bg-sky"
                          : "w-2.5 bg-line",
                    )}
                  />
                ))}
              </div>

              {/* Action Controls: Lewati + Kembali + Lanjut/Mulai */}
              <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  data-testid="spotlight-skip-btn"
                  onClick={closeTour}
                  className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-pill px-3 font-body text-xs font-semibold text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
                >
                  Lewati
                </button>

                <div className="flex shrink-0 items-center gap-2">
                  {!isFirst ? (
                    <button
                      type="button"
                      data-testid="spotlight-prev-btn"
                      onClick={handlePrev}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border border-line-strong bg-white px-3.5 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud"
                    >
                      <ArrowLeft className="size-3.5" aria-hidden="true" />
                      Kembali
                    </button>
                  ) : null}

                  <button
                    ref={primaryBtnRef}
                    type="button"
                    data-testid="spotlight-next-btn"
                    onClick={handleNext}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill bg-action px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover"
                  >
                    {isLast ? (
                      <>
                        <Check className="size-3.5" aria-hidden="true" />
                        Mulai sekarang
                      </>
                    ) : (
                      <>
                        Lanjut
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useState } from "react";

import { STORY_STAGES } from "@/lib/copy/landing";
import { cn } from "@/lib/utils";

const EASE_STAGE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const SHORT_TABS = [
  "01 Bedah syarat",
  "02 Cek kelayakan",
  "03 Peta persiapan",
  "04 Papan lamaran",
] as const;

/**
 * Clean, sculptural 4-stage interactive product showcase:
 * - Spring-gliding layoutId pill tabs
 * - Synchronized directional crossfade + micro-scale real-screenshot stage
 * - Sora weight contrast heading
 */
export function StoryScrollSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const reduced = useReducedMotion();
  const current = STORY_STAGES[activeIndex] ?? STORY_STAGES[0];
  const stepLabel = `0${activeIndex + 1} / 0${STORY_STAGES.length}`;

  const pillSpring = reduced
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 34 };

  return (
    <section
      id="cara-kerja"
      aria-labelledby="heading-cara-kerja"
      className="scroll-mt-24 bg-white py-14 sm:py-20"
    >
      <div className="mx-auto flex max-w-[1120px] flex-col gap-8 px-4 sm:px-8">
        <motion.div
          initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={
            reduced ? { duration: 0 } : { duration: 0.55, ease: EASE_STAGE }
          }
          className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center"
        >
          <h2
            id="heading-cara-kerja"
            className="text-balance font-head text-3xl leading-[1.15] tracking-tight text-navy sm:text-4xl"
          >
            <span className="font-bold">Empat langkah sederhana, </span>
            <span className="font-normal text-ink-muted">
              dari poster sampai hari kirim.
            </span>
          </h2>
          <p className="font-body text-base leading-relaxed text-ink-muted">
            Pilih tiap tahap di bawah untuk melihat tampilan asli aplikasi
            INTERNSYNC.
          </p>
        </motion.div>

        {/* Sculpted horizontal pill switcher with spring sliding active indicator */}
        <div
          role="tablist"
          aria-label="Tahap kerja INTERNSYNC"
          className="mx-auto flex max-w-full flex-wrap justify-center gap-1.5 rounded-2xl border border-line bg-cloud/70 p-1.5 sm:rounded-pill"
        >
          {STORY_STAGES.map((stage, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`story-stage-${stage.id}`}
                onClick={() => setActiveIndex(idx)}
                className={cn(
                  "relative min-h-11 rounded-pill px-4 font-body text-sm font-semibold transition-colors duration-200",
                  isActive
                    ? "text-white"
                    : "text-ink-muted hover:text-navy",
                )}
              >
                {isActive ? (
                  <motion.span
                    layoutId="story-active-tab-pill"
                    transition={pillSpring}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-pill bg-navy shadow-card"
                  />
                ) : null}
                <span className="relative z-10">
                  {SHORT_TABS[idx] ?? stage.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Sculpted asymmetric product showcase stage */}
        <div className="grid items-center gap-6 rounded-[28px] border border-line bg-cloud/55 p-5 sm:p-8 lg:grid-cols-12 lg:gap-8">
          <div className="flex flex-col gap-4 lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex w-fit items-center rounded-pill bg-white px-3 py-1 font-mono text-xs font-medium text-action shadow-card">
                internsync.app{current.routeLabel}
              </span>
              <span className="font-mono text-xs font-medium text-ink-muted">
                {stepLabel}
              </span>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={`copy-${current.id}`}
                initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 1 } : { opacity: 0, y: -8 }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { duration: 0.24, ease: EASE_STAGE }
                }
                className="flex flex-col gap-3"
              >
                <h3 className="font-head text-2xl font-semibold leading-snug text-navy">
                  {current.title}
                </h3>
                <p className="font-body text-sm leading-relaxed text-ink-muted sm:text-base">
                  {current.summary}
                </p>
                <p className="font-body text-sm leading-relaxed text-navy">
                  {current.detail}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="lg:col-span-8">
            <div className="overflow-hidden rounded-2xl border border-line-strong bg-white shadow-float">
              <div className="relative aspect-[16/10] w-full bg-white">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={current.id}
                    initial={
                      reduced
                        ? { opacity: 1 }
                        : { opacity: 0, scale: 0.985, y: 6 }
                    }
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={
                      reduced
                        ? { opacity: 1 }
                        : { opacity: 0, scale: 1.01, y: -6 }
                    }
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { duration: 0.28, ease: EASE_STAGE }
                    }
                    className="h-full w-full"
                  >
                    <Image
                      src={current.imageSrc}
                      alt={current.imageAlt}
                      width={1280}
                      height={800}
                      loading="eager"
                      className="h-full w-full object-cover object-top"
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
            <p
              data-testid="story-active-caption"
              className="mt-2.5 text-right font-body text-xs text-ink-muted"
            >
              {current.caption}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

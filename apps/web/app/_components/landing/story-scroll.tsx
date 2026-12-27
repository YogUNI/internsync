"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useState } from "react";

import { STORY_STAGES } from "@/lib/copy/landing";
import { cn } from "@/lib/utils";

const SHORT_TABS = [
  "01 Bedah syarat",
  "02 Cek kelayakan",
  "03 Peta persiapan",
  "04 Papan lamaran",
] as const;

/**
 * Clean, sculptural 4-stage interactive product showcase:
 * horizontal segmented pill tabs above ONE focused real-screenshot stage.
 */
export function StoryScrollSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const reduced = useReducedMotion();
  const current = STORY_STAGES[activeIndex] ?? STORY_STAGES[0];

  return (
    <section
      id="cara-kerja"
      aria-labelledby="heading-cara-kerja"
      className="bg-white py-14 sm:py-20"
    >
      <div className="mx-auto flex max-w-[1120px] flex-col gap-8 px-4 sm:px-8">
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
          <h2
            id="heading-cara-kerja"
            className="text-balance font-head text-3xl leading-[1.15] tracking-tight text-navy sm:text-4xl"
          >
            Empat langkah sederhana, dari poster sampai hari kirim.
          </h2>
          <p className="font-body text-base leading-relaxed text-ink-muted">
            Pilih tiap tahap di bawah untuk melihat tampilan asli aplikasi
            INTERNSYNC.
          </p>
        </div>

        {/* Sculpted horizontal pill switcher */}
        <div
          role="tablist"
          aria-label="Tahap kerja INTERNSYNC"
          className="mx-auto flex max-w-full flex-wrap justify-center gap-2 rounded-2xl border border-line bg-cloud/70 p-1.5 sm:rounded-pill"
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
                  "min-h-11 rounded-pill px-4 font-body text-sm font-semibold transition-all",
                  isActive
                    ? "bg-navy text-white shadow-card"
                    : "text-ink-muted hover:text-navy",
                )}
              >
                {SHORT_TABS[idx] ?? stage.title}
              </button>
            );
          })}
        </div>

        {/* Sculpted asymmetric product showcase stage */}
        <div className="grid items-center gap-6 rounded-[28px] border border-line bg-cloud/55 p-5 sm:p-8 lg:grid-cols-12 lg:gap-8">
          <div className="flex flex-col gap-4 lg:col-span-4">
            <span className="inline-flex w-fit items-center rounded-pill bg-white px-3 py-1 font-mono text-xs font-medium text-action shadow-card">
              internsync.app{current.routeLabel}
            </span>
            <h3 className="font-head text-2xl leading-snug text-navy">
              {current.title}
            </h3>
            <p className="font-body text-sm leading-relaxed text-ink-muted sm:text-base">
              {current.summary}
            </p>
            <p className="font-body text-sm leading-relaxed text-navy">
              {current.detail}
            </p>
          </div>

          <div className="lg:col-span-8">
            <div className="overflow-hidden rounded-2xl border border-line-strong bg-white shadow-float">
              <div className="relative aspect-[16/10] w-full bg-white">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={current.id}
                    initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? { opacity: 1 } : { opacity: 0, y: -8 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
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

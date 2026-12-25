"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { STORY_STAGES } from "@/lib/copy/landing";
import { cn } from "@/lib/utils";

const SVG_MILESTONES = [
  { x: 40, label: "Hari ini", date: "25 Des", tone: "active" },
  { x: 245, label: "Susun portofolio", date: "8 Jan", tone: "normal" },
  { x: 455, label: "Rapikan CV", date: "11 Jan", tone: "normal" },
  { x: 665, label: "Kirim lamaran", date: "18 Jan", tone: "normal" },
  { x: 860, label: "Tenggat", date: "20 Jan", tone: "deadline" },
] as const;

/**
 * Visual-first scroll storytelling: concise 1-sentence stages with document gutter
 * numbers paired with 4 REAL app screenshots and a scroll-drawn SVG route track.
 */
export function StoryScrollSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const reduced = useReducedMotion();
  const stepRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-stage-index"));
            if (!Number.isNaN(idx)) {
              setActiveIndex(idx);
            }
          }
        }
      },
      { rootMargin: "-30% 0px -45% 0px", threshold: 0.1 },
    );

    for (const el of stepRefs.current) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const current = STORY_STAGES[activeIndex] ?? STORY_STAGES[0];

  return (
    <section
      id="cara-kerja"
      aria-labelledby="heading-cara-kerja"
      className="border-t border-line bg-white py-20 sm:py-28"
    >
      <div className="mx-auto flex max-w-[1200px] flex-col gap-12 px-4 sm:px-8 lg:px-10">
        <div className="max-w-xl">
          <h2
            id="heading-cara-kerja"
            className="text-balance font-head text-3xl leading-[1.14] text-navy sm:text-[2.5rem]"
          >
            Empat layar nyata, dari teks sampai hari kirim.
          </h2>
        </div>

        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left: Concise gutter-numbered stages (4 columns so screenshots dominate) */}
          <div className="flex flex-col lg:col-span-4">
            {STORY_STAGES.map((stage, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={stage.id}
                  ref={(el) => {
                    stepRefs.current[idx] = el;
                  }}
                  type="button"
                  data-stage-index={idx}
                  data-testid={`story-stage-${stage.id}`}
                  aria-pressed={isActive}
                  onClick={() => setActiveIndex(idx)}
                  className={cn(
                    "group grid min-h-11 grid-cols-[2.75rem_1fr] gap-3 border-t border-line py-5 text-left transition-colors last:border-b sm:py-7",
                    isActive ? "bg-cloud/50" : "hover:bg-cloud/25",
                  )}
                >
                  <span
                    className={cn(
                      "pl-2 font-mono text-2xl leading-none font-normal transition-colors",
                      isActive
                        ? "text-action"
                        : "text-ink-muted group-hover:text-navy",
                    )}
                  >
                    {stage.number}
                  </span>

                  <div className="flex flex-col gap-1.5 pr-3">
                    <span className="font-mono text-xs text-ink-muted">
                      {stage.routeLabel}
                    </span>
                    <h3
                      className={cn(
                        "font-head text-lg leading-snug transition-colors",
                        isActive ? "text-navy" : "text-ink-muted",
                      )}
                    >
                      {stage.title}
                    </h3>
                    <p className="font-body text-sm leading-relaxed text-ink-muted">
                      {stage.summary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Dominant 8-column sticky showcase of REAL screenshots */}
          <div className="lg:sticky lg:top-24 lg:col-span-8">
            <div className="relative rounded-lg border border-line-strong bg-cloud p-2.5 shadow-card sm:p-4">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2 -right-2 hidden size-3.5 border-t-2 border-r-2 border-action sm:block"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2 -left-2 hidden size-3.5 border-b-2 border-l-2 border-action sm:block"
              />

              <div className="mb-2.5 flex items-center justify-between gap-3 px-1">
                <span className="inline-flex items-center gap-2 font-mono text-xs text-navy">
                  <span className="rounded-sm bg-navy px-2 py-0.5 text-sky">
                    {current.number}
                  </span>
                  <span>internsync.app{current.routeLabel}</span>
                </span>
                <span className="font-mono text-xs text-ink-muted">
                  Tangkapan layar asli
                </span>
              </div>

              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-md border border-line bg-white">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={current.id}
                    initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? { opacity: 1 } : { opacity: 0, y: -6 }}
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
                      className="h-full w-full object-cover object-top"
                    />
                  </motion.div>
                </AnimatePresence>
              </div>

              <p
                data-testid="story-active-caption"
                className="mt-2.5 px-1 font-body text-xs text-ink-muted"
              >
                {current.caption}
              </p>
            </div>
          </div>
        </div>

        {/* Scroll-drawn SVG deadline route signature */}
        <div className="rounded-lg border border-line bg-cloud/55 p-5 sm:p-7">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-head text-base text-navy sm:text-lg">
              Jalur mundur otomatis dari tanggal tenggat
            </h3>
            <span className="font-mono text-xs text-ink-muted">
              Contoh tenggat 20 Jan 2027 · Pengingat H-7, H-3, H-1
            </span>
          </div>

          <div
            className="overflow-x-auto pb-1"
            tabIndex={0}
            aria-label="Diagram jalur tenggat SVG"
          >
            <svg
              viewBox="0 0 920 112"
              className="h-auto w-full min-w-[640px]"
              role="img"
              aria-label="Garis jalur tenggat dari 25 Des menuju Susun portofolio 8 Jan, Rapikan CV 11 Jan, Kirim lamaran 18 Jan, dan Tenggat 20 Jan"
            >
              <line
                x1="40"
                y1="44"
                x2="860"
                y2="44"
                stroke="var(--line-strong)"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <motion.path
                d="M 40 44 L 860 44"
                fill="none"
                stroke="var(--blue)"
                strokeWidth="3.5"
                strokeLinecap="round"
                initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { duration: 1.0, ease: [0.22, 1, 0.36, 1] }
                }
              />

              {SVG_MILESTONES.map((m, idx) => (
                <g key={m.label}>
                  {m.tone === "deadline" ? (
                    <path
                      d={`M ${m.x} 44 L ${m.x} 16 L ${m.x + 22} 23 L ${m.x} 30`}
                      fill="var(--warn)"
                      stroke="var(--warn)"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                  ) : null}

                  <motion.circle
                    cx={m.x}
                    cy={44}
                    r={m.tone === "active" ? 9 : 7}
                    fill={
                      m.tone === "active"
                        ? "var(--blue)"
                        : m.tone === "deadline"
                          ? "var(--warn)"
                          : "var(--white)"
                    }
                    stroke={
                      m.tone === "deadline" ? "var(--warn)" : "var(--navy)"
                    }
                    strokeWidth="2.5"
                    initial={reduced ? { scale: 1 } : { scale: 0 }}
                    whileInView={{ scale: 1 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { duration: 0.25, delay: 0.15 + idx * 0.15 }
                    }
                  />

                  <text
                    x={m.x}
                    y={76}
                    textAnchor={
                      idx === 0
                        ? "start"
                        : idx === SVG_MILESTONES.length - 1
                          ? "end"
                          : "middle"
                    }
                    fill="var(--navy)"
                    className="font-body text-xs font-semibold"
                  >
                    {m.label}
                  </text>
                  <text
                    x={m.x}
                    y={96}
                    textAnchor={
                      idx === 0
                        ? "start"
                        : idx === SVG_MILESTONES.length - 1
                          ? "end"
                          : "middle"
                    }
                    fill="var(--ink-muted)"
                    className="font-mono text-xs"
                  >
                    {m.date}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}

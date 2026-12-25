"use client";

import { motion, useReducedMotion } from "motion/react";
import { ArrowDown, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { StatusChip } from "@/components/domain/status-chip";

const EXTRACTED_CHIPS = [
  {
    id: "sem",
    label: "Minimal semester",
    value: "Semester 5",
    quote: "min. semester 5",
    delay: 0.55,
  },
  {
    id: "gpa",
    label: "IPK minimal",
    value: "3,00 / 4,00",
    quote: "IPK 3,00",
    delay: 0.9,
  },
  {
    id: "due",
    label: "Batas akhir",
    value: "20 Jan 2027",
    quote: "20 Januari 2027",
    delay: 1.25,
  },
] as const;

function SweptHighlight({
  children,
  delay,
  runId,
  reduced,
}: {
  children: string;
  delay: number;
  runId: number;
  reduced: boolean | null;
}) {
  return (
    <span className="relative inline-block px-1 font-medium text-navy">
      <motion.span
        key={`hl-${runId}-${delay}`}
        aria-hidden="true"
        initial={reduced ? { scaleX: 1 } : { scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={
          reduced
            ? { duration: 0 }
            : { duration: 0.4, ease: [0.22, 1, 0.36, 1], delay }
        }
        style={{ originX: 0 }}
        className="absolute inset-0 -z-0 rounded-sm bg-hl-strong"
      />
      <span className="relative z-10">{children}</span>
    </span>
  );
}

/**
 * Full-bleed Deep Navy hero featuring:
 * - 56-64px Sora display headline with a 400ms Sky highlighter sweep on "syaratnya."
 * - Live dissection animation where highlights sweep a ruled-paper posting and requirement chips fly out.
 */
export function HeroDissectionStage() {
  const reduced = useReducedMotion();
  const [runId, setRunId] = useState(0);

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-24 pb-24 sm:px-8 sm:pt-28 sm:pb-32 lg:px-10 lg:pt-32 lg:pb-36">
      <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-10">
        {/* Left: Bold typographic headline */}
        <div className="flex flex-col gap-5 lg:col-span-6">
          <h1 className="text-balance font-head text-4xl leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
            Tempel lowongan, kami bacakan{" "}
            <span className="relative inline-block px-1.5 pb-0.5 text-navy">
              <motion.span
                aria-hidden="true"
                initial={reduced ? { scaleX: 1 } : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { duration: 0.4, ease: [0.22, 1, 0.36, 1], delay: 0.15 }
                }
                style={{ originX: 0 }}
                className="absolute inset-x-0 bottom-0 top-1 -z-0 rounded-sm bg-sky"
              />
              <span className="relative z-10">syaratnya.</span>
            </span>
          </h1>

          <p className="max-w-lg font-body text-base leading-relaxed text-white/80 sm:text-lg">
            Setiap syarat, tenggat, dan dokumen diurai dengan kutipan asli,
            dicek oleh aturan pasti, lalu disusun jadi daftar kerjamu.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="#tempel-lowongan"
              className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover active:scale-[0.98]"
            >
              Baca lowongan
              <ArrowDown className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="#cara-kerja"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/25 px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              Lihat cara kerjanya
            </Link>
          </div>
        </div>

        {/* Right: Live Dissection Stage with ruled document + flying chips */}
        <div className="relative lg:col-span-6">
          {/* Registration corner ticks */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2.5 -left-2.5 hidden size-4 border-t-2 border-l-2 border-sky/60 sm:block"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-2.5 -bottom-2.5 hidden size-4 border-r-2 border-b-2 border-sky/60 sm:block"
          />

          <div
            data-testid="hero-dissection-stage"
            className="rounded-lg border border-white/15 bg-navy-2/90 p-4 shadow-float sm:p-5"
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <span className="font-mono text-xs text-sky">
                Contoh pembedahan · PR Intern
              </span>
              <button
                type="button"
                onClick={() => setRunId((n) => n + 1)}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm px-2.5 font-mono text-xs text-white/85 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Putar ulang
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-[1.15fr_0.85fr] sm:items-center">
              {/* Ruled-paper document snippet */}
              <div className="paper-ruled rounded-md border border-line bg-white p-4 text-navy shadow-card">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-medium text-ink-muted">
                    Teks lowongan
                  </span>
                  <StatusChip tone="ok">3 kutipan</StatusChip>
                </div>
                <p className="font-body text-xs leading-8 text-ink sm:text-sm sm:leading-8">
                  PT Contoh Media Nusantara membuka posisi PR Intern (Hybrid).
                  Terbuka untuk mahasiswa aktif{" "}
                  <SweptHighlight delay={0.35} runId={runId} reduced={reduced}>
                    min. semester 5
                  </SweptHighlight>{" "}
                  dengan{" "}
                  <SweptHighlight delay={0.7} runId={runId} reduced={reduced}>
                    IPK 3,00
                  </SweptHighlight>{" "}
                  dan portofolio tulisan. Ditutup{" "}
                  <SweptHighlight delay={1.05} runId={runId} reduced={reduced}>
                    20 Januari 2027
                  </SweptHighlight>
                  .
                </p>
              </div>

              {/* Flying extracted requirement chips */}
              <div className="flex flex-col gap-2.5">
                {EXTRACTED_CHIPS.map((chip) => (
                  <motion.div
                    key={`${chip.id}-${runId}`}
                    initial={
                      reduced
                        ? { opacity: 1, x: 0 }
                        : { opacity: 0, x: -18 }
                    }
                    animate={{ opacity: 1, x: 0 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : {
                            duration: 0.38,
                            ease: [0.22, 1, 0.36, 1],
                            delay: chip.delay,
                          }
                    }
                    className="rounded-md border border-white/15 bg-white px-3.5 py-2.5 text-navy shadow-card"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-body text-xs text-ink-muted">
                        {chip.label}
                      </span>
                      <span className="font-mono text-xs text-ok">bukti</span>
                    </div>
                    <p className="mt-0.5 font-head text-sm text-navy">
                      {chip.value}
                    </p>
                    <p className="mt-1 w-fit rounded-sm bg-hl px-1.5 py-0.5 font-mono text-xs text-navy">
                      “{chip.quote}”
                    </p>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

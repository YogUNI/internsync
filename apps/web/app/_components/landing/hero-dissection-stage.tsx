"use client";

import { motion, useReducedMotion } from "motion/react";
import { ArrowDown, CheckCircle2, RotateCcw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Mascot } from "@/components/brand/mascot";
import { Button } from "@/components/ui/button";

const FLOATING_CHIPS = [
  { id: "sem", label: "Semester", value: "Min. 5", quote: "min smt 5 ke atas", delay: 0.3 },
  { id: "gpa", label: "IPK", value: "3,00", quote: "IPK min 3,00/4,00", delay: 0.52 },
  { id: "due", label: "Tenggat", value: "20 Jan 2027", quote: "sebelum 20 Jan 2027", delay: 0.74 },
] as const;

/**
 * Energetic, uncluttered Deep Navy hero:
 * - Crisp Sora headline + Sky highlighter sweep on "syaratnya."
 * - Playful transparent robot mascot (holding-document) floating freely without stiff borders
 * - Live proof cards animating right beside the mascot
 */
export function HeroDissectionStage() {
  const reduced = useReducedMotion();
  const [runId, setRunId] = useState(0);

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-24 pb-20 sm:px-8 sm:pt-28 sm:pb-24 lg:px-10">
      <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Left: Crisp typographic headline */}
        <div className="flex flex-col gap-5 lg:col-span-6">
          <p className="inline-flex w-fit items-center gap-2 rounded-pill border border-white/15 bg-navy-2 px-3.5 py-1.5 font-body text-xs font-medium text-sky">
            <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
            Pendamping kesiapan magang mahasiswa Indonesia
          </p>

          <h1 className="text-balance font-head text-4xl leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.25rem]">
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
                className="absolute inset-x-0 top-1 bottom-0 -z-0 rounded-sm bg-sky"
              />
              <span className="relative z-10">syaratnya.</span>
            </span>
          </h1>

          <p className="max-w-lg font-body text-base leading-relaxed text-cloud sm:text-lg">
            Syarat, tenggat, dan dokumen diurai dengan kutipan asli, dicek oleh
            kode pasti tanpa tebakan AI, lalu disusun jadi peta persiapanmu.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button asChild variant="primary" size="lg">
              <Link href="#tempel-lowongan">
                Coba bedah lowongan
                <ArrowDown className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
            >
              <Link href="#cara-kerja">Lihat cara kerjanya</Link>
            </Button>
          </div>
        </div>

        {/* Right: Playful free-floating mascot + live animated proof cards */}
        <div
          data-testid="hero-dissection-stage"
          className="relative flex flex-col items-center lg:col-span-6"
        >
          <div className="relative w-full max-w-lg">
            {/* Soft sky highlight halo behind mascot */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-4 left-1/2 size-56 -translate-x-1/2 rounded-pill bg-blue/20 blur-2xl sm:size-64"
            />

            <div className="relative grid items-center gap-4 sm:grid-cols-[210px_1fr]">
              {/* Playful transparent mascot breaking free without a box */}
              <motion.div
                initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
                }
                className="relative mx-auto flex flex-col items-center"
              >
                <Mascot
                  pose="holding-document"
                  alt="Maskot INTERNSYNC memegang papan daftar syarat magang yang sudah tercentang"
                  size={230}
                  priority
                  className="w-44 sm:w-56"
                />
              </motion.div>

              {/* Animated proof cards beside the mascot */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs text-sky">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    Contoh hasil bedah
                  </span>
                  <button
                    type="button"
                    onClick={() => setRunId((n) => n + 1)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-pill border border-white/20 bg-navy-2 px-3 font-mono text-xs text-white transition-colors hover:bg-white/10"
                  >
                    <RotateCcw className="size-3.5 text-sky" aria-hidden="true" />
                    Putar ulang
                  </button>
                </div>

                {FLOATING_CHIPS.map((chip) => (
                  <motion.div
                    key={`${chip.id}-${runId}`}
                    initial={reduced ? { opacity: 1, x: 0 } : { opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : {
                            duration: 0.34,
                            ease: [0.22, 1, 0.36, 1],
                            delay: chip.delay,
                          }
                    }
                    className="flex items-center justify-between gap-3 rounded-md border border-white/15 bg-white px-3.5 py-2.5 text-navy shadow-float"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-ink-muted">
                        {chip.label}
                      </p>
                      <p className="font-head text-sm text-navy sm:text-base">
                        {chip.value}
                      </p>
                    </div>
                    <span className="truncate rounded-sm bg-hl px-2 py-0.5 font-mono text-xs text-navy">
                      “{chip.quote}”
                    </span>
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

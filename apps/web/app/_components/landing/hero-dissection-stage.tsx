"use client";

import { motion, useReducedMotion } from "motion/react";
import { ArrowDown, RotateCcw } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

const FLOATING_CHIPS = [
  { id: "sem", label: "Semester", value: "Min. 5", delay: 0.45 },
  { id: "gpa", label: "IPK", value: "3,00", delay: 0.72 },
  { id: "due", label: "Tenggat", value: "20 Jan 2027", delay: 0.98 },
] as const;

/**
 * Full-bleed Deep Navy hero featuring:
 * - 56px Sora headline with 400ms Sky highlighter sweep on "syaratnya."
 * - Large bespoke 3D matte owl mascot centerpiece actively highlighting a posting sheet
 * - 3 proof chips gliding into place along the bottom edge + replay button
 */
export function HeroDissectionStage() {
  const reduced = useReducedMotion();
  const [runId, setRunId] = useState(0);

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-24 pb-24 sm:px-8 sm:pt-28 sm:pb-32 lg:px-10 lg:pt-28 lg:pb-36">
      <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-8">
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

          <p className="max-w-md font-body text-base leading-relaxed text-white/80 sm:text-lg">
            Syarat, tenggat, dan dokumen diurai dengan kutipan asli, dicek oleh
            kode pasti, lalu disusun jadi daftar kerjamu.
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

        {/* Right: Bespoke 3D Matte Owl Mascot Centerpiece + Gliding Proof Chips */}
        <div
          data-testid="hero-dissection-stage"
          className="relative flex flex-col gap-3 lg:col-span-6"
        >
          {/* Architectural registration corner ticks */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2.5 -left-2.5 hidden size-4 border-t-2 border-l-2 border-sky/60 sm:block"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-2.5 -bottom-2.5 hidden size-4 border-r-2 border-b-2 border-sky/60 sm:block"
          />

          <div className="relative overflow-hidden rounded-lg border border-white/15 bg-navy shadow-float">
            <Image
              src="/images/mascot/hero-owl-dissect.jpg"
              alt="Maskot burung hantu INTERNSYNC berkacamata biru muda menyorot syarat lowongan di lembar dokumen memakai stabilo"
              width={1200}
              height={900}
              priority
              className="aspect-[4/3] w-full object-cover"
            />

            <button
              type="button"
              onClick={() => setRunId((n) => n + 1)}
              className="absolute top-3 right-3 inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border border-white/20 bg-navy/85 px-3 font-mono text-xs text-white transition-colors hover:bg-navy"
            >
              <RotateCcw className="size-3.5 text-sky" aria-hidden="true" />
              Putar ulang
            </button>
          </div>

          {/* 3 Proof Chips gliding into place beneath the owl */}
          <div className="grid grid-cols-3 gap-2.5">
            {FLOATING_CHIPS.map((chip) => (
              <motion.div
                key={`${chip.id}-${runId}`}
                initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : {
                        duration: 0.36,
                        ease: [0.22, 1, 0.36, 1],
                        delay: chip.delay,
                      }
                }
                className="rounded-md border border-white/15 bg-white px-3 py-2.5 text-navy shadow-card"
              >
                <p className="font-mono text-xs text-ink-muted">{chip.label}</p>
                <p className="mt-0.5 font-head text-sm text-navy sm:text-base">
                  {chip.value}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

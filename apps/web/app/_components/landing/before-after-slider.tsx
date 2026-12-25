"use client";

import { MoveHorizontal } from "lucide-react";
import { useState } from "react";

import { StatusChip } from "@/components/domain/status-chip";
import {
  AFTER_DISSECTED_ROWS,
  BEFORE_CAPTION_LINES,
} from "@/lib/copy/landing";
import { cn } from "@/lib/utils";

/**
 * Interactive Before/After comparison: chaotic Instagram-style internship caption
 * on the left vs structured, evidence-backed INTERNSYNC sheet on the right.
 * Accessible via range slider + quick-snap buttons.
 */
export function BeforeAfterSlider() {
  const [split, setSplit] = useState(48);

  return (
    <section
      aria-labelledby="heading-sebelum-sesudah"
      className="bg-cloud py-16 sm:py-24"
    >
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 sm:px-8 lg:px-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <h2
              id="heading-sebelum-sesudah"
              className="text-balance font-head text-3xl leading-[1.15] text-navy sm:text-[2.5rem]"
            >
              Dari caption berantakan ke lembar syarat yang rapi.
            </h2>
            <p className="mt-3 font-body text-base leading-relaxed text-ink-muted">
              Geser pembatas di bawah untuk membandingkan teks lowongan mentah
              dengan hasil pembedahan yang siap dicek.
            </p>
          </div>

          <div
            className="flex items-center gap-2"
            role="group"
            aria-label="Pilihan tampilan cepat"
          >
            <button
              type="button"
              onClick={() => setSplit(85)}
              className={cn(
                "min-h-11 rounded-sm border px-3.5 font-body text-xs font-semibold transition-colors",
                split >= 70
                  ? "border-action bg-action text-white"
                  : "border-line-strong bg-white text-navy hover:bg-cloud",
              )}
            >
              Teks mentah
            </button>
            <button
              type="button"
              onClick={() => setSplit(15)}
              className={cn(
                "min-h-11 rounded-sm border px-3.5 font-body text-xs font-semibold transition-colors",
                split <= 30
                  ? "border-action bg-action text-white"
                  : "border-line-strong bg-white text-navy hover:bg-cloud",
              )}
            >
              Hasil bedah
            </button>
          </div>
        </div>

        {/* Comparison stage */}
        <div
          data-testid="before-after-stage"
          className="relative overflow-hidden rounded-lg border border-line-strong bg-white shadow-card"
        >
          {/* Base Layer (Right / After: Dissected INTERNSYNC sheet) */}
          <div className="paper-ruled min-h-[370px] bg-white p-5 sm:min-h-[340px] sm:p-8">
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-3">
              <span className="font-mono text-xs font-medium text-action">
                Sesudah · Lembar bedah INTERNSYNC (Contoh)
              </span>
              <StatusChip tone="ok">Terverifikasi kutipan</StatusChip>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {AFTER_DISSECTED_ROWS.map((row) => (
                <div
                  key={row.label}
                  className={cn(
                    "flex flex-col gap-1.5 rounded-md border p-3.5",
                    row.quote === null
                      ? "border-dashed border-line-strong bg-cloud/50"
                      : "border-line bg-white",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-body text-xs text-ink-muted">
                      {row.label}
                    </span>
                    <StatusChip tone={row.tone}>{row.status}</StatusChip>
                  </div>
                  <p className="font-head text-sm text-navy">{row.value}</p>
                  {row.quote ? (
                    <p className="w-fit rounded-sm bg-hl px-2 py-0.5 font-mono text-xs text-navy">
                      “{row.quote}”
                    </p>
                  ) : (
                    <p className="font-body text-xs text-ink-muted">
                      Tidak ada di caption. Tidak ditebak.
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Overlay Layer (Left / Before: Raw chaotic caption, clipped by split %) */}
          <div
            aria-hidden="true"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
            className="pointer-events-none absolute inset-0 bg-navy p-5 text-white sm:p-8"
          >
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/15 pb-3">
              <span className="font-mono text-xs text-sky">
                Sebelum · Caption lowongan mentah (Contoh)
              </span>
              <span className="rounded-pill border border-white/20 px-2.5 py-0.5 font-mono text-xs text-white/80">
                Belum terstruktur
              </span>
            </div>

            <div className="max-w-xl space-y-2.5 font-mono text-xs leading-relaxed text-white/85 sm:text-sm">
              {BEFORE_CAPTION_LINES.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </div>

          {/* Divider line + tactile handle */}
          <div
            aria-hidden="true"
            style={{ left: `${split}%` }}
            className="pointer-events-none absolute inset-y-0 z-20 -ml-px w-0.5 bg-sky"
          >
            <div className="absolute top-1/2 left-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-pill border-2 border-navy bg-sky text-navy shadow-float">
              <MoveHorizontal className="size-5" aria-hidden="true" />
            </div>
          </div>

          {/* Full-surface accessible range input */}
          <input
            type="range"
            min={8}
            max={92}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            aria-label="Geser perbandingan teks lowongan mentah dan hasil lembar bedah"
            data-testid="before-after-range"
            className="absolute inset-0 z-30 h-full w-full cursor-ew-resize opacity-0"
          />
        </div>

        <div className="flex items-center justify-between font-mono text-xs text-ink-muted">
          <span>Geser kiri/kanan atau pakai tombol panah keyboard</span>
          <span data-testid="before-after-value">{split}% teks mentah</span>
        </div>
      </div>
    </section>
  );
}

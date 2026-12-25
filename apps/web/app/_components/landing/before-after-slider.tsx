"use client";

import { MoveHorizontal } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { StatusChip } from "@/components/domain/status-chip";
import { AFTER_DISSECTED_ROWS } from "@/lib/copy/landing";
import { cn } from "@/lib/utils";

/**
 * Interactive Visual Before/After comparison:
 * Left = 3D matte chaos scene (owl buried in flying IG flyers)
 * Right = calm, ruled-paper dissected INTERNSYNC sheet with verified quotes.
 */
export function BeforeAfterSlider() {
  const [split, setSplit] = useState(50);

  return (
    <section
      aria-labelledby="heading-sebelum-sesudah"
      className="bg-cloud py-16 sm:py-24"
    >
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 sm:px-8 lg:px-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <h2
              id="heading-sebelum-sesudah"
              className="text-balance font-head text-3xl leading-[1.15] text-navy sm:text-[2.5rem]"
            >
              Dari feed berantakan ke lembar syarat yang rapi.
            </h2>
            <p className="mt-2.5 font-body text-base text-ink-muted">
              Geser pembatas di bawah untuk melihat perubahannya.
            </p>
          </div>

          <div
            className="flex items-center gap-2"
            role="group"
            aria-label="Pilihan tampilan cepat"
          >
            <button
              type="button"
              onClick={() => setSplit(86)}
              className={cn(
                "min-h-11 rounded-sm border px-3.5 font-body text-xs font-semibold transition-colors",
                split >= 70
                  ? "border-action bg-action text-white"
                  : "border-line-strong bg-white text-navy hover:bg-cloud",
              )}
            >
              Sebelum
            </button>
            <button
              type="button"
              onClick={() => setSplit(14)}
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
          <div className="paper-ruled min-h-[380px] bg-white p-5 sm:min-h-[420px] sm:p-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <span className="font-mono text-xs font-medium text-action">
                Sesudah · Lembar bedah (Contoh)
              </span>
              <StatusChip tone="ok">Terverifikasi kutipan</StatusChip>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              {AFTER_DISSECTED_ROWS.map((row) => (
                <div
                  key={row.label}
                  className={cn(
                    "flex flex-col gap-1.5 rounded-md border p-4",
                    row.quote === null
                      ? "border-dashed border-line-strong bg-cloud/55"
                      : "border-line bg-white shadow-card",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-body text-xs text-ink-muted">
                      {row.label}
                    </span>
                    <StatusChip tone={row.tone}>{row.status}</StatusChip>
                  </div>
                  <p className="font-head text-sm text-navy sm:text-base">
                    {row.value}
                  </p>
                  {row.quote ? (
                    <p className="w-fit rounded-sm bg-hl px-2 py-0.5 font-mono text-xs text-navy">
                      “{row.quote}”
                    </p>
                  ) : (
                    <p className="font-body text-xs text-ink-muted">
                      Tidak ada di sumber. Tidak ditebak.
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Overlay Layer (Left / Before: Full-bleed 3D owl overwhelmed by flying IG flyers) */}
          <div
            aria-hidden="true"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
            className="pointer-events-none absolute inset-0 bg-navy"
          >
            <Image
              src="/images/mascot/before-chaos.jpg"
              alt=""
              fill
              sizes="(max-width: 1200px) 100vw, 1200px"
              className="object-cover object-center"
            />
            <div className="absolute top-4 left-4 rounded-sm border border-white/20 bg-navy/90 px-3 py-1.5 font-mono text-xs text-sky">
              Sebelum · Lowongan berceceran di feed & grup
            </div>
            <div className="absolute right-4 bottom-4 left-4 max-w-md rounded-sm border border-white/15 bg-navy/90 px-3.5 py-2.5 font-mono text-xs text-white">
              “min smt 5, IPK 3.00, CV+portofolio sebelum 20 Jan…”, sering
              kelewatan saat dibaca sekilas.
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

          {/* Accessible range input */}
          <input
            type="range"
            min={8}
            max={92}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            aria-label="Geser perbandingan tampilan sebelum dan sesudah dibedah"
            data-testid="before-after-range"
            className="absolute inset-0 z-30 h-full w-full cursor-ew-resize opacity-0"
          />
        </div>

        <div className="flex items-center justify-between font-mono text-xs text-ink-muted">
          <span>Geser kiri/kanan atau pakai panah keyboard</span>
          <span data-testid="before-after-value">{split}% sebelum</span>
        </div>
      </div>
    </section>
  );
}

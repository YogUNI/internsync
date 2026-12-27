"use client";

import { MoveHorizontal } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { Mascot } from "@/components/brand/mascot";
import { StatusChip } from "@/components/domain/status-chip";
import { AFTER_DISSECTED_ROWS } from "@/lib/copy/landing";
import { cn } from "@/lib/utils";

/**
 * Interactive Before/After comparison:
 * Left = real student late-night workspace photo + messy caption + playful overwhelmed mascot
 * Right = calm, ruled-paper dissected INTERNSYNC sheet with verified quotes + curious mascot.
 */
export function BeforeAfterSlider() {
  const [split, setSplit] = useState(50);

  return (
    <section
      aria-labelledby="heading-sebelum-sesudah"
      className="bg-cloud py-12 sm:py-16"
    >
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 sm:px-8 lg:px-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <h2
              id="heading-sebelum-sesudah"
              className="text-balance font-head text-2xl leading-[1.16] text-navy sm:text-4xl"
            >
              Dari caption berantakan ke lembar syarat yang rapi.
            </h2>
            <p className="mt-2 font-body text-sm text-ink-muted sm:text-base">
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
          <div className="paper-ruled relative min-h-[360px] bg-white p-5 sm:min-h-[390px] sm:p-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <span className="font-mono text-xs font-medium text-action">
                Sesudah · Lembar bedah (Contoh)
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

            {/* Playful curious mascot peeking on the right bottom */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-2 bottom-1 hidden sm:block"
            >
              <Mascot pose="curious" alt="" size={108} className="w-24" />
            </div>
          </div>

          {/* Overlay Layer (Left / Before: Real late-night student workspace photo + messy snippet) */}
          <div
            aria-hidden="true"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
            className="pointer-events-none absolute inset-0 bg-navy"
          >
            <Image
              src="/images/photos/student-desk.webp"
              alt=""
              fill
              loading="eager"
              sizes="(max-width: 1200px) 100vw, 1200px"
              className="object-cover object-center opacity-45"
            />
            <div className="absolute inset-0 bg-navy/55" />
            <div className="absolute top-4 left-4 rounded-sm border border-white/20 bg-navy/90 px-3 py-1.5 font-mono text-xs text-sky">
              Sebelum · Lowongan berceceran di feed & grup
            </div>
            <div className="absolute right-4 bottom-4 left-4 flex items-end gap-3 sm:max-w-lg">
              <div className="rounded-md border border-white/15 bg-navy/95 px-4 py-3 font-mono text-xs leading-relaxed text-white shadow-float">
                “OPEN RECRUITMENT MAGANG!! mhs aktif min smt 5, IPK 3.00,
                CV+portofolio sebelum 20 Jan…” — sering kelewatan saat dibaca
                sekilas.
              </div>
              <Mascot
                pose="sad"
                alt=""
                size={112}
                className="hidden w-24 shrink-0 sm:block"
              />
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

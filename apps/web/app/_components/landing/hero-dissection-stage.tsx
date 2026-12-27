"use client";

import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import Link from "next/link";

/**
 * Calm, cinematic corporate-product hero:
 * - Real architectural modern office photography (office-hero.webp)
 * - Layered atmospheric navy smoke/mist vignette for >10:1 text legibility
 * - Pure centered typography + two clean pill CTAs (zero clutter, zero floating widgets)
 */
export function HeroDissectionStage() {
  const reduced = useReducedMotion();

  return (
    <div
      data-testid="hero-dissection-stage"
      className="relative flex min-h-[88dvh] items-center justify-center overflow-hidden bg-navy px-4 pt-24 pb-20 sm:px-8 lg:px-10"
    >
      {/* Real architectural office photograph */}
      <Image
        src="/images/photos/office-hero.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover object-center opacity-55"
      />

      {/* Atmospheric smoke & deep-navy cinematic vignette layers (100% token colors) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 65% at 50% 42%, color-mix(in srgb, var(--navy) 62%, transparent) 0%, color-mix(in srgb, var(--navy) 92%, transparent) 72%, var(--navy) 100%)",
        }}
      />
      {/* Soft drifting mist / smoke clouds across the lower-mid plane */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 65% 42% at 24% 78%, color-mix(in srgb, var(--sky) 22%, transparent) 0%, transparent 70%), radial-gradient(ellipse 60% 38% at 78% 72%, color-mix(in srgb, var(--cloud) 16%, transparent) 0%, transparent 72%)",
        }}
      />
      {/* Smooth atmospheric smoke fade into the crisp white editorial canvas below */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32 sm:h-40"
        style={{
          background:
            "linear-gradient(to bottom, transparent 0%, color-mix(in srgb, var(--navy) 45%, transparent) 55%, var(--white) 100%)",
        }}
      />

      {/* Centered, uncluttered typographic focal point */}
      <motion.div
        initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          reduced
            ? { duration: 0 }
            : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
        }
        className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center"
      >
        <h1 className="text-balance font-head text-4xl leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.75rem]">
          Siapkan magangmu dengan syarat yang jelas.
        </h1>

        <p className="mt-5 max-w-xl font-body text-base leading-relaxed text-cloud sm:text-lg">
          Tempel lowongan atau poster magang. INTERNSYNC merapikan syaratnya
          beserta kutipan asli, mengecek kelayakanmu, lalu menyusun jadwal
          persiapan.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="#tempel-lowongan"
            className="inline-flex min-h-12 items-center rounded-pill bg-action px-7 font-body text-sm font-semibold text-white shadow-float transition-all hover:bg-action-hover active:scale-[0.98]"
          >
            Coba bedah lowongan
          </Link>
          <Link
            href="#cara-kerja"
            className="inline-flex min-h-12 items-center rounded-pill border border-white/35 bg-navy/50 px-6 font-body text-sm font-semibold text-white transition-colors hover:bg-white/15"
          >
            Lihat cara kerja
          </Link>
        </div>
      </motion.div>
    </div>
  );
}

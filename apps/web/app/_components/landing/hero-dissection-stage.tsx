"use client";

import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";

const EASE_CINEMATIC: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Calm, cinematic corporate-product hero:
 * - Real architectural modern office photography (office-hero.webp) with subtle depth parallax
 * - Layered atmospheric navy smoke/mist vignette for >10:1 text legibility
 * - Pure centered typography with Sora weight contrast, masked line reveal, and editorial sky underline
 * - Minimal vertical scroll cue at the bottom edge
 */
export function HeroDissectionStage() {
  const heroRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });

  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "16%"]);
  const bgScale = useTransform(scrollYProgress, [0, 1], [1.04, 1.12]);
  const mistY = useTransform(scrollYProgress, [0, 1], ["0%", "-8%"]);
  const contentY = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.72], [1, 0]);
  const cueOpacity = useTransform(scrollYProgress, [0, 0.25], [1, 0]);

  return (
    <div
      ref={heroRef}
      data-testid="hero-dissection-stage"
      className="relative flex min-h-[90dvh] items-center justify-center overflow-hidden bg-navy px-4 pt-24 pb-24 sm:px-8 lg:px-10"
    >
      {/* Real architectural office photograph with cinematic scroll depth parallax */}
      <motion.div
        aria-hidden="true"
        style={reduced ? undefined : { y: bgY, scale: bgScale }}
        className="pointer-events-none absolute inset-0 will-change-transform"
      >
        <Image
          src="/images/photos/office-hero.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-55"
        />
      </motion.div>

      {/* Atmospheric smoke & deep-navy cinematic vignette layers (100% token colors) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 65% at 50% 42%, color-mix(in srgb, var(--navy) 60%, transparent) 0%, color-mix(in srgb, var(--navy) 92%, transparent) 72%, var(--navy) 100%)",
        }}
      />
      {/* Soft drifting mist / smoke clouds across the lower-mid plane */}
      <motion.div
        aria-hidden="true"
        style={
          reduced
            ? {
                background:
                  "radial-gradient(ellipse 65% 42% at 24% 78%, color-mix(in srgb, var(--sky) 22%, transparent) 0%, transparent 70%), radial-gradient(ellipse 60% 38% at 78% 72%, color-mix(in srgb, var(--cloud) 16%, transparent) 0%, transparent 72%)",
              }
            : {
                y: mistY,
                background:
                  "radial-gradient(ellipse 65% 42% at 24% 78%, color-mix(in srgb, var(--sky) 22%, transparent) 0%, transparent 70%), radial-gradient(ellipse 60% 38% at 78% 72%, color-mix(in srgb, var(--cloud) 16%, transparent) 0%, transparent 72%)",
              }
        }
        className="pointer-events-none absolute inset-0 will-change-transform"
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
        style={
          reduced ? undefined : { y: contentY, opacity: contentOpacity }
        }
        className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center will-change-transform"
      >
        <h1 className="font-head text-4xl leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-[3.85rem]">
          <span className="block overflow-hidden pb-1">
            <motion.span
              initial={reduced ? { y: 0, opacity: 1 } : { y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { duration: 0.65, ease: EASE_CINEMATIC }
              }
              className="block font-normal text-cloud"
            >
              Siapkan magangmu{" "}
            </motion.span>
          </span>

          <span className="block overflow-hidden pb-2">
            <motion.span
              initial={reduced ? { y: 0, opacity: 1 } : { y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { duration: 0.65, delay: 0.1, ease: EASE_CINEMATIC }
              }
              className="block font-bold text-white"
            >
              dengan{" "}
              <span className="relative inline-block">
                syarat yang jelas.
                <motion.span
                  aria-hidden="true"
                  initial={reduced ? { scaleX: 1 } : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { duration: 0.65, delay: 0.42, ease: EASE_CINEMATIC }
                  }
                  className="pointer-events-none absolute -bottom-1 left-0 h-[3px] w-full origin-left rounded-full bg-sky"
                />
              </span>
            </motion.span>
          </span>
        </h1>

        <motion.p
          initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.55, delay: 0.24, ease: EASE_CINEMATIC }
          }
          className="mt-5 max-w-xl font-body text-base leading-relaxed text-cloud sm:text-lg"
        >
          Tempel lowongan atau poster magang. INTERNSYNC merapikan syaratnya
          beserta kutipan asli, mengecek kelayakanmu, lalu menyusun jadwal
          persiapan.
        </motion.p>

        <motion.div
          initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.55, delay: 0.34, ease: EASE_CINEMATIC }
          }
          className="mt-8 flex flex-wrap items-center justify-center gap-3"
        >
          <Link
            href="#tempel-lowongan"
            className="inline-flex min-h-12 items-center rounded-pill bg-action px-7 font-body text-sm font-semibold text-white shadow-float transition-all duration-200 hover:-translate-y-0.5 hover:bg-action-hover active:translate-y-0 active:scale-[0.98]"
          >
            Coba bedah lowongan
          </Link>
          <Link
            href="#cara-kerja"
            className="inline-flex min-h-12 items-center rounded-pill border border-white/35 bg-navy/50 px-6 font-body text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:border-white/60 hover:bg-white/15 active:translate-y-0"
          >
            Lihat cara kerja
          </Link>
        </motion.div>
      </motion.div>

      {/* Minimal vertical hairline scroll cue */}
      <motion.div
        style={reduced ? undefined : { opacity: cueOpacity }}
        className="absolute bottom-11 left-1/2 z-10 -translate-x-1/2"
      >
        <Link
          href="#tentang"
          aria-label="Gulir ke bagian tentang INTERNSYNC"
          className="group flex min-h-11 min-w-11 flex-col items-center justify-center gap-1.5 rounded-pill px-2 opacity-85 transition-opacity hover:opacity-100"
        >
          <span className="relative h-8 w-px overflow-hidden bg-white/35">
            <motion.span
              aria-hidden="true"
              animate={
                reduced
                  ? undefined
                  : { y: ["-100%", "180%"] }
              }
              transition={
                reduced
                  ? undefined
                  : {
                      duration: 1.8,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }
              }
              className="absolute inset-x-0 top-0 h-3.5 rounded-full bg-sky"
            />
          </span>
        </Link>
      </motion.div>
    </div>
  );
}

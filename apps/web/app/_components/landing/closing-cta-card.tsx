"use client";

import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import Link from "next/link";
import { useState, type MouseEvent } from "react";

import { Mascot } from "@/components/brand/mascot";

/**
 * Sculpted dark navy closing card with a subtle, token-based ambient cursor spotlight:
 * - Zero React state updates per frame (driven by MotionValue + Spring)
 * - Falls back cleanly to a calm right-side ambient glow on touch / reduced-motion
 */
export function ClosingCtaCard() {
  const reduced = useReducedMotion();
  const [pointerActive, setPointerActive] = useState(false);

  const mouseX = useMotionValue(720);
  const mouseY = useMotionValue(160);
  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 28 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 28 });

  const spotlightBackground = useMotionTemplate`radial-gradient(440px circle at ${smoothX}px ${smoothY}px, color-mix(in srgb, var(--sky) 19%, transparent) 0%, transparent 72%)`;

  function handleMouseMove(event: MouseEvent<HTMLDivElement>) {
    if (reduced) return;
    const rect = event.currentTarget.getBoundingClientRect();
    mouseX.set(event.clientX - rect.left);
    mouseY.set(event.clientY - rect.top);
    if (!pointerActive) setPointerActive(true);
  }

  return (
    <section
      aria-labelledby="heading-penutup"
      className="bg-white px-4 pb-16 sm:px-8 sm:pb-20"
    >
      <div
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setPointerActive(false)}
        className="group relative mx-auto max-w-[1120px] overflow-hidden rounded-[32px] bg-navy px-6 py-10 text-white shadow-float sm:px-12 sm:py-14"
      >
        {/* Static baseline ambient glow on right side (always visible on touch & reduced motion) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 58% 68% at 88% 50%, color-mix(in srgb, var(--sky) 16%, transparent) 0%, transparent 70%)",
          }}
        />

        {/* Subtle mouse-following ambient spotlight (pure CSS token, 60fps MotionValue) */}
        {!reduced ? (
          <motion.div
            aria-hidden="true"
            style={{
              background: spotlightBackground,
              opacity: pointerActive ? 1 : 0,
            }}
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          />
        ) : null}

        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-8">
            <h2
              id="heading-penutup"
              className="text-balance font-head text-2xl leading-[1.15] tracking-tight text-white sm:text-4xl"
            >
              <span className="font-bold">Mulai dari satu lowongan, </span>
              <span className="font-normal text-cloud">
                siapkan langkahmu dengan tenang.
              </span>
            </h2>
            <p className="max-w-lg font-body text-sm leading-relaxed text-cloud sm:text-base">
              Coba gratis di kotak bedah di atas, atau masuk untuk menyimpan
              profil, peta persiapan, dan papan lamaranmu.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="#tempel-lowongan"
                className="inline-flex min-h-12 items-center rounded-pill bg-action px-6 font-body text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-action-hover active:translate-y-0 active:scale-[0.98]"
              >
                Coba bedah lowongan
              </Link>
              <Link
                href="/masuk"
                className="inline-flex min-h-12 items-center rounded-pill border border-white/30 px-6 font-body text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:border-white/55 hover:bg-white/10 active:translate-y-0"
              >
                Masuk ke akun
              </Link>
            </div>
          </div>

          <div className="flex justify-center lg:col-span-4 lg:justify-end">
            <div className="transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none">
              <Mascot
                pose="cheerful"
                alt="Maskot INTERNSYNC menyapa ramah"
                size={190}
                className="w-36 sm:w-44"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}


"use client";

import { ArrowLeft } from "lucide-react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useState, type MouseEvent, type ReactNode } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { Mascot } from "@/components/brand/mascot";
import { authCopy } from "@/lib/copy/auth";

const EASE_CINEMATIC: [number, number, number, number] = [0.22, 1, 0.36, 1];

const GUARANTEES = [
  {
    num: "01",
    text: "Profil dan emailmu tidak pernah dikirim ke penyedia AI.",
  },
  {
    num: "02",
    text: "Simpan hasil bedah, cek kelayakan, dan pantau papan lamaran.",
  },
  {
    num: "03",
    text: "Ekspor atau hapus seluruh datamu kapan saja dari halaman Akun.",
  },
] as const;

/**
 * Full-bleed cinematic smoky-office login stage matching the Landing Page Hero:
 * - Real architectural office background (office-hero.webp) + layered deep-navy mist
 * - Floating frosted dark-glass capsule header (1 single backdrop-blur element)
 * - Sculpted rounded-[32px] 2-column card with 60fps cursor spotlight & Sora weight contrast
 */
export function MasukStage({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [pointerActive, setPointerActive] = useState(false);

  const mouseX = useMotionValue(200);
  const mouseY = useMotionValue(180);
  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 28 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 28 });
  const spotlight = useMotionTemplate`radial-gradient(360px circle at ${smoothX}px ${smoothY}px, color-mix(in srgb, var(--sky) 20%, transparent) 0%, transparent 72%)`;

  function handleAsideMouseMove(event: MouseEvent<HTMLElement>) {
    if (reduced) return;
    const rect = event.currentTarget.getBoundingClientRect();
    mouseX.set(event.clientX - rect.left);
    mouseY.set(event.clientY - rect.top);
    if (!pointerActive) setPointerActive(true);
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-navy">
      {/* Full-bleed real architectural office photo backdrop */}
      <Image
        src="/images/photos/office-hero.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="pointer-events-none object-cover object-center opacity-50"
      />

      {/* Layered atmospheric deep-navy smoke & mist vignette (100% token colors) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 80% 70% at 50% 42%, color-mix(in srgb, var(--navy) 64%, transparent) 0%, color-mix(in srgb, var(--navy) 92%, transparent) 74%, var(--navy) 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 60% 42% at 20% 82%, color-mix(in srgb, var(--sky) 20%, transparent) 0%, transparent 72%), radial-gradient(ellipse 55% 40% at 84% 20%, color-mix(in srgb, var(--cloud) 14%, transparent) 0%, transparent 70%)",
        }}
      />

      {/* Floating frosted dark-glass capsule header matching LandingNavbar */}
      <header className="relative z-20 px-4 pt-4 sm:px-6 sm:pt-5">
        <div className="mx-auto flex h-16 w-full max-w-[980px] items-center justify-between gap-4 rounded-pill border border-white/18 bg-navy/55 px-4 shadow-float backdrop-blur-xl sm:px-5">
          <Link
            href="/"
            aria-label="INTERNSYNC"
            className="flex min-h-11 items-center rounded-pill pl-1 pr-2"
          >
            <BrandLogo tone="dark" size="sm" />
          </Link>

          <Link
            href="/"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-pill border border-white/20 bg-white/10 px-4 font-body text-sm font-medium text-white transition-colors hover:bg-white/18"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Kembali ke beranda</span>
            <span className="sm:hidden">Beranda</span>
          </Link>
        </div>
      </header>

      {/* Centered sculpted studio auth card */}
      <main className="relative z-10 mx-auto flex w-full max-w-[980px] flex-1 items-center px-4 py-8 sm:px-6 sm:py-12">
        <motion.div
          initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reduced ? { duration: 0 } : { duration: 0.5, ease: EASE_CINEMATIC }
          }
          className="grid w-full overflow-hidden rounded-[28px] border border-white/20 bg-white shadow-float sm:rounded-[32px] lg:grid-cols-[44%_56%]"
        >
          {/* Left atmospheric editorial panel with subtle cursor spotlight */}
          <aside
            onMouseMove={handleAsideMouseMove}
            onMouseLeave={() => setPointerActive(false)}
            className="relative flex flex-col justify-between gap-6 overflow-hidden bg-navy p-6 text-white sm:p-9"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse 70% 60% at 88% 18%, color-mix(in srgb, var(--sky) 18%, transparent) 0%, transparent 72%)",
              }}
            />
            {!reduced ? (
              <motion.div
                aria-hidden="true"
                style={{
                  background: spotlight,
                  opacity: pointerActive ? 1 : 0,
                }}
                className="pointer-events-none absolute inset-0 transition-opacity duration-300"
              />
            ) : null}

            <div className="relative z-10 flex flex-col gap-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 font-mono text-xs tracking-wide text-sky">
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-sky"
                  />
                  {authCopy.eyebrow}
                </span>
                <Mascot
                  pose="kind"
                  alt="Maskot INTERNSYNC menjaga keamanan akun dan data pribadimu"
                  size={84}
                  priority
                  className="w-18 shrink-0 sm:w-20"
                />
              </div>

              <div className="flex flex-col gap-2.5">
                <h1 className="font-head text-2xl leading-[1.14] tracking-tight sm:text-3xl">
                  <span className="block font-normal text-cloud">
                    Siapkan magangmu{" "}
                  </span>
                  <span className="block font-bold text-white">
                    di satu{" "}
                    <span className="relative inline-block">
                      ruang rapi.
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-0.5 left-0 h-[2.5px] w-full rounded-full bg-sky"
                      />
                    </span>
                  </span>
                </h1>
                <p className="font-body text-sm leading-relaxed text-cloud">
                  {authCopy.intro}
                </p>
              </div>
            </div>

            <ol className="relative z-10 divide-y divide-white/12 border-t border-white/15 pt-2">
              {GUARANTEES.map((item) => (
                <li
                  key={item.num}
                  className="grid grid-cols-[2rem_1fr] items-start gap-2.5 py-3 font-body text-xs leading-relaxed text-cloud"
                >
                  <span className="font-mono text-xs font-medium text-sky">
                    {item.num}
                  </span>
                  <span>{item.text}</span>
                </li>
              ))}
            </ol>
          </aside>

          {/* Right crisp white form panel */}
          <div className="flex flex-col justify-between gap-6 bg-white p-6 sm:p-9">
            <div className="flex flex-1 flex-col justify-center">{children}</div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <p className="font-body text-xs leading-relaxed text-ink-muted">
                Dengan masuk, kamu setuju pada cara kami menjaga datamu.
              </p>
              <Link
                href="/privasi"
                className="inline-flex min-h-11 items-center rounded-pill px-3 font-body text-xs font-semibold text-action underline transition-colors hover:bg-cloud"
              >
                Baca kebijakan privasi
              </Link>
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}

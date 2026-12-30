"use client";

import { ArrowRight, Briefcase, Mic, UserCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

type BerandaGreetingProps = {
  timeGreeting: string;
  dateLabel: string;
  firstName: string | null;
  isSignedIn: boolean;
  completionPct: number;
  activeCount: number;
  practiceCount: number;
};

function MiniRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 8;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 22 22"
      className="size-5 shrink-0 -rotate-90"
      aria-hidden="true"
    >
      <circle
        cx="11"
        cy="11"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        className="text-line"
      />
      <circle
        cx="11"
        cy="11"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        className={clamped >= 80 ? "text-ok" : "text-action"}
      />
    </svg>
  );
}

/**
 * Open Editorial Greeting Header for `/beranda` (no heavy dark shape box).
 * Types the subtitle smoothly once on mount (Opsi A), then rests calmly
 * without infinite cursor blinking. Respects `prefers-reduced-motion`.
 */
export function BerandaGreeting({
  timeGreeting,
  dateLabel,
  firstName,
  isSignedIn,
  completionPct,
  activeCount,
  practiceCount,
}: BerandaGreetingProps) {
  const fullSubtitle = isSignedIn
    ? "Siap bedah syarat lowongan, cek peluang cocok profil, atau latihan wawancara 3D hari ini?"
    : "Tempel teks, tautan, atau poster lowongan untuk membaca 17 syarat dengan kutipan bukti.";

  const [typedLen, setTypedLen] = useState(0);
  const [cursorSettled, setCursorSettled] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      const id = window.setTimeout(() => {
        setTypedLen(fullSubtitle.length);
        setCursorSettled(true);
      }, 0);
      return () => window.clearTimeout(id);
    }

    let cancelled = false;
    let index = 0;
    let timer: number | undefined;

    const step = () => {
      if (cancelled) return;
      index += 1;
      setTypedLen(index);

      if (index < fullSubtitle.length) {
        const ch = fullSubtitle.charAt(index - 1);
        const delay = ch === "," || ch === "." ? 95 : 22;
        timer = window.setTimeout(step, delay);
      } else {
        timer = window.setTimeout(() => {
          if (!cancelled) setCursorSettled(true);
        }, 900);
      }
    };

    timer = window.setTimeout(step, 140);

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [fullSubtitle]);

  const visibleSubtitle = fullSubtitle.slice(0, typedLen);

  return (
    <header className="flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
      {/* Left: Pure Open Typography Greeting + One-Shot Smooth Typewriter */}
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="font-mono text-xs text-ink-muted">
          <span className="font-semibold text-action">{timeGreeting}</span>
          <span className="mx-1.5 text-line-strong" aria-hidden="true">
            ·
          </span>
          <span>{dateLabel}</span>
        </p>

        <h1 className="break-words font-head text-2xl font-bold tracking-tight text-navy sm:text-3xl">
          {firstName
            ? `Halo, ${firstName}.`
            : "Siapkan lamaran magangmu dengan terarah."}
        </h1>

        <p className="min-h-[1.5rem] max-w-2xl font-body text-sm leading-relaxed text-ink-muted">
          <span className="sr-only">{fullSubtitle}</span>
          <span aria-hidden="true">
            {visibleSubtitle}
            <span
              className={cn(
                "ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] rounded-full bg-action transition-opacity duration-500 motion-reduce:hidden",
                cursorSettled ? "opacity-0" : "opacity-100",
              )}
            />
          </span>
        </p>
      </div>

      {/* Right: Compact Clickable Telemetry Pills (no bulky box) */}
      {isSignedIn ? (
        <div
          aria-label="Ringkasan progres persiapan"
          className="flex flex-wrap items-center gap-2 lg:shrink-0"
        >
          <Link
            href="/akun#edit-profil"
            className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-line bg-white px-3.5 font-body text-xs font-semibold text-navy transition-colors hover:border-action hover:bg-cloud/45"
          >
            <MiniRing pct={completionPct} />
            <span>Profil</span>
            <span className="font-mono text-action">{completionPct}%</span>
          </Link>

          <Link
            href="/papan"
            className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-line bg-white px-3.5 font-body text-xs font-semibold text-navy transition-colors hover:border-action hover:bg-cloud/45"
          >
            <Briefcase className="size-3.5 text-action" aria-hidden="true" />
            <span className="font-mono text-navy">{activeCount}</span>
            <span className="text-ink-muted">Lamaran</span>
          </Link>

          <Link
            href="/latihan"
            className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-line bg-white px-3.5 font-body text-xs font-semibold text-navy transition-colors hover:border-action hover:bg-cloud/45"
          >
            <Mic className="size-3.5 text-action" aria-hidden="true" />
            <span className="font-mono text-navy">{practiceCount}</span>
            <span className="text-ink-muted">Latihan</span>
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          <Link
            href="/masuk"
            className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-action/30 bg-white px-4 font-body text-xs font-semibold text-navy transition-colors hover:border-action hover:bg-cloud/50"
          >
            <UserCheck className="size-3.5 text-action" aria-hidden="true" />
            <span>Mode tamu · Masuk untuk simpan progres</span>
            <ArrowRight className="size-3.5 text-action" aria-hidden="true" />
          </Link>
        </div>
      )}
    </header>
  );
}

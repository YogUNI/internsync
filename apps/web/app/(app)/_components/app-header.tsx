"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { cn } from "@/lib/utils";

const links = [
  {
    href: "/beranda",
    label: "Beranda",
    prefixes: ["/beranda", "/hasil", "/kelayakan"],
  },
  { href: "/papan", label: "Papan", prefixes: ["/papan", "/peta"] },
  { href: "/latihan", label: "Latihan", prefixes: ["/latihan"] },
] as const;

/**
 * Floating frosted-glass capsule header shared across workspace routes (/beranda, /hasil, /papan, /latihan):
 * matches LandingNavbar's capsule silhouette, frosted blur, spring active pill, and hover ghost pill.
 */
export function AppHeader({ email }: { email: string | null }) {
  const pathname = usePathname();
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const reduced = useReducedMotion();

  const springTransition = reduced
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 34 };

  return (
    <header className="pointer-events-none sticky top-0 z-30 px-4 pt-3 pb-1 sm:px-6 sm:pt-4">
      <div className="pointer-events-auto mx-auto flex h-16 w-full max-w-[1160px] items-center justify-between gap-4 rounded-pill border border-line-strong/80 bg-white/82 px-4 shadow-float backdrop-blur-xl backdrop-saturate-150 transition-shadow duration-300 sm:px-5">
        <Link
          href="/beranda"
          aria-label="INTERNSYNC Beranda"
          className="flex min-h-11 shrink-0 items-center rounded-pill pl-1 pr-2"
        >
          <BrandLogo tone="light" size="sm" />
        </Link>

        <nav
          aria-label="Navigasi utama"
          onMouseLeave={() => setHoveredHref(null)}
          className="hidden items-center gap-0.5 sm:flex"
        >
          {links.map((link) => {
            const active = link.prefixes.some(
              (prefix) =>
                pathname === prefix || pathname.startsWith(`${prefix}/`),
            );
            const isHovered = hoveredHref === link.href;

            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                onMouseEnter={() => setHoveredHref(link.href)}
                onFocus={() => setHoveredHref(link.href)}
                onBlur={() => setHoveredHref(null)}
                className={cn(
                  "relative inline-flex min-h-11 items-center gap-1.5 rounded-pill px-4 font-body text-sm transition-colors duration-200",
                  active
                    ? "font-semibold text-navy"
                    : "font-medium text-ink-muted hover:text-navy",
                )}
              >
                {isHovered && !active ? (
                  <motion.span
                    layoutId="app-nav-hover-pill"
                    transition={springTransition}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-1 inset-x-0.5 rounded-pill bg-cloud/85"
                  />
                ) : null}

                {active ? (
                  <motion.span
                    layoutId="app-nav-active-pill"
                    transition={springTransition}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-1 inset-x-0.5 rounded-pill bg-cloud ring-1 ring-line-strong/80"
                  />
                ) : null}

                {active ? (
                  <span
                    aria-hidden="true"
                    className="relative z-10 size-1.5 rounded-full bg-action"
                  />
                ) : null}

                <span className="relative z-10">{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {email ? (
          <Link
            href="/akun"
            aria-label="Akun"
            className="flex size-11 shrink-0 items-center justify-center rounded-pill bg-navy font-head text-sm font-semibold text-white ring-2 ring-cloud transition-all duration-200 hover:-translate-y-0.5 hover:bg-navy-2 active:translate-y-0"
          >
            {email.slice(0, 1).toUpperCase()}
          </Link>
        ) : (
          <Link
            href="/masuk"
            className="inline-flex min-h-11 shrink-0 items-center rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-all duration-200 hover:bg-action-hover active:scale-[0.98]"
          >
            Masuk
          </Link>
        )}
      </div>
    </header>
  );
}

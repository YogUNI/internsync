"use client";

import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
} from "motion/react";
import { Menu } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { cn } from "@/lib/utils";

type LandingNavItem = {
  href: string;
  sectionId: string | null;
  label: string;
};

const LANDING_NAV: readonly LandingNavItem[] = [
  { href: "#tentang", sectionId: "tentang", label: "Tentang" },
  { href: "#cara-kerja", sectionId: "cara-kerja", label: "Cara kerja" },
  { href: "#coba-bedah", sectionId: "coba-bedah", label: "Coba bedah" },
  { href: "#pertanyaan", sectionId: "pertanyaan", label: "Tanya jawab" },
  { href: "/privasi", sectionId: null, label: "Privasi" },
];

const TRACKED_SECTIONS = [
  "tentang",
  "cara-kerja",
  "coba-bedah",
  "pertanyaan",
] as const;

/**
 * Interactive floating frosted-glass capsule navbar:
 * - Adapts from smoky dark glass over the office hero into bright frosted glass over light sections
 * - Real-time scroll-spy highlights the section currently in view with a spring-gliding active pill
 * - Interactive hover pill tracks pointer across menu links
 * - Ultra-thin 2px reading progress bar runs cleanly along the bottom inner edge
 */
export function LandingNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const [lightSurface, setLightSurface] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);

  const reduced = useReducedMotion();
  const { scrollY, scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  const { token, ready } = useAccessToken();
  const signedIn = ready && Boolean(token);

  const syncScrollState = useCallback((latestY: number) => {
    setScrolled(latestY > 24);

    if (typeof document === "undefined" || typeof window === "undefined") {
      return;
    }

    const heroEl = document.querySelector<HTMLElement>(
      '[data-testid="brand-panel"]',
    );
    const heroSwitchThreshold = heroEl
      ? Math.max(120, heroEl.offsetHeight - 110)
      : 480;
    setLightSurface(latestY >= heroSwitchThreshold);

    // Scroll-spy: determine the furthest tracked section whose top crossed the focal line
    const focalOffset = 180;
    let matched: string | null = null;

    for (const id of TRACKED_SECTIONS) {
      const el = document.getElementById(id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top <= focalOffset) {
        matched = id;
      }
    }

    // Near bottom of document, keep the final tracked section highlighted
    const docHeight = document.documentElement.scrollHeight;
    if (window.innerHeight + latestY >= docHeight - 60 && matched === null) {
      matched = TRACKED_SECTIONS[TRACKED_SECTIONS.length - 1];
    }

    // Reset highlight while firmly at the top of the hero
    if (latestY < 140) {
      matched = null;
    }

    setActiveSection(matched);
  }, []);

  useMotionValueEvent(scrollY, "change", (latest) => {
    syncScrollState(latest);
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const rafId = window.requestAnimationFrame(() => {
      syncScrollState(window.scrollY);
    });
    const onResize = () => syncScrollState(window.scrollY);
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
    };
  }, [syncScrollState]);

  const springTransition = reduced
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 34 };

  return (
    <header
      data-testid="landing-navbar"
      data-scrolled={scrolled ? "true" : "false"}
      data-surface={lightSurface ? "light" : "dark"}
      data-active-section={activeSection ?? ""}
      className="pointer-events-none fixed inset-x-0 top-0 z-40 px-4 pt-3.5 sm:px-6 sm:pt-4"
    >
      <div
        className={cn(
          "pointer-events-auto relative mx-auto flex h-16 max-w-[1060px] items-center justify-between gap-3 overflow-hidden rounded-pill border px-4 backdrop-blur-xl transition-all duration-300 sm:px-5",
          lightSurface
            ? "border-line-strong/80 bg-white/82 text-navy backdrop-saturate-150 shadow-float"
            : scrolled
              ? "border-white/25 bg-navy/70 text-white shadow-float"
              : "border-white/18 bg-navy/50 text-white shadow-float",
        )}
      >
        <Link
          href={signedIn ? "/beranda" : "/"}
          aria-label="INTERNSYNC"
          className="relative z-10 flex min-h-11 shrink-0 items-center rounded-pill pl-1 pr-2"
        >
          <BrandLogo tone={lightSurface ? "light" : "dark"} size="sm" />
        </Link>

        <nav
          aria-label="Navigasi utama"
          onMouseLeave={() => setHoveredHref(null)}
          className="relative z-10 hidden items-center gap-0.5 md:flex"
        >
          {LANDING_NAV.map((link) => {
            const isActive =
              link.sectionId !== null && activeSection === link.sectionId;
            const isHovered = hoveredHref === link.href;

            return (
              <Link
                key={link.href}
                href={link.href}
                data-active={isActive ? "true" : "false"}
                aria-current={isActive ? "location" : undefined}
                onMouseEnter={() => setHoveredHref(link.href)}
                onFocus={() => setHoveredHref(link.href)}
                onBlur={() => setHoveredHref(null)}
                className={cn(
                  "relative inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3.5 font-body text-sm font-medium transition-colors duration-200 lg:px-4",
                  lightSurface
                    ? isActive
                      ? "font-semibold text-navy"
                      : "text-ink-muted hover:text-navy"
                    : isActive
                      ? "font-semibold text-white"
                      : "text-cloud hover:text-white",
                )}
              >
                {/* Hover ghost pill glides smoothly across menu items */}
                {isHovered && !isActive ? (
                  <motion.span
                    layoutId="landing-nav-hover-pill"
                    transition={springTransition}
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute inset-y-1 inset-x-0.5 rounded-pill",
                      lightSurface ? "bg-cloud/85" : "bg-white/10",
                    )}
                  />
                ) : null}

                {/* Scroll-spy active pill tracks the live section on screen */}
                {isActive ? (
                  <motion.span
                    layoutId="landing-nav-active-pill"
                    transition={springTransition}
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute inset-y-1 inset-x-0.5 rounded-pill",
                      lightSurface
                        ? "bg-cloud ring-1 ring-line-strong/80"
                        : "bg-white/16 ring-1 ring-white/25",
                    )}
                  />
                ) : null}

                {isActive ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative z-10 size-1.5 rounded-full",
                      lightSurface ? "bg-action" : "bg-sky",
                    )}
                  />
                ) : null}

                <span className="relative z-10">{link.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="relative z-10 hidden shrink-0 items-center gap-2 md:flex">
          <Link
            href={signedIn ? "/beranda" : "/masuk"}
            className="inline-flex min-h-11 items-center rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-all hover:bg-action-hover active:scale-[0.98]"
          >
            {signedIn ? "Beranda kerja" : "Masuk"}
          </Link>
        </div>

        <div className="relative z-10 flex items-center gap-2 md:hidden">
          <Link
            href={signedIn ? "/beranda" : "/masuk"}
            className="inline-flex min-h-11 items-center rounded-pill bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
          >
            {signedIn ? "Beranda" : "Masuk"}
          </Link>

          <Sheet>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Buka menu navigasi"
                className={cn(
                  "inline-flex size-11 items-center justify-center rounded-pill border transition-colors",
                  lightSurface
                    ? "border-line-strong bg-cloud text-navy"
                    : "border-white/25 bg-navy-2/90 text-white",
                )}
              >
                <Menu className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </SheetTrigger>
            <SheetContent side="bottom">
              <SheetHeader>
                <SheetTitle>Navigasi INTERNSYNC</SheetTitle>
                <SheetDescription>
                  Pilih bagian landing page atau masuk ke ruang kerjamu.
                </SheetDescription>
              </SheetHeader>
              <div className="mt-4 flex flex-col gap-2">
                {LANDING_NAV.map((link) => {
                  const isActive =
                    link.sectionId !== null && activeSection === link.sectionId;
                  return (
                    <SheetClose asChild key={link.href}>
                      <Link
                        href={link.href}
                        className={cn(
                          "flex min-h-12 items-center justify-between rounded-md px-3 font-body text-base font-medium transition-colors",
                          isActive
                            ? "bg-cloud font-semibold text-navy"
                            : "text-navy hover:bg-cloud",
                        )}
                      >
                        <span>{link.label}</span>
                        {isActive ? (
                          <span
                            aria-hidden="true"
                            className="size-2 rounded-full bg-action"
                          />
                        ) : null}
                      </Link>
                    </SheetClose>
                  );
                })}
                <SheetClose asChild>
                  <Link
                    href={signedIn ? "/beranda" : "/masuk"}
                    className="mt-2 flex min-h-12 items-center justify-center rounded-pill bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
                  >
                    {signedIn ? "Buka beranda kerja" : "Masuk ke akun"}
                  </Link>
                </SheetClose>
              </div>
            </SheetContent>
          </Sheet>
        </div>

        {/* Ultra-thin 2px reading progress bar along the bottom edge of the frosted capsule */}
        <motion.div
          aria-hidden="true"
          style={{
            scaleX: reduced ? scrollYProgress : smoothProgress,
            opacity: scrolled ? 1 : 0,
          }}
          className={cn(
            "pointer-events-none absolute inset-x-7 bottom-0 h-[2px] origin-left rounded-full transition-opacity duration-300",
            lightSurface ? "bg-action" : "bg-sky",
          )}
        />
      </div>
    </header>
  );
}

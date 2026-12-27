"use client";

import { useMotionValueEvent, useScroll } from "motion/react";
import { Menu } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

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

const LANDING_NAV = [
  { href: "#tentang", label: "Tentang" },
  { href: "#cara-kerja", label: "Cara kerja" },
  { href: "#tempel-lowongan", label: "Coba bedah" },
  { href: "/privasi", label: "Privasi" },
] as const;

/**
 * Sculpted floating capsule navbar:
 * sits as a refined floating pill dock over the smoky office hero and transitions
 * into a crisp solid white capsule once the visitor scrolls into the light sections.
 */
export function LandingNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();
  const { token, ready } = useAccessToken();
  const signedIn = ready && Boolean(token);

  useMotionValueEvent(scrollY, "change", (latest) => {
    const next = latest > 48;
    if (next !== scrolled) setScrolled(next);
  });

  return (
    <header
      data-testid="landing-navbar"
      data-scrolled={scrolled ? "true" : "false"}
      className="pointer-events-none fixed inset-x-0 top-0 z-40 px-4 pt-3.5 sm:px-6 sm:pt-4"
    >
      <div
        className={cn(
          "pointer-events-auto mx-auto flex h-16 max-w-[1040px] items-center justify-between gap-4 rounded-pill border px-4 transition-all duration-300 sm:px-5",
          scrolled
            ? "border-line-strong bg-white text-navy shadow-float"
            : "border-white/20 bg-navy/90 text-white shadow-float",
        )}
      >
        <Link
          href={signedIn ? "/beranda" : "/"}
          aria-label="INTERNSYNC"
          className="flex min-h-11 items-center rounded-pill pl-1 pr-2"
        >
          <BrandLogo tone={scrolled ? "light" : "dark"} size="sm" />
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-1 md:flex"
        >
          {LANDING_NAV.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "inline-flex min-h-11 items-center rounded-pill px-4 font-body text-sm font-medium transition-colors",
                scrolled
                  ? "text-ink-muted hover:bg-cloud hover:text-navy"
                  : "text-cloud hover:bg-white/10 hover:text-white",
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            href={signedIn ? "/beranda" : "/masuk"}
            className="inline-flex min-h-11 items-center rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-all hover:bg-action-hover active:scale-[0.98]"
          >
            {signedIn ? "Beranda kerja" : "Masuk"}
          </Link>
        </div>

        <div className="flex items-center gap-2 md:hidden">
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
                  scrolled
                    ? "border-line-strong bg-cloud text-navy"
                    : "border-white/25 bg-navy-2 text-white",
                )}
              >
                <Menu className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </SheetTrigger>
            <SheetContent side="bottom">
              <SheetHeader>
                <SheetTitle>Navigasi INTERNSYNC</SheetTitle>
                <SheetDescription>
                  Lompat ke bagian penjelasan atau buka halaman aplikasi.
                </SheetDescription>
              </SheetHeader>
              <nav aria-label="Navigasi mobile" className="flex flex-col gap-1">
                {LANDING_NAV.map((link) => (
                  <SheetClose key={link.href} asChild>
                    <Link
                      href={link.href}
                      className="flex min-h-11 items-center rounded-sm px-3 font-body text-base font-medium text-navy hover:bg-cloud"
                    >
                      {link.label}
                    </Link>
                  </SheetClose>
                ))}
                <SheetClose asChild>
                  <Link
                    href={signedIn ? "/beranda" : "/masuk"}
                    className="mt-2 flex min-h-11 items-center justify-center rounded-pill bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
                  >
                    {signedIn ? "Buka Beranda Kerja" : "Masuk ke akun"}
                  </Link>
                </SheetClose>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

"use client";

import { Menu, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { NAV_LINKS } from "@/lib/copy/landing";
import { cn } from "@/lib/utils";

/** Sticky landing navbar: transparent over the Deep Navy hero, solid Cloud once scrolled. */
export function LandingNavbar() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      data-testid="landing-navbar"
      data-scrolled={scrolled ? "true" : "false"}
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-colors duration-200",
        scrolled
          ? "border-b border-line bg-cloud/95 text-navy shadow-card backdrop-blur-xs"
          : "border-b border-white/10 bg-navy/90 text-white",
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-10">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2.5 rounded-sm pr-2"
        >
          <span
            className={cn(
              "flex size-9 items-center justify-center rounded-sm transition-colors",
              scrolled ? "bg-navy text-sky" : "bg-white/10 text-sky",
            )}
          >
            <RefreshCw className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="font-head text-base tracking-wide">INTERNSYNC</span>
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "inline-flex min-h-11 items-center rounded-sm px-3.5 font-body text-sm font-medium transition-colors",
                scrolled
                  ? "text-ink-muted hover:text-navy"
                  : "text-white/80 hover:text-white",
              )}
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/masuk"
            className="ml-2 inline-flex min-h-11 items-center rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover active:scale-[0.98]"
          >
            Masuk
          </Link>
        </nav>

        <div className="flex items-center gap-2 md:hidden">
          <Link
            href="/masuk"
            className="inline-flex min-h-11 items-center rounded-sm bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
          >
            Masuk
          </Link>

          <Sheet>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Buka menu navigasi"
                className={cn(
                  "inline-flex size-11 items-center justify-center rounded-sm border transition-colors",
                  scrolled
                    ? "border-line-strong bg-white text-navy"
                    : "border-white/25 bg-white/10 text-white",
                )}
              >
                <Menu className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </SheetTrigger>
            <SheetContent side="bottom">
              <SheetHeader>
                <SheetTitle>Navigasi INTERNSYNC</SheetTitle>
                <SheetDescription>
                  Pindah ke halaman aplikasi atau kebijakan privasi.
                </SheetDescription>
              </SheetHeader>
              <nav aria-label="Navigasi mobile" className="flex flex-col gap-1">
                {NAV_LINKS.map((link) => (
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
                    href="/masuk"
                    className="mt-2 flex min-h-11 items-center justify-center rounded-sm bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
                  >
                    Masuk ke akun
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

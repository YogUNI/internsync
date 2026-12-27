"use client";

import { ArrowRight, Menu } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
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
import { NAV_LINKS } from "@/lib/copy/landing";
import { cn } from "@/lib/utils";

/** Sticky landing navbar: solid navy over hero, solid white once scrolled (zero glassmorphism). */
export function LandingNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const { token, ready } = useAccessToken();
  const signedIn = ready && Boolean(token);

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
          ? "border-b border-line bg-white text-navy shadow-card"
          : "border-b border-white/10 bg-navy text-white",
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-10">
        <Link
          href={signedIn ? "/beranda" : "/"}
          aria-label="INTERNSYNC"
          className="flex min-h-11 items-center rounded-sm pr-2"
        >
          <BrandLogo tone={scrolled ? "light" : "dark"} size="md" />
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
                  ? "text-ink-muted hover:bg-cloud hover:text-navy"
                  : "text-white/80 hover:bg-white/10 hover:text-white",
              )}
            >
              {link.label}
            </Link>
          ))}
          {signedIn ? (
            <Button asChild variant="primary" size="sm" className="ml-2">
              <Link href="/beranda">
                Beranda kerja
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button asChild variant="primary" size="sm" className="ml-2">
              <Link href="/masuk">Masuk</Link>
            </Button>
          )}
        </nav>

        <div className="flex items-center gap-2 md:hidden">
          <Button asChild variant="primary" size="sm">
            <Link href={signedIn ? "/beranda" : "/masuk"}>
              {signedIn ? "Beranda" : "Masuk"}
            </Link>
          </Button>

          <Sheet>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Buka menu navigasi"
                className={cn(
                  "inline-flex size-11 items-center justify-center rounded-sm border transition-colors",
                  scrolled
                    ? "border-line-strong bg-white text-navy"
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
                  <Button asChild variant="primary" className="mt-2 w-full">
                    <Link href={signedIn ? "/beranda" : "/masuk"}>
                      {signedIn ? "Buka Beranda Kerja" : "Masuk ke akun"}
                    </Link>
                  </Button>
                </SheetClose>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

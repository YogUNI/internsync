"use client";

import {
  ChevronDown,
  LogOut,
  Pencil,
  ShieldCheck,
  User,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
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

const EASE_MENU: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Floating frosted-glass capsule header shared across workspace routes:
 * - Matches LandingNavbar's capsule silhouette, frosted blur, spring active & hover pills
 * - Top-right account avatar opens an interactive popout menu (Lihat profil, Edit profil, Privasi, Keluar)
 */
export function AppHeader({ email }: { email: string | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const { show } = useToast();
  const reduced = useReducedMotion();

  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const springTransition = reduced
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 34 };

  // Close popout on outside click or Escape key
  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    setMenuOpen(false);
    await createClient().auth.signOut({ scope: "local" });
    show("Kamu sudah keluar.");
    triggerRouteTransition();
    router.replace("/");
    router.refresh();
  }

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
          <div ref={menuContainerRef} className="relative shrink-0">
            <button
              type="button"
              data-testid="account-menu-trigger"
              aria-label="Menu akun"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-pill border p-1 pr-2.5 transition-all duration-200",
                menuOpen
                  ? "border-action/50 bg-cloud shadow-card"
                  : "border-line bg-white/80 hover:border-line-strong hover:bg-cloud/70",
              )}
            >
              <span className="flex size-9 items-center justify-center rounded-pill bg-navy font-head text-sm font-bold text-white">
                {email.slice(0, 1).toUpperCase()}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "size-4 text-ink-muted transition-transform duration-200 motion-reduce:transition-none",
                  menuOpen && "rotate-180 text-navy",
                )}
              />
            </button>

            <AnimatePresence>
              {menuOpen ? (
                <motion.div
                  key="account-popout"
                  role="menu"
                  aria-label="Pilihan akun"
                  data-testid="account-menu-popout"
                  initial={
                    reduced
                      ? { opacity: 1, y: 0, scale: 1 }
                      : { opacity: 0, y: 8, scale: 0.96 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={
                    reduced
                      ? { opacity: 0 }
                      : { opacity: 0, y: 6, scale: 0.97 }
                  }
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { duration: 0.18, ease: EASE_MENU }
                  }
                  className="absolute right-0 mt-2.5 w-64 origin-top-right overflow-hidden rounded-2xl border border-line-strong/85 bg-white p-2 shadow-float"
                >
                  <div className="mb-1.5 flex items-center gap-3 rounded-xl bg-cloud/65 px-3 py-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-navy font-head text-sm font-bold text-white">
                      {email.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-body text-xs font-semibold text-navy">
                        {email}
                      </p>
                      <p className="font-mono text-xs text-ink-muted">
                        Akun mahasiswa
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <Link
                      role="menuitem"
                      href="/akun#ringkasan-profil"
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 font-body text-sm font-medium text-navy transition-colors hover:bg-cloud"
                    >
                      <User
                        className="size-4 shrink-0 text-action"
                        aria-hidden="true"
                      />
                      Lihat profil
                    </Link>

                    <Link
                      role="menuitem"
                      href="/akun#edit-profil"
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 font-body text-sm font-medium text-navy transition-colors hover:bg-cloud"
                    >
                      <Pencil
                        className="size-4 shrink-0 text-action"
                        aria-hidden="true"
                      />
                      Edit profil
                    </Link>

                    <Link
                      role="menuitem"
                      href="/akun#keamanan-privasi"
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 font-body text-sm font-medium text-navy transition-colors hover:bg-cloud"
                    >
                      <ShieldCheck
                        className="size-4 shrink-0 text-action"
                        aria-hidden="true"
                      />
                      Keamanan & privasi
                    </Link>
                  </div>

                  <div className="my-1.5 border-t border-line" />

                  <button
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 font-body text-sm font-semibold text-danger transition-colors hover:bg-danger-bg disabled:opacity-60"
                  >
                    <LogOut className="size-4 shrink-0" aria-hidden="true" />
                    {signingOut ? "Keluar…" : "Keluar"}
                  </button>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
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

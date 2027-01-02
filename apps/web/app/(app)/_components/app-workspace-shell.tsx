"use client";

import {
  ChevronDown,
  ChevronsUpDown,
  Compass,
  FileSearch,
  FolderKanban,
  HelpCircle,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Shield,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
import { SpotlightTour } from "@/components/onboarding/spotlight-tour";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { clearClientSessionStorage } from "@/lib/auth/session-cleanup";
import { dispatchTourStart, setPendingTourStart } from "@/lib/onboarding/tour";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

import { AppTabBar } from "./app-tab-bar";

type NavItem = {
  href: string;
  label: string;
  Icon: typeof Home;
  prefixes: readonly string[];
  badge?: string;
};

type NavGroup = {
  heading: string;
  tourTarget?: string;
  items: readonly NavItem[];
};

const NAV_GROUPS: readonly NavGroup[] = [
  {
    heading: "Utama",
    items: [
      {
        href: "/beranda",
        label: "Beranda",
        Icon: Home,
        prefixes: ["/beranda"],
      },
    ],
  },
  {
    heading: "Cari & siapkan",
    items: [
      {
        href: "/lowongan",
        label: "Eksplor Magang",
        Icon: Compass,
        prefixes: ["/lowongan"],
      },
      {
        href: "/bedah",
        label: "Bedah Lowongan",
        Icon: FileSearch,
        prefixes: ["/bedah", "/hasil"],
      },
      {
        href: "/portofolio",
        label: "Portofolio",
        Icon: FolderKanban,
        prefixes: ["/portofolio"],
      },
    ],
  },
  {
    heading: "Eksekusi",
    tourTarget: "nav-execution",
    items: [
      {
        href: "/papan",
        label: "Papan Lamaran",
        Icon: LayoutGrid,
        prefixes: ["/papan", "/kelayakan", "/peta"],
      },
      {
        href: "/latihan",
        label: "Ruang Latihan",
        Icon: Mic,
        prefixes: ["/latihan"],
      },
    ],
  },
];

const EASE_MENU: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SIDEBAR_STORAGE_KEY = "internsync_sidebar_collapsed_v1";

function isRouteActive(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function shortHandleFromEmail(email: string): string {
  const local = email.split("@")[0] || email;
  return local.charAt(0).toUpperCase() + local.slice(1);
}

export type AppWorkspaceShellProps = {
  email: string | null;
  isAdmin?: boolean;
  children?: ReactNode;
  contentClassName?: string;
  mainClassName?: string;
};

/**
 * Viewport-Locked Deep Navy Studio Sidebar Workspace Shell (Zero Desktop Top Bar).
 * - Desktop (>= 1024px): Non-scrolling Deep Navy left sidebar with an integrated
 *   account popout card at the bottom and zero top bar over the right content pane.
 * - Mobile (< 1024px): Compact top header with Deep Navy left drawer + 4-tab bottom bar.
 */
export function AppWorkspaceShell({
  email,
  isAdmin = false,
  children,
  contentClassName,
  mainClassName,
}: AppWorkspaceShellProps) {
  const pathname = usePathname() || "/beranda";
  const router = useRouter();
  const { show } = useToast();
  const reduced = useReducedMotion();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarMenuOpen, setSidebarMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const sidebarMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  function handleReplayTour() {
    setDrawerOpen(false);
    setSidebarMenuOpen(false);
    if (pathname === "/beranda") {
      dispatchTourStart();
      return;
    }
    setPendingTourStart();
    triggerRouteTransition();
    router.push("/beranda");
  }

  useEffect(() => {
    if (!sidebarMenuOpen && !mobileMenuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        sidebarMenuOpen &&
        sidebarMenuRef.current &&
        !sidebarMenuRef.current.contains(target)
      ) {
        setSidebarMenuOpen(false);
      }
      if (
        mobileMenuOpen &&
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(target)
      ) {
        setMobileMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSidebarMenuOpen(false);
        setMobileMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [sidebarMenuOpen, mobileMenuOpen]);

  function handleToggleCollapse() {
    setSidebarMenuOpen(false);
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  async function handleSignOut() {
    setSigningOut(true);
    setSidebarMenuOpen(false);
    setMobileMenuOpen(false);
    setDrawerOpen(false);
    await createClient().auth.signOut({ scope: "local" });
    clearClientSessionStorage();
    show("Kamu sudah keluar.");
    triggerRouteTransition();
    router.replace("/");
    router.refresh();
  }

  function renderAccountMenuItems(closeMenu: () => void) {
    if (!email) return null;
    return (
      <>
        <div className="mb-1.5 flex items-center gap-3 rounded-xl bg-cloud/65 px-3 py-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-navy font-head text-sm font-bold text-white">
            {email.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-body text-xs font-semibold text-navy">
              {email}
            </p>
            <p className="font-mono text-xs text-ink-muted">Akun mahasiswa</p>
          </div>
        </div>

        <div className="flex flex-col gap-0.5">
          <Link
            role="menuitem"
            href="/akun#ringkasan-profil"
            onClick={closeMenu}
            className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 font-body text-sm font-medium text-navy transition-colors hover:bg-cloud"
          >
            <User className="size-4 shrink-0 text-action" aria-hidden="true" />
            Lihat profil
          </Link>

          <Link
            role="menuitem"
            href="/akun#edit-profil"
            onClick={closeMenu}
            className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 font-body text-sm font-medium text-navy transition-colors hover:bg-cloud"
          >
            <Pencil className="size-4 shrink-0 text-action" aria-hidden="true" />
            Edit profil
          </Link>

          <Link
            role="menuitem"
            href="/akun#keamanan-privasi"
            onClick={closeMenu}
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
      </>
    );
  }

  function renderNavGroups(
    isCompact: boolean,
    isDrawer: boolean,
    onNavigate?: () => void,
  ) {
    return (
      <nav
        aria-label="Navigasi utama"
        data-tour-target={!isDrawer ? "sidebar-nav" : undefined}
        className={cn(
          "flex flex-1 flex-col",
          isDrawer
            ? "gap-4 overflow-y-auto px-3 py-4"
            : "gap-3.5 overflow-hidden px-3 py-3",
        )}
      >
        {NAV_GROUPS.map((group) => (
          <div
            key={group.heading}
            data-tour-target={!isDrawer ? group.tourTarget : undefined}
            className="flex flex-col gap-0.5"
          >
            {!isCompact ? (
              <p className="px-3 pb-1 font-mono text-xs text-sky/70">
                {group.heading}
              </p>
            ) : (
              <span
                aria-hidden="true"
                className="mx-auto my-1 h-px w-6 bg-white/15"
              />
            )}

            {group.items.map((item) => {
              const active = isRouteActive(pathname, item.prefixes);
              const Icon = item.Icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={isCompact ? item.label : undefined}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-xl px-3 font-body text-sm transition-colors duration-150",
                    isDrawer ? "min-h-11" : "h-10",
                    isCompact && "justify-center px-2",
                    active
                      ? "bg-navy-2 font-semibold text-white ring-1 ring-sky/35"
                      : "font-medium text-cloud/85 hover:bg-white/10 hover:text-white",
                  )}
                >
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 bottom-2 left-0 w-1 rounded-r-pill bg-sky"
                    />
                  ) : null}
                  <Icon
                    className={cn(
                      "size-4 shrink-0 transition-colors",
                      active
                        ? "text-sky"
                        : "text-cloud/70 group-hover:text-sky",
                    )}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                  {!isCompact ? (
                    <>
                      <span className="min-w-0 flex-1 truncate">
                        {item.label}
                      </span>
                      {item.badge ? (
                        <span className="shrink-0 rounded-pill bg-white/10 px-2 py-0.5 font-mono text-xs text-sky">
                          {item.badge}
                        </span>
                      ) : null}
                    </>
                  ) : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    );
  }

  return (
    <div className="pf-print-unlock relative flex min-h-dvh w-full bg-cloud/35 lg:h-dvh lg:overflow-hidden">
      {/* Desktop Viewport-Locked Non-Scrolling Deep Navy Studio Sidebar */}
      <aside
        data-testid="workspace-sidebar"
        aria-label="Menu samping ruang kerja"
        className={cn(
          "pf-print-hide relative z-30 hidden h-full shrink-0 flex-col overflow-visible border-r border-white/10 bg-navy text-white transition-[width] duration-200 motion-reduce:transition-none lg:flex",
          collapsed ? "w-[78px]" : "w-[256px]",
        )}
      >
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-white/10 px-3",
            collapsed ? "justify-center" : "justify-between gap-2 pl-4",
          )}
        >
          {!collapsed ? (
            <Link
              href="/beranda"
              aria-label="INTERNSYNC Beranda"
              className="flex min-h-11 items-center rounded-lg pr-2"
            >
              <BrandLogo tone="dark" size="sm" />
            </Link>
          ) : null}

          <button
            type="button"
            data-testid="sidebar-collapse-toggle"
            aria-label={collapsed ? "Bentangkan menu samping" : "Lipat menu samping"}
            aria-expanded={!collapsed}
            onClick={handleToggleCollapse}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-cloud/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {renderNavGroups(collapsed, false)}

        {/* Bottom Utility + Integrated Account Popout Card */}
        <div className="shrink-0 border-t border-white/10 px-3 py-2.5">
          {isAdmin ? (
            <Link
              href="/admin"
              data-testid="sidebar-admin-link"
              title={collapsed ? "Pusat Tim" : undefined}
              className={cn(
                "mb-1 flex h-10 w-full items-center gap-3 rounded-xl px-3 font-body text-sm font-medium text-sky transition-colors hover:bg-white/10 hover:text-white",
                collapsed && "justify-center px-2",
              )}
            >
              <Shield className="size-4 shrink-0 text-sky" aria-hidden="true" />
              {!collapsed ? <span>Pusat Tim</span> : null}
            </Link>
          ) : null}

          <button
            type="button"
            data-testid="sidebar-guide-trigger"
            onClick={handleReplayTour}
            title={collapsed ? "Panduan alur" : undefined}
            className={cn(
              "flex h-10 w-full items-center gap-3 rounded-xl px-3 font-body text-sm font-medium text-cloud/85 transition-colors hover:bg-white/10 hover:text-white",
              collapsed && "justify-center px-2",
            )}
          >
            <HelpCircle className="size-4 shrink-0 text-sky" aria-hidden="true" />
            {!collapsed ? <span>Panduan alur</span> : null}
          </button>

          {email ? (
            <div ref={sidebarMenuRef} className="relative mt-1.5">
              <button
                type="button"
                data-testid="account-menu-trigger"
                aria-label="Menu akun"
                aria-haspopup="menu"
                aria-expanded={sidebarMenuOpen}
                title={collapsed ? email : undefined}
                onClick={() => setSidebarMenuOpen((open) => !open)}
                className={cn(
                  "flex min-h-12 w-full items-center gap-2.5 rounded-xl border p-1.5 text-left transition-colors duration-150",
                  collapsed && "justify-center px-1.5",
                  sidebarMenuOpen || pathname.startsWith("/akun")
                    ? "border-sky/40 bg-navy-2 text-white"
                    : "border-white/10 bg-white/5 text-cloud hover:border-white/20 hover:bg-white/10 hover:text-white",
                )}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-sky font-head text-xs font-bold text-navy">
                  {email.slice(0, 1).toUpperCase()}
                </span>
                {!collapsed ? (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-body text-xs font-semibold text-white">
                        {shortHandleFromEmail(email)}
                      </p>
                      <p className="truncate font-mono text-[11px] text-cloud/70">
                        {email}
                      </p>
                    </div>
                    <ChevronsUpDown
                      className="size-4 shrink-0 text-cloud/70"
                      aria-hidden="true"
                    />
                  </>
                ) : null}
              </button>

              <AnimatePresence>
                {sidebarMenuOpen ? (
                  <motion.div
                    key="sidebar-account-popout"
                    role="menu"
                    aria-label="Pilihan akun"
                    data-testid="account-menu-popout"
                    initial={
                      reduced
                        ? { opacity: 1, y: 0, scale: 1 }
                        : { opacity: 0, y: 6, scale: 0.96 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      reduced
                        ? { opacity: 0 }
                        : { opacity: 0, y: 4, scale: 0.97 }
                    }
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { duration: 0.16, ease: EASE_MENU }
                    }
                    className={cn(
                      "absolute z-50 w-64 overflow-hidden rounded-2xl border border-line-strong/85 bg-white p-2 text-navy shadow-float",
                      collapsed
                        ? "bottom-0 left-full ml-3 origin-bottom-left"
                        : "right-0 bottom-full left-0 mb-2 w-auto origin-bottom",
                    )}
                  >
                    {renderAccountMenuItems(() => setSidebarMenuOpen(false))}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          ) : (
            <Link
              href="/masuk"
              title={collapsed ? "Masuk akun" : undefined}
              className={cn(
                "mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky px-3 font-body text-xs font-bold text-navy transition-colors hover:bg-cloud",
                collapsed && "px-2",
              )}
            >
              <LogIn className="size-4 shrink-0" aria-hidden="true" />
              {!collapsed ? <span>Masuk akun</span> : null}
            </Link>
          )}
        </div>
      </aside>

      {/* Right Scrollable Workspace Column (Zero Desktop Top Bar) */}
      <div
        data-testid="workspace-scroll-pane"
        className={cn(
          "pf-print-unlock relative flex min-h-dvh min-w-0 flex-1 flex-col lg:h-full lg:min-h-0 lg:overflow-y-auto",
          contentClassName,
        )}
      >
        {/* Mobile-Only Compact Top Header (< 1024px) */}
        <header className="pf-print-hide sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-white/95 px-4 backdrop-blur-md sm:px-6 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              data-testid="mobile-menu-trigger"
              aria-label="Buka menu navigasi"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-white text-navy transition-colors hover:bg-cloud"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>

            <Link
              href="/beranda"
              aria-label="INTERNSYNC Beranda"
              className="flex min-h-11 shrink-0 items-center"
            >
              <BrandLogo tone="light" size="sm" />
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {email ? (
              <div ref={mobileMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  aria-label="Menu akun"
                  aria-haspopup="menu"
                  aria-expanded={mobileMenuOpen}
                  onClick={() => setMobileMenuOpen((open) => !open)}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1.5 rounded-pill border p-1 pr-2.5 transition-colors duration-150",
                    mobileMenuOpen
                      ? "border-action/60 bg-cloud"
                      : "border-line bg-white hover:border-line-strong hover:bg-cloud/60",
                  )}
                >
                  <span className="flex size-9 items-center justify-center rounded-pill bg-navy font-head text-sm font-bold text-white">
                    {email.slice(0, 1).toUpperCase()}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "size-4 text-ink-muted transition-transform duration-150 motion-reduce:transition-none",
                      mobileMenuOpen && "rotate-180 text-navy",
                    )}
                  />
                </button>

                <AnimatePresence>
                  {mobileMenuOpen ? (
                    <motion.div
                      key="mobile-account-popout"
                      role="menu"
                      aria-label="Pilihan akun"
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
                          : { duration: 0.16, ease: EASE_MENU }
                      }
                      className="absolute right-0 mt-2.5 w-64 origin-top-right overflow-hidden rounded-2xl border border-line-strong/85 bg-white p-2 shadow-float"
                    >
                      {renderAccountMenuItems(() => setMobileMenuOpen(false))}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            ) : (
              <Link
                href="/masuk"
                className="inline-flex min-h-11 shrink-0 items-center rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
              >
                Masuk
              </Link>
            )}
          </div>
        </header>

        {children ? (
          <main
            className={cn(
              "pf-print-main relative mx-auto w-full max-w-[1140px] flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12",
              mainClassName,
            )}
          >
            {children}
          </main>
        ) : null}

        <div className="pf-print-hide">
          <AppTabBar />
        </div>
      </div>

      {/* Mobile Left Deep Navy Navigation Drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          aria-label="Menu navigasi ruang kerja"
          className="flex w-[280px] max-w-[85vw] flex-col border-r border-white/10 bg-navy p-0 text-white lg:hidden"
        >
          <SheetHeader className="flex h-16 flex-row items-center justify-between gap-2 border-b border-white/10 px-4 py-0">
            <div className="flex items-center">
              <BrandLogo tone="dark" size="sm" />
              <SheetTitle className="sr-only">Menu navigasi INTERNSYNC</SheetTitle>
              <SheetDescription className="sr-only">
                Pilih halaman ruang kerja magang
              </SheetDescription>
            </div>
            <SheetClose asChild>
              <button
                type="button"
                aria-label="Tutup menu navigasi"
                className="inline-flex size-11 items-center justify-center rounded-xl text-cloud hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </SheetClose>
          </SheetHeader>

          {renderNavGroups(false, true, () => setDrawerOpen(false))}

          <div className="shrink-0 border-t border-white/10 p-3">
            {isAdmin ? (
              <Link
                href="/admin"
                data-testid="drawer-admin-link"
                onClick={() => setDrawerOpen(false)}
                className="mb-1 flex min-h-11 w-full items-center gap-3 rounded-xl px-3 font-body text-sm font-semibold text-sky hover:bg-white/10 hover:text-white"
              >
                <Shield className="size-4 shrink-0 text-sky" aria-hidden="true" />
                Pusat Tim
              </Link>
            ) : null}
            <button
              type="button"
              onClick={handleReplayTour}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 font-body text-sm font-medium text-cloud/85 hover:bg-white/10 hover:text-white"
            >
              <HelpCircle className="size-4 shrink-0 text-sky" aria-hidden="true" />
              Panduan alur
            </button>
            {email ? (
              <Link
                href="/akun"
                onClick={() => setDrawerOpen(false)}
                className="mt-1 flex min-h-11 items-center gap-3 rounded-xl px-3 font-body text-sm font-medium text-cloud/85 hover:bg-white/10 hover:text-white"
              >
                <User className="size-4 shrink-0 text-sky" aria-hidden="true" />
                Profil & Akun
              </Link>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      {/* Interactive 4-Step Spotlight Onboarding Tour (MAT-26C / G1.3) */}
      <SpotlightTour signedIn={Boolean(email)} />
    </div>
  );
}

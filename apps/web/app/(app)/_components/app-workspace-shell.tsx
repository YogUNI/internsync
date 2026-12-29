"use client";

import {
  ChevronDown,
  Compass,
  FileSearch,
  FolderKanban,
  HelpCircle,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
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
        badge: "Segera",
      },
      {
        href: "/bedah",
        label: "Bedah Lowongan",
        Icon: FileSearch,
        prefixes: ["/bedah", "/hasil", "/kelayakan"],
      },
      {
        href: "/portofolio",
        label: "Portofolio",
        Icon: FolderKanban,
        prefixes: ["/portofolio"],
        badge: "Segera",
      },
    ],
  },
  {
    heading: "Eksekusi",
    items: [
      {
        href: "/papan",
        label: "Papan Lamaran",
        Icon: LayoutGrid,
        prefixes: ["/papan", "/peta"],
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

const ROUTE_TITLES: readonly { prefix: string; title: string; subtitle: string }[] = [
  {
    prefix: "/beranda",
    title: "Beranda",
    subtitle: "Ringkasan persiapan magang dan akses cepat fitur",
  },
  {
    prefix: "/bedah",
    title: "Bedah Lowongan",
    subtitle: "Tempel teks, tautan publik, atau poster untuk membaca 17 syarat",
  },
  {
    prefix: "/hasil",
    title: "Lembar Bedah Lowongan",
    subtitle: "Periksa syarat hasil bacaan dan kutipan bukti aslinya",
  },
  {
    prefix: "/kelayakan",
    title: "Cek Kelayakan",
    subtitle: "Pencocokan syarat deterministik terhadap profilmu",
  },
  {
    prefix: "/papan",
    title: "Papan Lamaran",
    subtitle: "Pantau seluruh lamaran, tenggat, dan bandingkan posisi",
  },
  {
    prefix: "/peta",
    title: "Peta Persiapan",
    subtitle: "Daftar tugas mundur dari tenggat lamaranmu",
  },
  {
    prefix: "/latihan",
    title: "Ruang Latihan",
    subtitle: "Simulasi wawancara magang dan presentasi studi kasus 3D",
  },
  {
    prefix: "/lowongan",
    title: "Eksplor Magang",
    subtitle: "Info lowongan magang sesuai profil mahasiswa",
  },
  {
    prefix: "/portofolio",
    title: "Portofolio",
    subtitle: "Susun halaman portofolio publik dan ekspor PDF dari profilmu",
  },
  {
    prefix: "/akun",
    title: "Profil & Akun",
    subtitle: "Kelola data studi, keterampilan, CV lokal, dan privasi",
  },
];

const QUICK_GUIDE_STEPS = [
  {
    step: "1",
    title: "Lengkapi profil atau unggah CV",
    detail:
      "Isi program studi, semester, keterampilan, dan dokumen di menu Profil agar pemeriksaan kelayakan berjalan tepat.",
  },
  {
    step: "2",
    title: "Bedah lowongan magang",
    detail:
      "Tempel teks, tautan publik, atau poster di menu Bedah Lowongan untuk membaca 17 syarat lengkap dengan kutipan aslinya.",
  },
  {
    step: "3",
    title: "Jalankan Peta & Papan Lamaran",
    detail:
      "Pantau tenggat, checklist persiapan mundur, dan bandingkan 2 sampai 3 lowongan sekaligus di Papan Lamaran.",
  },
  {
    step: "4",
    title: "Latihan wawancara & tanya Asisten",
    detail:
      "Latih jawaban STAR di Ruang Latihan 3D, atau klik tombol Asisten di pojok kanan bawah kapan pun kamu butuh bantuan.",
  },
] as const;

const EASE_MENU: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SIDEBAR_STORAGE_KEY = "internsync_sidebar_collapsed_v1";

function isRouteActive(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function routeMetaFor(pathname: string): { title: string; subtitle: string } {
  const matched = ROUTE_TITLES.find(
    (entry) =>
      pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`),
  );
  return (
    matched ?? {
      title: "INTERNSYNC",
      subtitle: "Ruang kerja persiapan magang mahasiswa",
    }
  );
}

export type AppWorkspaceShellProps = {
  email: string | null;
  children?: ReactNode;
  contentClassName?: string;
  mainClassName?: string;
};

/**
 * Fixed Non-Scrolling Deep Navy Studio Sidebar Workspace Shell (MAT-26B / G1.2).
 * - Desktop (>= 1024px): Fixed viewport-locked Deep Navy sidebar (zero sidebar scrolling,
 *   all nav items + Panduan alur + Profil & Akun visible simultaneously even on 1366x768 laptops);
 *   only the right workspace content scrolls naturally.
 * - Mobile (< 1024px): Top bar with Deep Navy left drawer + 4-item bottom tab bar.
 */
export function AppWorkspaceShell({
  email,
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
  const [guideOpen, setGuideOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const meta = routeMetaFor(pathname);
  const hideBedahCta = pathname === "/bedah" || pathname.startsWith("/bedah/");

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

  function handleToggleCollapse() {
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
    setMenuOpen(false);
    setDrawerOpen(false);
    await createClient().auth.signOut({ scope: "local" });
    show("Kamu sudah keluar.");
    triggerRouteTransition();
    router.replace("/");
    router.refresh();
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
          <div key={group.heading} className="flex flex-col gap-0.5">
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
    <div className="flex min-h-dvh w-full bg-cloud/35 lg:h-dvh lg:overflow-hidden">
      {/* Desktop Viewport-Locked Non-Scrolling Deep Navy Studio Sidebar */}
      <aside
        data-testid="workspace-sidebar"
        aria-label="Menu samping ruang kerja"
        className={cn(
          "hidden h-full shrink-0 flex-col overflow-hidden border-r border-white/10 bg-navy text-white transition-[width] duration-200 motion-reduce:transition-none lg:flex",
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

        <div className="shrink-0 border-t border-white/10 px-3 py-2.5">
          <button
            type="button"
            data-testid="sidebar-guide-trigger"
            onClick={() => setGuideOpen(true)}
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
            <Link
              href="/akun"
              title={collapsed ? "Profil & Akun" : undefined}
              className={cn(
                "mt-0.5 flex h-10 items-center gap-3 rounded-xl px-3 font-body text-sm font-medium transition-colors",
                collapsed && "justify-center px-2",
                pathname.startsWith("/akun")
                  ? "bg-navy-2 text-white ring-1 ring-sky/35"
                  : "text-cloud/85 hover:bg-white/10 hover:text-white",
              )}
            >
              <User className="size-4 shrink-0 text-sky" aria-hidden="true" />
              {!collapsed ? (
                <span className="truncate">Profil & Akun</span>
              ) : null}
            </Link>
          ) : null}
        </div>
      </aside>

      {/* Right Scrollable Workspace Column (physically beside sidebar, impossible to overlap) */}
      <div
        data-testid="workspace-scroll-pane"
        className={cn(
          "flex min-h-dvh min-w-0 flex-1 flex-col lg:h-full lg:min-h-0 lg:overflow-y-auto",
          contentClassName,
        )}
      >
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-white/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              data-testid="mobile-menu-trigger"
              aria-label="Buka menu navigasi"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-white text-navy transition-colors hover:bg-cloud lg:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>

            <Link
              href="/beranda"
              aria-label="INTERNSYNC Beranda"
              className="flex min-h-11 shrink-0 items-center lg:hidden"
            >
              <BrandLogo tone="light" size="sm" />
            </Link>

            <div className="hidden min-w-0 flex-col lg:flex">
              <p className="truncate font-head text-sm font-bold text-navy">
                {meta.title}
              </p>
              <p className="truncate font-body text-xs text-ink-muted">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {!hideBedahCta ? (
              <Link
                href="/bedah"
                data-tour-target="bedah-cta"
                className="hidden min-h-11 items-center gap-1.5 rounded-pill bg-action px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover sm:inline-flex"
              >
                <Plus className="size-4" aria-hidden="true" />
                Bedah lowongan
              </Link>
            ) : null}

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
                    "inline-flex min-h-11 items-center gap-1.5 rounded-pill border p-1 pr-2.5 transition-colors duration-150",
                    menuOpen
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
                          : { duration: 0.16, ease: EASE_MENU }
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
              "mx-auto w-full max-w-[1140px] flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-12",
              mainClassName,
            )}
          >
            {children}
          </main>
        ) : null}

        <AppTabBar />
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
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setGuideOpen(true);
              }}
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

      {/* Functional Quick Orientation Dialog (upgraded to Spotlight Tour in G1.3) */}
      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent
          showCloseButton={false}
          data-testid="workspace-guide-dialog"
        >
          <DialogHeader>
            <DialogTitle>Alur cepat pakai INTERNSYNC</DialogTitle>
            <DialogDescription>
              Ikuti empat langkah berurutan ini untuk menyiapkan lamaran magangmu
              tanpa bingung.
            </DialogDescription>
          </DialogHeader>
          <ol className="flex flex-col gap-2.5">
            {QUICK_GUIDE_STEPS.map((item) => (
              <li
                key={item.step}
                className="flex items-start gap-3 rounded-xl border border-line bg-cloud/45 p-3"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-navy font-mono text-xs font-semibold text-sky">
                  {item.step}
                </span>
                <div className="min-w-0">
                  <p className="font-head text-xs font-semibold text-navy">
                    {item.title}
                  </p>
                  <p className="mt-0.5 font-body text-xs leading-relaxed text-ink-muted">
                    {item.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="inline-flex min-h-11 items-center justify-center rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
            >
              Mengerti
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

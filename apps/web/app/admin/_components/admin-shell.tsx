"use client";

import {
  Activity,
  ArrowLeft,
  BriefcaseBusiness,
  ClipboardList,
  Cpu,
  LogOut,
  Menu,
  MessageSquareHeart,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  TrendingUp,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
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
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type AdminNavItem = {
  href: string;
  label: string;
  Icon: typeof Activity;
  exact?: boolean;
};

type AdminNavGroup = {
  heading: string;
  items: readonly AdminNavItem[];
};

const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    heading: "Pemantauan",
    items: [
      { href: "/admin", label: "Ikhtisar", Icon: Activity, exact: true },
      { href: "/admin/pertumbuhan", label: "Pertumbuhan", Icon: TrendingUp },
      { href: "/admin/ai", label: "Telemetri AI", Icon: Cpu },
    ],
  },
  {
    heading: "Kurasi & Suara",
    items: [
      {
        href: "/admin/lowongan",
        label: "Kurator Lowongan",
        Icon: BriefcaseBusiness,
      },
      {
        href: "/admin/umpan-balik",
        label: "Umpan Balik",
        Icon: MessageSquareHeart,
      },
    ],
  },
  {
    heading: "Sistem",
    items: [
      { href: "/admin/operasi", label: "Operasi & Audit", Icon: ClipboardList },
    ],
  },
];

function isAdminRouteActive(pathname: string, item: AdminNavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function shortHandle(email: string): string {
  const local = email.split("@")[0] || email;
  return local.charAt(0).toUpperCase() + local.slice(1);
}

export type AdminShellProps = {
  email: string;
  children: ReactNode;
};

export function AdminShell({ email, children }: AdminShellProps) {
  const pathname = usePathname() || "/admin";
  const router = useRouter();
  const { show } = useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    setDrawerOpen(false);
    await createClient().auth.signOut({ scope: "local" });
    clearClientSessionStorage();
    show("Kamu sudah keluar dari Pusat Tim.");
    triggerRouteTransition();
    router.replace("/");
    router.refresh();
  }

  function renderNavLinks(isCompact: boolean, onNavigate?: () => void) {
    return (
      <nav
        aria-label="Navigasi Pusat Tim"
        className="flex flex-1 flex-col gap-4 overflow-hidden px-3 py-4"
      >
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.heading} className="flex flex-col gap-1">
            {!isCompact ? (
              <p className="px-3 pb-1 font-mono text-[11px] font-medium tracking-wider text-sky/75 uppercase">
                {group.heading}
              </p>
            ) : (
              <span
                aria-hidden="true"
                className="mx-auto my-1 h-px w-6 bg-white/15"
              />
            )}

            {group.items.map((item) => {
              const active = isAdminRouteActive(pathname, item);
              const Icon = item.Icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={isCompact ? item.label : undefined}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                  className={cn(
                    "group relative flex min-h-11 items-center gap-3 rounded-xl px-3 font-body text-sm transition-colors duration-150",
                    isCompact && "justify-center px-2",
                    active
                      ? "bg-navy-2 font-semibold text-white ring-1 ring-sky/40"
                      : "font-medium text-cloud/85 hover:bg-white/10 hover:text-white",
                  )}
                >
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 bottom-2 left-0 w-1 rounded-r-pill bg-sky"
                    />
                  ) : null}
                  <span
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors",
                      active
                        ? "bg-action/30 text-sky"
                        : "text-cloud/75 group-hover:text-sky",
                    )}
                  >
                    <Icon className="size-4" strokeWidth={1.85} aria-hidden="true" />
                  </span>
                  {!isCompact ? (
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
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
    <div
      data-testid="admin-shell"
      className="relative flex min-h-dvh w-full bg-cloud/55 lg:h-dvh lg:overflow-hidden"
    >
      {/* Desktop Viewport-Locked Deep Navy Admin Sidebar */}
      <aside
        data-testid="admin-sidebar"
        aria-label="Menu samping Pusat Tim"
        className={cn(
          "relative z-30 hidden h-full shrink-0 flex-col overflow-visible border-r border-white/10 bg-navy text-white transition-[width] duration-200 motion-reduce:transition-none lg:flex",
          collapsed ? "w-[78px]" : "w-[260px]",
        )}
      >
        <div
          className={cn(
            "flex shrink-0 flex-col border-b border-white/10 px-3 py-3.5",
            collapsed ? "items-center" : "gap-2.5 pl-4",
          )}
        >
          <div
            className={cn(
              "flex w-full items-center",
              collapsed ? "justify-center" : "justify-between gap-2",
            )}
          >
            {!collapsed ? (
              <Link
                href="/admin"
                aria-label="INTERNSYNC Pusat Tim"
                className="flex min-h-11 items-center rounded-lg pr-2"
              >
                <BrandLogo tone="dark" size="sm" />
              </Link>
            ) : null}

            <button
              type="button"
              data-testid="admin-sidebar-collapse-toggle"
              aria-label={
                collapsed ? "Bentangkan menu Pusat Tim" : "Lipat menu Pusat Tim"
              }
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((prev) => !prev)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-cloud/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {!collapsed ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-navy-2/90 px-2.5 py-1.5">
              <span className="font-mono text-[11px] font-semibold tracking-wider text-sky">
                PUSAT TIM
              </span>
              <span className="inline-flex items-center gap-1 rounded-pill bg-ok/20 px-2 py-0.5 font-mono text-[10px] font-medium text-cloud">
                <ShieldCheck className="size-3 text-sky" aria-hidden="true" />
                Zero-PII
              </span>
            </div>
          ) : null}
        </div>

        {renderNavLinks(collapsed)}

        {/* Bottom Utility: Return to Student Workspace + Admin Account Card */}
        <div className="shrink-0 space-y-2 border-t border-white/10 px-3 py-3">
          <Link
            href="/beranda"
            title={collapsed ? "Ke Ruang Mahasiswa" : undefined}
            className={cn(
              "flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 font-body text-xs font-semibold text-cloud transition-colors hover:border-sky/40 hover:bg-white/10 hover:text-white",
              collapsed && "justify-center px-2",
            )}
          >
            <ArrowLeft className="size-4 shrink-0 text-sky" aria-hidden="true" />
            {!collapsed ? (
              <span className="truncate">Ke Ruang Mahasiswa</span>
            ) : null}
          </Link>

          <div
            className={cn(
              "flex items-center gap-2.5 rounded-xl border border-white/15 bg-navy-2 p-2",
              collapsed && "flex-col justify-center",
            )}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky font-head text-xs font-bold text-navy">
              {email.slice(0, 1).toUpperCase()}
            </span>
            {!collapsed ? (
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate font-body text-xs font-semibold text-white">
                    {shortHandle(email)}
                  </p>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-sky">
                    Admin
                  </span>
                </div>
                <p className="truncate font-mono text-[11px] text-cloud/70">
                  {email}
                </p>
              </div>
            ) : null}
            <button
              type="button"
              aria-label="Keluar dari akun tim"
              title="Keluar"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-cloud/80 transition-colors hover:bg-danger/25 hover:text-white disabled:opacity-50"
            >
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Right Scrollable Admin Content Pane */}
      <div
        data-testid="admin-scroll-pane"
        className="relative flex min-h-dvh min-w-0 flex-1 flex-col lg:h-full lg:min-h-0 lg:overflow-y-auto"
      >
        {/* Mobile-Only Compact Top Bar (< 1024px) */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-line bg-white px-4 sm:px-6 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              data-testid="admin-mobile-menu-trigger"
              aria-label="Buka menu Pusat Tim"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-white text-navy transition-colors hover:bg-cloud"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            <Link
              href="/admin"
              aria-label="INTERNSYNC Pusat Tim"
              className="flex min-h-11 shrink-0 items-center gap-2"
            >
              <BrandLogo tone="light" size="sm" />
              <span className="rounded-md bg-navy px-2 py-0.5 font-mono text-[11px] font-medium text-sky">
                TIM
              </span>
            </Link>
          </div>

          <span
            data-testid="admin-zero-pii-badge-mobile"
            className="inline-flex items-center gap-1.5 rounded-pill border border-ok/30 bg-ok-bg px-2.5 py-1 font-mono text-[11px] font-medium text-ok"
          >
            <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Zero-PII</span>
          </span>
        </header>

        <main className="relative mx-auto w-full max-w-[1200px] flex-1 px-4 pt-6 pb-12 sm:px-6 lg:px-8 lg:pt-8">
          {children}
        </main>
      </div>

      {/* Mobile Left Deep Navy Drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          aria-label="Menu navigasi Pusat Tim"
          className="flex w-[280px] max-w-[85vw] flex-col border-r border-white/10 bg-navy p-0 text-white lg:hidden"
        >
          <SheetHeader className="flex h-16 flex-row items-center justify-between gap-2 border-b border-white/10 px-4 py-0">
            <div className="flex items-center gap-2">
              <BrandLogo tone="dark" size="sm" />
              <span className="rounded-md bg-navy-2 px-2 py-0.5 font-mono text-[11px] text-sky">
                TIM
              </span>
              <SheetTitle className="sr-only">Menu Pusat Tim INTERNSYNC</SheetTitle>
              <SheetDescription className="sr-only">
                Navigasi panel operasional Zero-PII tim internal
              </SheetDescription>
            </div>
            <SheetClose asChild>
              <button
                type="button"
                aria-label="Tutup menu Pusat Tim"
                className="inline-flex size-11 items-center justify-center rounded-xl text-cloud hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </SheetClose>
          </SheetHeader>

          {renderNavLinks(false, () => setDrawerOpen(false))}

          <div className="shrink-0 space-y-1.5 border-t border-white/10 p-3">
            <Link
              href="/beranda"
              onClick={() => setDrawerOpen(false)}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 font-body text-sm font-medium text-cloud/85 hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="size-4 shrink-0 text-sky" aria-hidden="true" />
              Ke Ruang Mahasiswa
            </Link>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 font-body text-sm font-semibold text-cloud/85 hover:bg-danger/20 hover:text-white disabled:opacity-50"
            >
              <LogOut className="size-4 shrink-0 text-sky" aria-hidden="true" />
              {signingOut ? "Keluar..." : "Keluar"}
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** Shared editorial page header used by all 5 `/admin/*` pages. */
export function AdminPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 border-b border-line-strong/70 pb-5 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0 max-w-2xl space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider text-action uppercase">
            <span className="size-1.5 rounded-pill bg-action" aria-hidden="true" />
            Pusat Tim · Operasional
          </span>
          <span
            data-testid="admin-zero-pii-badge"
            className="inline-flex items-center gap-1.5 rounded-pill border border-ok/30 bg-ok-bg px-2.5 py-0.5 font-mono text-[11px] font-medium text-ok"
          >
            <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
            Mode Zero-PII Aktif
          </span>
        </div>
        <h1 className="font-head text-2xl font-bold tracking-tight text-navy sm:text-[26px]">
          {title}
        </h1>
        <p className="font-body text-sm leading-relaxed text-ink-muted">
          {description}
        </p>
      </div>

      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

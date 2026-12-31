"use client";

import { FileSearch, Home, LayoutGrid, Mic } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const tabs = [
  { href: "/beranda", label: "Beranda", Icon: Home, prefixes: ["/beranda"] },
      {
        href: "/bedah",
        label: "Bedah",
        Icon: FileSearch,
        prefixes: ["/bedah", "/hasil"],
      },
      {
        href: "/papan",
        label: "Papan",
        Icon: LayoutGrid,
        prefixes: ["/papan", "/kelayakan", "/peta"],
      },
  { href: "/latihan", label: "Latihan", Icon: Mic, prefixes: ["/latihan"] },
] as const;

export function AppTabBar() {
  const pathname = usePathname() || "/beranda";

  return (
    <nav
      aria-label="Navigasi bawah"
      data-tour-target="mobile-tab-bar"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <div className="grid grid-cols-4">
        {tabs.map(({ href, label, Icon, prefixes }) => {
          const active = prefixes.some(
            (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
          );
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-1 font-body text-xs transition-colors",
                active ? "font-semibold text-action" : "text-ink-muted",
              )}
            >
              <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

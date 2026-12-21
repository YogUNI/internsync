"use client";

import { Home, LayoutGrid, Mic, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/beranda", label: "Beranda", Icon: Home },
  { href: "/papan", label: "Papan", Icon: LayoutGrid },
  { href: "/latihan", label: "Latihan", Icon: Mic },
  { href: "/akun", label: "Akun", Icon: User },
];

export function AppTabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi bawah"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      <div className="grid grid-cols-4">
        {tabs.map(({ href, label, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 font-body text-xs ${
                active ? "text-action" : "text-ink-muted"
              }`}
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
"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/beranda", label: "Beranda", prefixes: ["/beranda", "/kelayakan"] },
  { href: "/papan", label: "Papan", prefixes: ["/papan", "/peta"] },
  { href: "/latihan", label: "Latihan", prefixes: ["/latihan"] },
];

export function AppHeader({ email }: { email: string | null }) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-10 border-b border-line bg-white">
      <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/beranda" className="flex min-h-11 items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-sm bg-navy">
            <RefreshCw
              className="size-4 text-sky"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </span>
          <span className="font-head text-base tracking-wide text-navy">
            INTERNSYNC
          </span>
        </Link>

        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 sm:flex">
          {links.map((link) => {
            const active = link.prefixes.some(
              (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
            );
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center rounded-sm px-3 font-body text-sm transition-colors ${
                  active
                    ? "bg-cloud font-semibold text-navy"
                    : "text-ink-muted hover:text-navy"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {email ? (
          <Link
            href="/akun"
            aria-label="Akun"
            className="flex size-11 items-center justify-center rounded-pill bg-navy font-head text-sm text-white"
          >
            {email.slice(0, 1).toUpperCase()}
          </Link>
        ) : (
          <Link
            href="/masuk"
            className="flex min-h-11 items-center rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
          >
            Masuk
          </Link>
        )}
      </div>
    </header>
  );
}
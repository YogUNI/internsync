"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";

const links = [
  { href: "/beranda", label: "Beranda", prefixes: ["/beranda", "/kelayakan"] },
  { href: "/papan", label: "Papan", prefixes: ["/papan", "/peta"] },
  { href: "/latihan", label: "Latihan", prefixes: ["/latihan"] },
];

export function AppHeader({ email }: { email: string | null }) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white">
      <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/beranda"
          aria-label="INTERNSYNC Beranda"
          className="flex min-h-11 items-center rounded-sm pr-1"
        >
          <BrandLogo tone="light" size="md" />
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
                className={`flex min-h-11 items-center rounded-sm px-3.5 font-body text-sm transition-colors ${
                  active
                    ? "bg-cloud font-semibold text-navy"
                    : "text-ink-muted hover:bg-cloud/60 hover:text-navy"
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
            className="flex size-11 items-center justify-center rounded-pill bg-navy font-head text-sm text-white transition-transform hover:scale-[1.03]"
          >
            {email.slice(0, 1).toUpperCase()}
          </Link>
        ) : (
          <Button asChild variant="primary" size="sm">
            <Link href="/masuk">Masuk</Link>
          </Button>
        )}
      </div>
    </header>
  );
}
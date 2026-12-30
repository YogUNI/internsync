import { ArrowRight, FolderKanban, Lock } from "lucide-react";
import Link from "next/link";

import { BrandLogo } from "@/components/brand/brand-logo";

/**
 * Polite 404 screen for unpublished drafts or unknown `/p/[slug]` URLs.
 * Never reveals whether a student account or private draft exists (UU PDP).
 */
export default function PublicPortfolioNotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-cloud/45">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-8">
          <Link href="/" aria-label="Beranda INTERNSYNC" className="flex min-h-11 items-center">
            <BrandLogo tone="light" size="sm" />
          </Link>
          <Link
            href="/portofolio"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-action px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover"
          >
            <FolderKanban className="size-3.5" aria-hidden="true" />
            Studio Portofolio
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl border border-line bg-white text-action shadow-card">
          <Lock className="size-6" aria-hidden="true" />
        </span>

        <h1 className="mt-5 font-head text-2xl font-bold tracking-tight text-navy sm:text-3xl">
          Portofolio belum tersedia
        </h1>
        <p className="mt-2.5 font-body text-sm leading-relaxed text-ink-muted">
          Tautan portofolio yang kamu buka belum dipublikasikan oleh pemiliknya
          atau alamatnya sudah berubah.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/portofolio"
            className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
          >
            <span>Buat portofolio milikmu</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-pill border border-line bg-white px-5 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
          >
            Kembali ke beranda
          </Link>
        </div>
      </main>
    </div>
  );
}

"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import Link from "next/link";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[75vh] w-full max-w-xl flex-col items-center justify-center gap-6 px-4 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-lg border border-danger/30 bg-danger-bg text-danger">
        <AlertTriangle className="size-7" aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-2">
        <p className="font-mono text-xs font-semibold text-danger">
          Terjadi kendala sementara
        </p>
        <h1 className="font-head text-2xl text-navy">
          Halaman belum bisa dimuat
        </h1>
        <p className="font-body text-sm leading-relaxed text-ink-muted">
          Ada gangguan tak terduga saat memuat layar ini. Data akunmu tetap
          aman; coba muat ulang atau kembali ke beranda.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Coba muat ulang
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-sm border border-line bg-white px-5 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
        >
          Ke beranda
        </Link>
      </div>
    </main>
  );
}

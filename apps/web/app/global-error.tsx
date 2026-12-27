"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body className="flex min-h-screen flex-col items-center justify-center bg-cloud px-4 py-12 text-center font-body text-ink">
        <div className="flex max-w-md flex-col items-center gap-4 rounded-lg border border-line bg-white p-6 shadow-card">
          <h1 className="font-head text-xl text-navy">
            Aplikasi mengalami gangguan
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            Maaf, terjadi kendala sistem. Coba muat ulang halaman ini beberapa
            saat lagi.
          </p>
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center rounded-sm bg-action px-5 text-sm font-semibold text-white hover:bg-action-hover"
          >
            Muat ulang
          </button>
        </div>
      </body>
    </html>
  );
}

import { Suspense } from "react";

import { requireUser } from "@/lib/auth/require-user";

async function LatihanContent() {
  await requireUser("/latihan");

  return (
    <section className="flex flex-col gap-4">
      <p className="font-mono text-xs tracking-wide text-ink-muted">Latihan</p>
      <h1 className="font-head text-3xl text-navy">Ruang Latihan</h1>
      <p className="max-w-xl font-body text-base text-ink-muted">
        Simulasi wawancara dengan penguji virtual menyusul di Fase 8.
      </p>
    </section>
  );
}

export default function LatihanPage() {
  return (
    <Suspense fallback={<p className="font-body text-sm text-ink-muted">Memuat latihan…</p>}>
      <LatihanContent />
    </Suspense>
  );
}
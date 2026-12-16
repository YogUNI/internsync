import { Suspense } from "react";

import { requireUser } from "@/lib/auth/require-user";

async function PapanContent() {
  await requireUser("/papan");

  return (
    <section className="flex flex-col gap-4">
      <p className="font-mono text-xs tracking-wide text-ink-muted">Papan</p>
      <h1 className="font-head text-3xl text-navy">Papan lamaran</h1>
      <p className="max-w-xl font-body text-base text-ink-muted">
        Kolom status dan kartu lamaran menyusul di Fase 5.
      </p>
    </section>
  );
}

export default function PapanPage() {
  return (
    <Suspense fallback={<p className="font-body text-sm text-ink-muted">Memuat papan…</p>}>
      <PapanContent />
    </Suspense>
  );
}
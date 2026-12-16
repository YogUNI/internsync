import { Suspense } from "react";

import { requireUser } from "@/lib/auth/require-user";

async function AkunContent() {
  const user = await requireUser("/akun");

  return (
    <section className="flex flex-col gap-4">
      <p className="font-mono text-xs tracking-wide text-ink-muted">Akun</p>
      <h1 className="font-head text-3xl text-navy">Akun dan privasi</h1>
      <p className="max-w-xl font-body text-base text-ink-muted">
        Masuk sebagai {user.email}. Profil, persetujuan, ekspor, dan hapus akun
        menyusul di Fase 1.5 dan 6.
      </p>
    </section>
  );
}

export default function AkunPage() {
  return (
    <Suspense fallback={<p className="font-body text-sm text-ink-muted">Memuat akun…</p>}>
      <AkunContent />
    </Suspense>
  );
}
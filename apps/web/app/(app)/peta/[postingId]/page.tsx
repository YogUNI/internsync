import { Suspense } from "react";
import { connection } from "next/server";

import { requireUser } from "@/lib/auth/require-user";

async function PetaContent({ params }: { params: Promise<{ postingId: string }> }) {
  await connection();
  const { postingId } = await params;
  await requireUser(`/peta/${postingId}`);

  return (
    <section className="flex flex-col gap-4">
      <p className="font-mono text-xs tracking-wide text-ink-muted">Peta persiapan</p>
      <h1 className="font-head text-3xl text-navy">Peta persiapanmu</h1>
      <p className="max-w-xl font-body text-base text-ink-muted">
        Jalur tenggat dan daftar tugas untuk lowongan ini menyusul di Fase 5. Hasil
        kelayakan yang kamu lihat sebelumnya sudah tersimpan di akunmu.
      </p>
      <p className="font-body text-xs text-ink-muted">
        ID lowongan: <span className="font-mono">{postingId}</span>
      </p>
    </section>
  );
}

export default function PetaPage({
  params,
}: {
  params: Promise<{ postingId: string }>;
}) {
  return (
    <Suspense
      fallback={<p className="font-body text-sm text-ink-muted">Memuat peta…</p>}
    >
      <PetaContent params={params} />
    </Suspense>
  );
}
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

async function BerandaContent() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <section className="flex flex-col gap-4">
      <p className="font-mono text-xs tracking-wide text-ink-muted">Beranda</p>
      <h1 className="max-w-xl font-head text-3xl leading-tight text-navy">
        Tempel lowongan, kami bacakan syaratnya.
      </h1>
      <p className="max-w-xl font-body text-base text-ink-muted">
        {user
          ? `Halo, ${user.email}. Formulir tempel lowongan menyusul di Fase 3.`
          : "Kamu sedang mode tamu. Masuk untuk menyimpan lamaran dan mengatur pengingat."}
      </p>
      {user ? null : (
        <Link
          href="/masuk"
          className="flex min-h-11 w-fit items-center rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
        >
          Masuk
        </Link>
      )}
    </section>
  );
}

export default function BerandaPage() {
  return (
    <Suspense
      fallback={<p className="font-body text-sm text-ink-muted">Memuat beranda…</p>}
    >
      <BerandaContent />
    </Suspense>
  );
}
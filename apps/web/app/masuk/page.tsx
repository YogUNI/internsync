import { Suspense } from "react";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

async function SessionNote() {
  // Defers to request time so `next build` does not need a live Supabase.
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <p className="max-w-md font-body text-base text-ink-muted">
      {user?.email
        ? `Masuk sebagai ${user.email}.`
        : "Belum masuk. Formulir tautan email menyusul di langkah 1.2."}
    </p>
  );
}

export default function MasukPage() {
  return (
    <main className="flex flex-1 flex-col items-start justify-center gap-3 px-6 py-12 sm:px-10">
      <h1 className="font-head text-3xl text-navy">Masuk</h1>
      <Suspense
        fallback={
          <p className="max-w-md font-body text-base text-ink-muted">
            Memeriksa sesi…
          </p>
        }
      >
        <SessionNote />
      </Suspense>
    </main>
  );
}
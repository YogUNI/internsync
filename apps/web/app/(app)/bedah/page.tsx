import { CheckCircle2, FileSearch, ShieldCheck } from "lucide-react";
import { Suspense } from "react";
import { connection } from "next/server";

import { S0Workbench } from "@/app/_components/s0-workbench";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/server";

const STEPS = [
  {
    num: "1",
    label: "Tempel teks, tautan publik, atau unggah poster lowongan",
  },
  {
    num: "2",
    label: "Periksa 17 bidang syarat lengkap dengan kutipan aslinya",
  },
  {
    num: "3",
    label: "Cek kelayakan deterministik dan susun Peta Persiapan",
  },
] as const;

async function BedahContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <section className="flex flex-col gap-6 pb-8">
      <header className="rounded-[24px] border border-line bg-white p-6 sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="font-head text-2xl font-bold tracking-tight text-navy sm:text-3xl">
              Bedah Lowongan Magang
            </h1>
            <p className="max-w-2xl font-body text-sm leading-relaxed text-ink-muted">
              Masukkan info lowongan magang dari teks, tautan publik, atau foto
              poster. Sistem membacakan 17 bidang syarat beserta kutipan asli
              tanpa menebak bidang yang tidak tertulis.
            </p>
          </div>
          <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-line bg-cloud/55 px-3.5 py-2 font-body text-xs text-navy">
            <ShieldCheck className="size-4 shrink-0 text-action" aria-hidden="true" />
            <span>Profil dan CV tidak dikirim ke AI</span>
          </div>
        </div>

        <ol className="mt-5 grid gap-2.5 border-t border-line pt-4 sm:grid-cols-3">
          {STEPS.map((item) => (
            <li
              key={item.num}
              className="flex items-start gap-2.5 rounded-xl bg-cloud/40 px-3.5 py-2.5"
            >
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-navy font-mono text-xs font-semibold text-sky">
                {item.num}
              </span>
              <span className="font-body text-xs leading-relaxed text-navy">
                {item.label}
              </span>
            </li>
          ))}
        </ol>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="min-w-0">
          <S0Workbench signedIn={Boolean(user)} />
        </div>

        <aside className="flex flex-col gap-4 rounded-[24px] border border-line bg-white p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <FileSearch className="size-4 text-action" aria-hidden="true" />
            <h2 className="font-head text-sm font-bold text-navy">
              Tips agar hasil bedah makin akurat
            </h2>
          </div>
          <ul className="flex flex-col gap-3">
            <li className="flex items-start gap-2.5 font-body text-xs leading-relaxed text-ink-muted">
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0 text-ok"
                aria-hidden="true"
              />
              <span>
                Sertakan bagian kualifikasi, tenggat pendaftaran, dan cara
                melamar saat menyalin teks lowongan.
              </span>
            </li>
            <li className="flex items-start gap-2.5 font-body text-xs leading-relaxed text-ink-muted">
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0 text-ok"
                aria-hidden="true"
              />
              <span>
                Untuk poster dari Instagram atau grup kampus, pastikan tulisan
                terbaca jelas. Foto dari kamera HP akan dikompres otomatis di
                browsermu.
              </span>
            </li>
            <li className="flex items-start gap-2.5 font-body text-xs leading-relaxed text-ink-muted">
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0 text-ok"
                aria-hidden="true"
              />
              <span>
                Jika sebuah tautan membutuhkan login (seperti portal tertutup),
                cukup salin teksnya lalu tempel di tab Teks.
              </span>
            </li>
          </ul>
        </aside>
      </div>
    </section>
  );
}

export default function BedahPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6" aria-busy="true" aria-label="Memuat halaman bedah lowongan">
          <Skeleton className="h-44 w-full rounded-[24px]" />
          <Skeleton className="h-80 w-full rounded-[24px]" />
        </div>
      }
    >
      <BedahContent />
    </Suspense>
  );
}

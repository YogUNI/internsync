import { ArrowLeft, CheckCircle2, RefreshCw, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { authCopy } from "@/lib/copy/auth";

import { MasukForm } from "./masuk-form";

const GUARANTEES = [
  "Profil dan emailmu tidak pernah dikirim ke penyedia AI.",
  "Simpan hasil bedah, cek kelayakan, dan pantau papan lamaran.",
  "Ekspor atau hapus seluruh datamu kapan saja dari halaman Akun.",
] as const;

export default function MasukPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-cloud">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex min-h-11 items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-sm bg-navy">
              <RefreshCw
                className="size-4 text-sky"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </span>
            <span className="font-head text-base tracking-wide text-navy">
              INTERNSYNC
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-body text-sm font-medium text-ink-muted transition-colors hover:text-navy"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Beranda
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 items-center px-4 py-10 sm:px-6">
        <div className="grid w-full overflow-hidden rounded-lg border border-line bg-white shadow-card lg:grid-cols-[46%_54%]">
          <aside className="relative flex flex-col justify-between gap-6 bg-navy p-6 text-white sm:p-8">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3 right-3 size-4 border-t-2 border-r-2 border-sky/50"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 left-3 size-4 border-b-2 border-l-2 border-sky/50"
            />

            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <Image
                  src="/images/mascot/owl-vault.jpg"
                  alt="Maskot menjaga keamanan akun dan data pribadimu"
                  width={68}
                  height={68}
                  className="size-16 shrink-0 rounded-md border border-white/15 object-cover"
                />
                <span className="inline-flex items-center gap-1.5 rounded-pill border border-white/15 bg-navy-2 px-3 py-1 font-mono text-xs text-sky">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Tanpa kata sandi
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <p className="font-mono text-xs tracking-wide text-sky">
                  {authCopy.eyebrow}
                </p>
                <h1 className="font-head text-2xl leading-tight text-white sm:text-3xl">
                  {authCopy.title}
                </h1>
                <p className="font-body text-sm leading-relaxed text-cloud">
                  {authCopy.intro}
                </p>
              </div>
            </div>

            <ul className="flex flex-col gap-2.5 border-t border-white/15 pt-5">
              {GUARANTEES.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 font-body text-xs leading-relaxed text-cloud"
                >
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-sky"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </aside>

          <div className="flex flex-col justify-center gap-5 p-6 sm:p-8">
            <Suspense
              fallback={
                <div className="flex flex-col gap-3">
                  <Skeleton className="h-5 w-28" />
                  <Skeleton className="h-11 w-full" />
                  <Skeleton className="h-11 w-full" />
                </div>
              }
            >
              <MasukForm />
            </Suspense>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <p className="font-body text-xs leading-relaxed text-ink-muted">
                Dengan masuk, kamu setuju pada cara kami menjaga datamu.
              </p>
              <Link
                href="/privasi"
                className="inline-flex min-h-11 items-center rounded-sm px-2 font-body text-xs font-semibold text-action underline hover:bg-cloud"
              >
                Baca kebijakan privasi
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

import { ArrowLeft, Compass } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[75vh] w-full max-w-xl flex-col items-center justify-center gap-6 px-4 py-12 text-center">
      <Image
        src="/images/mascot/owl-think.jpg"
        alt="Maskot burung hantu mencari halaman yang hilang"
        width={120}
        height={120}
        className="size-28 rounded-lg border border-line object-cover shadow-card"
      />
      <div className="flex flex-col gap-2">
        <p className="inline-flex items-center justify-center gap-1.5 font-mono text-xs font-semibold text-action">
          <Compass className="size-3.5" aria-hidden="true" />
          404 · Halaman tidak ditemukan
        </p>
        <h1 className="font-head text-2xl text-navy sm:text-3xl">
          Halaman yang kamu cari tidak ada
        </h1>
        <p className="font-body text-sm leading-relaxed text-ink-muted">
          Tautan mungkin sudah berubah atau lowongan sudah dihapus. Kamu bisa
          kembali ke beranda atau membuka papan lamaranmu.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke beranda
        </Link>
        <Link
          href="/papan"
          className="inline-flex min-h-11 items-center rounded-sm border border-line bg-white px-5 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
        >
          Buka papan lamaran
        </Link>
      </div>
    </main>
  );
}

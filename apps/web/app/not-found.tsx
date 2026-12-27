import { ArrowLeft, Compass } from "lucide-react";
import Link from "next/link";

import { Mascot } from "@/components/brand/mascot";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[75vh] w-full max-w-xl flex-col items-center justify-center gap-5 px-4 py-12 text-center">
      <Mascot
        pose="sad"
        alt="Maskot INTERNSYNC mencari halaman yang tidak ditemukan"
        size={156}
        priority
        className="w-36"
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
        <Button asChild variant="primary">
          <Link href="/">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Kembali ke beranda
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/papan">Buka papan lamaran</Link>
        </Button>
      </div>
    </main>
  );
}

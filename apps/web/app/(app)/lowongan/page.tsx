import { ArrowRight, Compass, FileSearch, UserCog } from "lucide-react";
import Link from "next/link";

export default function LowonganPreviewPage() {
  return (
    <section className="flex flex-col gap-6 pb-8">
      <header className="rounded-[24px] bg-navy p-6 text-white sm:p-8">
        <div className="flex flex-col gap-3">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-pill border border-white/15 bg-navy-2 px-3 py-1 font-mono text-xs text-sky">
            <Compass className="size-3.5" aria-hidden="true" />
            Segera hadir di tahap berikutnya
          </span>
          <h1 className="font-head text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Eksplor Magang Sesuai Profilmu
          </h1>
          <p className="max-w-2xl font-body text-sm leading-relaxed text-cloud/90">
            Halaman ini sedang disiapkan untuk menampilkan daftar lowongan
            magang Indonesia nyata yang otomatis dicocokkan dengan jurusan,
            semester, dan keterampilanmu, lengkap dengan tautan sumber asli dan
            pencarian lewat Asisten Chatbot.
          </p>
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col justify-between gap-4 rounded-[20px] border border-line bg-white p-6">
          <div className="flex flex-col gap-2">
            <h2 className="font-head text-base font-bold text-navy">
              Sudah punya info loker dari IG, WA, atau portal kerja?
            </h2>
            <p className="font-body text-sm leading-relaxed text-ink-muted">
              Kamu sudah bisa membedah syaratnya langsung sekarang lewat teks,
              tautan publik, atau foto poster.
            </p>
          </div>
          <Link
            href="/bedah"
            className="inline-flex min-h-11 w-fit items-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
          >
            <FileSearch className="size-4" aria-hidden="true" />
            Bedah lowongan sekarang
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-[20px] border border-line bg-white p-6">
          <div className="flex flex-col gap-2">
            <h2 className="font-head text-base font-bold text-navy">
              Siapkan profil agar rekomendasi langsung akurat
            </h2>
            <p className="font-body text-sm leading-relaxed text-ink-muted">
              Lengkapi program studi, semester, dan keterampilanmu (atau unggah
              CV PDF secara lokal) supaya mesin pencocokan siap bekerja begitu
              Eksplor Magang aktif.
            </p>
          </div>
          <Link
            href="/akun#edit-profil"
            className="inline-flex min-h-11 w-fit items-center gap-2 rounded-pill border border-line bg-white px-5 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
          >
            <UserCog className="size-4 text-action" aria-hidden="true" />
            Lengkapi profil
          </Link>
        </div>
      </div>
    </section>
  );
}

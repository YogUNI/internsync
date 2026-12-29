import { ArrowRight, FolderKanban, Upload, UserCog } from "lucide-react";
import Link from "next/link";

export default function PortofolioPreviewPage() {
  return (
    <section className="flex flex-col gap-6 pb-8">
      <header className="rounded-[24px] bg-navy p-6 text-white sm:p-8">
        <div className="flex flex-col gap-3">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-pill border border-white/15 bg-navy-2 px-3 py-1 font-mono text-xs text-sky">
            <FolderKanban className="size-3.5" aria-hidden="true" />
            Segera hadir di tahap berikutnya
          </span>
          <h1 className="font-head text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Auto-Portfolio Web & PDF
          </h1>
          <p className="max-w-2xl font-body text-sm leading-relaxed text-cloud/90">
            Fitur ini sedang disiapkan untuk menyusun halaman portofolio publik
            bermerek INTERNSYNC dan berkas PDF rapi secara otomatis dari profil,
            pengalaman, dan CV-mu, lengkap dengan pilihan template desain serta
            kontrol privasi opt-in.
          </p>
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col justify-between gap-4 rounded-[20px] border border-line bg-white p-6">
          <div className="flex flex-col gap-2">
            <h2 className="font-head text-base font-bold text-navy">
              Tambahkan pengalaman dan proyekmu lebih dulu
            </h2>
            <p className="font-body text-sm leading-relaxed text-ink-muted">
              Semua pengalaman organisasi, proyek kuliah, dan keterampilan yang
              kamu simpan di Profil akan langsung siap ditarik otomatis ke
              portofoliomu.
            </p>
          </div>
          <Link
            href="/akun#edit-profil"
            className="inline-flex min-h-11 w-fit items-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
          >
            <UserCog className="size-4" aria-hidden="true" />
            Kelola pengalaman di Profil
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-[20px] border border-line bg-white p-6">
          <div className="flex flex-col gap-2">
            <h2 className="font-head text-base font-bold text-navy">
              Punya CV PDF? Pindai otomatis di browser
            </h2>
            <p className="font-body text-sm leading-relaxed text-ink-muted">
              Unggah CV PDF-mu di halaman Profil untuk mengisi prodi,
              keterampilan, dan daftar proyek secara lokal tanpa dikirim ke
              server AI.
            </p>
          </div>
          <Link
            href="/akun#edit-profil"
            className="inline-flex min-h-11 w-fit items-center gap-2 rounded-pill border border-line bg-white px-5 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
          >
            <Upload className="size-4 text-action" aria-hidden="true" />
            Unggah CV lokal
          </Link>
        </div>
      </div>
    </section>
  );
}

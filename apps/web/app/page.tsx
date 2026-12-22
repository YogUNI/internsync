import { ArrowUpRight, ClipboardList, RefreshCw } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/domain/empty-state";
import { StatusChip } from "@/components/domain/status-chip";
import { Button } from "@/components/ui/button";

import { S0Workbench } from "./_components/s0-workbench";

const navLinks = [
  { href: "/beranda", label: "Beranda" },
  { href: "/papan", label: "Papan" },
  { href: "/latihan", label: "Latihan" },
  { href: "/privasi", label: "Privasi" },
];

export default function Home() {
  return (
    <main className="min-h-dvh bg-cloud lg:grid lg:grid-cols-[40%_60%]">
      <section
        data-testid="brand-panel"
        className="flex flex-col gap-8 bg-navy px-5 pt-6 pb-10 text-white sm:px-8 lg:min-h-dvh lg:justify-between lg:px-12 lg:py-12"
      >
        <Link href="/" className="flex min-h-11 w-fit items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-sm bg-white/10">
            <RefreshCw
              className="size-5 text-sky"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </span>
          <span className="font-head text-base tracking-wide">INTERNSYNC</span>
        </Link>

        <div className="flex flex-col gap-4">
          <p className="font-mono text-xs tracking-[0.18em] text-sky uppercase">
            Lembar bedah lowongan
          </p>
          <h1 className="max-w-md text-balance font-head text-3xl leading-[1.15] sm:text-[2.5rem]">
            Tempel lowongan, kami bacakan syaratnya.
          </h1>
          <p className="hidden max-w-md font-body text-base leading-relaxed text-white/80 sm:block">
            Syarat, tenggat, dan dokumen yang diminta diurai jadi daftar yang
            bisa kamu kerjakan.
          </p>
        </div>

        <div className="hidden lg:block">
          <article
            data-testid="sample-card"
            className="w-full max-w-sm rotate-2 rounded-lg bg-white p-4 text-navy shadow-float"
          >
            <header className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs tracking-wide text-ink-muted">
                  PR Intern · PT Contoh Komunikasi
                </p>
                <h2 className="font-head text-lg leading-tight">
                  Syarat terbaca
                </h2>
              </div>
              <StatusChip tone="ok">Layak</StatusChip>
            </header>

            <dl className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="font-body text-xs text-ink-muted">
                  Minimal semester
                </dt>
                <dd className="font-mono text-sm">5</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="font-body text-xs text-ink-muted">IPK minimal</dt>
                <dd className="font-mono text-sm">3,00</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="font-body text-xs text-ink-muted">Tenggat</dt>
                <dd className="font-mono text-sm">H-21</dd>
              </div>
            </dl>

            <p className="mt-3 rounded-sm bg-hl px-2 py-1 font-body text-xs text-navy">
              “Mahasiswa minimal semester 5 dengan IPK 3,00.”
            </p>
          </article>
        </div>
      </section>

      <section className="flex flex-col gap-8 px-4 pt-4 pb-16 sm:px-8 lg:px-12 lg:py-10">
        <nav
          aria-label="Navigasi utama"
          className="flex items-center justify-between gap-3"
        >
          <span className="font-head text-sm tracking-wide text-navy lg:hidden">
            INTERNSYNC
          </span>
          <div className="ml-auto flex items-center gap-1">
            <div className="hidden items-center gap-1 sm:flex">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex min-h-11 items-center rounded-sm px-3 font-body text-sm text-ink-muted hover:text-navy"
                >
                  {link.label}
                </Link>
              ))}
            </div>
            <Link
              href="/masuk"
              className="flex min-h-11 items-center rounded-sm bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
            >
              Masuk
            </Link>
          </div>
        </nav>

        <div className="flex flex-col gap-6">
          <header className="flex flex-col gap-2">
            <p className="font-mono text-xs tracking-wide text-ink-muted">
              Mulai dari sini
            </p>
            <h2 className="max-w-lg font-head text-2xl leading-tight text-navy">
              Lowongan yang mau kamu lamar
            </h2>
            <p className="max-w-xl font-body text-sm leading-relaxed text-ink-muted">
              Tempel teksnya. Kami baca syarat dan tenggatnya, lalu tunjukkan
              apa yang perlu disiapkan.
            </p>
          </header>

          <S0Workbench />
        </div>

        <section
          aria-labelledby="lamaran-terakhir"
          className="flex flex-col gap-3"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="lamaran-terakhir" className="font-head text-xl text-navy">
              Lamaran terakhir
            </h2>
            <Link
              href="/papan"
              className="flex min-h-11 items-center gap-1 font-body text-sm font-semibold text-action hover:underline"
            >
              Lihat papan
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <EmptyState
            icon={ClipboardList}
            title="Belum ada lamaran"
            description="Tempel lowongan pertamamu di atas. Setelah masuk, hasilnya tersimpan dan bisa kamu atur di papan."
            action={
              <Button asChild variant="outline">
                <Link href="/masuk">Masuk untuk menyimpan</Link>
              </Button>
            }
          />
        </section>
      </section>
    </main>
  );
}

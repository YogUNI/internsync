import {
  ArrowDown,
  ArrowUpRight,
  ClipboardList,
  Lock,
  RefreshCw,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { DataFlowNote } from "@/components/domain/data-flow-note";
import { EmptyState } from "@/components/domain/empty-state";
import { Button } from "@/components/ui/button";
import { PRIVACY_GUARANTEES } from "@/lib/copy/landing";

import {
  DissectionPreview,
  EligibilitySimulator,
  RevealBlock,
  RoutePreview,
} from "./_components/landing-showcase";
import { S0Workbench } from "./_components/s0-workbench";

const navLinks = [
  { href: "/beranda", label: "Beranda" },
  { href: "/papan", label: "Papan" },
  { href: "/latihan", label: "Latihan" },
  { href: "/privasi", label: "Privasi" },
];

export default function Home() {
  return (
    <div className="min-h-dvh bg-cloud text-ink">
      {/* Section 1: Asymmetric 40/60 Split — Brand Editorial Panel + Live Workbench */}
      <main className="lg:grid lg:min-h-dvh lg:grid-cols-[40%_60%]">
        <section
          data-testid="brand-panel"
          className="flex flex-col gap-6 bg-navy px-5 pt-5 pb-8 text-white sm:px-8 lg:justify-between lg:gap-5 lg:px-10 lg:py-8"
        >
          <div className="flex items-center justify-between gap-4">
            <Link href="/" className="flex min-h-11 w-fit items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-sm bg-white/10">
                <RefreshCw
                  className="size-5 text-sky"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </span>
              <span className="font-head text-base tracking-wide">
                INTERNSYNC
              </span>
            </Link>
            <Link
              href="#bedah-langsung"
              className="inline-flex min-h-11 items-center gap-1.5 font-body text-xs font-semibold text-sky hover:underline lg:hidden"
            >
              Lihat pratinjau
              <ArrowDown className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="flex flex-col gap-3">
            <h1 className="max-w-md text-balance font-head text-3xl leading-[1.14] sm:text-[2.25rem]">
              Tempel lowongan, kami bacakan syaratnya.
            </h1>
            <p className="max-w-md font-body text-sm leading-relaxed text-white/80 sm:text-base">
              Syarat, tenggat, dan dokumen diurai dengan kutipan asli, lalu
              disusun jadi daftar kerjamu.
            </p>
          </div>

          <figure
            data-testid="hero-visual"
            className="hidden flex-col gap-2 lg:flex"
          >
            <div className="overflow-hidden rounded-lg border border-white/15 bg-navy shadow-float">
              <Image
                src="/images/hero-anatomy.jpg"
                alt="Ilustrasi lembar lowongan teranotasi dengan sorotan kutipan biru muda yang terhubung ke kartu syarat"
                width={1200}
                height={900}
                priority
                className="aspect-[4/3] max-h-[290px] w-full object-cover"
              />
            </div>
            <figcaption className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs text-white/75">
                Kutipan sumber terhubung ke kartu syarat
              </span>
              <Link
                href="#bedah-langsung"
                className="inline-flex min-h-11 shrink-0 items-center gap-1 font-body text-xs font-semibold text-sky hover:underline"
              >
                Coba pratinjau
                <ArrowDown className="size-3.5" aria-hidden="true" />
              </Link>
            </figcaption>
          </figure>
        </section>

        <section className="flex flex-col gap-7 px-4 pt-4 pb-12 sm:px-8 lg:px-12 lg:py-8">
          <nav
            aria-label="Navigasi utama"
            className="flex items-center justify-between gap-3"
          >
            <Link
              href="/privasi"
              className="flex min-h-11 items-center font-body text-sm text-ink-muted hover:text-navy sm:hidden"
            >
              Privasi
            </Link>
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
                className="flex min-h-11 items-center rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover active:scale-[0.98]"
              >
                Masuk
              </Link>
            </div>
          </nav>

          <div className="flex flex-col gap-5">
            <header className="flex flex-col gap-1.5">
              <h2 className="max-w-lg font-head text-2xl leading-tight text-navy">
                Lowongan yang mau kamu lamar
              </h2>
              <p className="max-w-xl font-body text-sm leading-relaxed text-ink-muted">
                Tempel teksnya atau muat contoh di bawah. Kami baca syarat dan
                tenggatnya, lalu tunjukkan apa yang perlu disiapkan.
              </p>
            </header>

            <S0Workbench />
          </div>

          <section
            aria-labelledby="lamaran-terakhir"
            className="flex flex-col gap-3"
          >
            <div className="flex items-baseline justify-between gap-3">
              <h2
                id="lamaran-terakhir"
                className="font-head text-lg text-navy"
              >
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

      {/* Section 2: Interactive Annotated Sheet Preview (White Surface, 55/45) */}
      <section
        id="bedah-langsung"
        aria-labelledby="heading-bedah"
        className="border-t border-line bg-white py-16 sm:py-20"
      >
        <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 sm:px-8 lg:px-12">
          <RevealBlock className="flex max-w-2xl flex-col gap-3">
            <span className="font-mono text-xs font-medium text-action">
              01 · Lembar bedah
            </span>
            <h2
              id="heading-bedah"
              className="text-balance font-head text-2xl leading-tight text-navy sm:text-3xl"
            >
              Setiap syarat membawa kutipan aslinya.
            </h2>
            <p className="font-body text-base leading-relaxed text-ink-muted">
              Arahkan atau klik kartu syarat di kanan untuk melihat kalimat
              sumbernya. Bidang yang tidak ada di lowongan dibiarkan kosong
              tanpa ditebak.
            </p>
          </RevealBlock>

          <RevealBlock delay={0.08}>
            <DissectionPreview />
          </RevealBlock>
        </div>
      </section>

      {/* Section 3: Deterministic Eligibility Simulator + Architectural Visual (Cloud Surface, 5/7 Split) */}
      <section
        aria-labelledby="heading-kelayakan"
        className="border-t border-line bg-cloud py-16 sm:py-24"
      >
        <div className="mx-auto grid max-w-[1200px] gap-10 px-4 sm:px-8 lg:grid-cols-12 lg:items-start lg:px-12">
          <RevealBlock className="flex flex-col gap-6 lg:col-span-5">
            <div className="flex flex-col gap-3">
              <span className="font-mono text-xs font-medium text-action">
                02 · Mesin kelayakan deterministik
              </span>
              <h2
                id="heading-kelayakan"
                className="text-balance font-head text-2xl leading-tight text-navy sm:text-3xl"
              >
                Keputusan kelayakan dihitung kode, bukan tebakan AI.
              </h2>
              <p className="font-body text-base leading-relaxed text-ink-muted">
                Semester, jurusan, IPK, dan dokumen dicek dengan aturan pasti.
                Input yang sama selalu menghasilkan status dan alasan yang sama.
              </p>
            </div>

            <figure className="overflow-hidden rounded-lg border border-line bg-white p-2 shadow-card">
              <Image
                src="/images/eligibility-blueprint.jpg"
                alt="Diagram arsitektur gerbang verifikasi syarat deterministik untuk semester, jurusan, IPK, dan dokumen"
                width={1200}
                height={900}
                className="aspect-[4/3] w-full rounded-sm object-cover"
              />
            </figure>
          </RevealBlock>

          <RevealBlock delay={0.1} className="lg:col-span-7">
            <EligibilitySimulator />
          </RevealBlock>
        </div>
      </section>

      {/* Section 4: Full-Width Route Timeline & Application Board (White Surface) */}
      <section
        aria-labelledby="heading-peta"
        className="border-t border-line bg-white py-16 sm:py-24"
      >
        <div className="mx-auto flex max-w-[1200px] flex-col gap-10 px-4 sm:px-8 lg:px-12">
          <RevealBlock className="flex max-w-2xl flex-col gap-3">
            <span className="font-mono text-xs font-medium text-action">
              03 · Peta persiapan dan papan lamaran
            </span>
            <h2
              id="heading-peta"
              className="text-balance font-head text-2xl leading-tight text-navy sm:text-3xl"
            >
              Mundur dari tenggat, rapi sampai hari kirim.
            </h2>
            <p className="font-body text-base leading-relaxed text-ink-muted">
              Kekurangan syarat dan langkah dari panduan kampus yang kamu tempel
              otomatis diubah jadi tugas bertanggal, lalu dipantau di papan enam
              kolom dengan pengingat email H-7, H-3, dan H-1.
            </p>
          </RevealBlock>

          <RevealBlock delay={0.06}>
            <figure className="overflow-hidden rounded-lg border border-line bg-cloud/40 p-2 sm:p-3">
              <Image
                src="/images/route-board.jpg"
                alt="Ilustrasi jalur tenggat persiapan yang mengalir ke kolom papan lamaran terstruktur"
                width={1408}
                height={768}
                className="aspect-[16/9] max-h-[380px] w-full rounded-sm object-cover"
              />
            </figure>
          </RevealBlock>

          <RevealBlock delay={0.12}>
            <RoutePreview />
          </RevealBlock>
        </div>
      </section>

      {/* Section 5: Privacy Architecture Block (Deep Navy) + Honest Single-Row Footer */}
      <section
        aria-labelledby="heading-privasi"
        className="border-t border-navy-2 bg-navy pt-16 pb-10 text-white sm:pt-20"
      >
        <div className="mx-auto flex max-w-[1200px] flex-col gap-12 px-4 sm:px-8 lg:px-12">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <RevealBlock className="flex flex-col gap-6 lg:col-span-7">
              <div className="flex flex-col gap-3">
                <span className="inline-flex items-center gap-2 font-mono text-xs text-sky">
                  <Lock className="size-3.5" aria-hidden="true" />
                  04 · Privasi sejak awal
                </span>
                <h2
                  id="heading-privasi"
                  className="text-balance font-head text-2xl leading-tight sm:text-3xl"
                >
                  Profilmu tetap di akunmu, tidak pernah dikirim ke penyedia AI.
                </h2>
              </div>

              <dl className="flex flex-col gap-4 border-t border-white/15 pt-5">
                {PRIVACY_GUARANTEES.map((item) => (
                  <div key={item.title} className="flex flex-col gap-1">
                    <dt className="font-body text-sm font-semibold text-white">
                      {item.title}
                    </dt>
                    <dd className="font-body text-sm leading-relaxed text-white/75">
                      {item.detail}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/masuk"
                  className="inline-flex min-h-11 items-center justify-center rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover active:scale-[0.98]"
                >
                  Masuk
                </Link>
                <Link
                  href="/privasi"
                  className="inline-flex min-h-11 items-center justify-center rounded-sm border border-white/30 px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-white/10 active:scale-[0.98]"
                >
                  Baca kebijakan privasi
                </Link>
                <Link
                  href="#tempel-lowongan"
                  className="inline-flex min-h-11 items-center px-2 font-body text-sm font-semibold text-sky hover:underline"
                >
                  Kembali ke kotak tempel
                </Link>
              </div>
            </RevealBlock>

            <RevealBlock
              delay={0.08}
              className="flex flex-col gap-4 lg:col-span-5"
            >
              <figure className="overflow-hidden rounded-lg border border-white/15 bg-navy-2 shadow-float">
                <Image
                  src="/images/privacy-vault.jpg"
                  alt="Ilustrasi pemisahan tegas antara folder profil akademik pribadi dan teks lowongan publik"
                  width={1200}
                  height={900}
                  className="aspect-[4/3] w-full object-cover"
                />
              </figure>
              <div className="rounded-lg border border-white/15">
                <DataFlowNote />
              </div>
            </RevealBlock>
          </div>

          <footer className="flex flex-col gap-4 border-t border-white/15 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <p className="font-head text-sm tracking-wide text-white">
                INTERNSYNC
              </p>
              <p className="font-body text-xs text-white/70">
                Hasil ini alat bantu. Aturan resmi perusahaan dan kampusmu tetap
                yang berlaku.
              </p>
            </div>
            <nav
              aria-label="Navigasi bawah"
              className="flex flex-wrap items-center gap-x-2 gap-y-1"
            >
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="inline-flex min-h-11 items-center px-2.5 font-body text-xs font-medium text-white/80 hover:text-white"
                >
                  {link.label}
                </Link>
              ))}
              <Link
                href="/masuk"
                className="inline-flex min-h-11 items-center px-2.5 font-body text-xs font-semibold text-sky hover:underline"
              >
                Masuk
              </Link>
            </nav>
          </footer>
        </div>
      </section>
    </div>
  );
}

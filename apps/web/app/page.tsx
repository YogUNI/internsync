import { ArrowUp, ArrowUpRight, ClipboardList } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { EmptyState } from "@/components/domain/empty-state";
import { Button } from "@/components/ui/button";

import { BeforeAfterSlider } from "./_components/landing/before-after-slider";
import { EligibilityLab } from "./_components/landing/eligibility-lab";
import { FaqSection } from "./_components/landing/faq-section";
import { FieldMarqueeStrip } from "./_components/landing/field-marquee";
import { HeroDissectionStage } from "./_components/landing/hero-dissection-stage";
import { LandingNavbar } from "./_components/landing/landing-navbar";
import { PrivacyFlowSection } from "./_components/landing/privacy-flow";
import { StoryScrollSection } from "./_components/landing/story-scroll";
import { S0Workbench } from "./_components/s0-workbench";

export default function Home() {
  return (
    <div className="min-h-dvh bg-cloud text-ink">
      <LandingNavbar />

      <main>
        {/* 1. Full-bleed Deep Navy Hero with 64px headline + highlighter sweep + live dissection */}
        <section
          data-testid="brand-panel"
          className="relative overflow-hidden bg-navy text-white"
        >
          <HeroDissectionStage />
        </section>

        {/* Overlapping Workbench Card straddling the Navy -> Cloud seam */}
        <section
          aria-labelledby="heading-workbench"
          className="relative z-20 mx-auto -mt-16 max-w-[1200px] px-4 pb-16 sm:-mt-24 sm:px-8 sm:pb-20 lg:px-10"
        >
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            <div className="relative lg:col-span-8">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2 -left-2 hidden size-4 border-t-2 border-l-2 border-sky sm:block"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 -bottom-2 hidden size-4 border-r-2 border-b-2 border-action sm:block"
              />
              <h2 id="heading-workbench" className="sr-only">
                Kotak tempel lowongan
              </h2>
              <S0Workbench />
            </div>

            <aside
              aria-labelledby="lamaran-terakhir"
              className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4 shadow-card sm:p-5 lg:col-span-4"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h2
                  id="lamaran-terakhir"
                  className="font-head text-base text-navy"
                >
                  Lamaran terakhir
                </h2>
                <Link
                  href="/papan"
                  className="inline-flex min-h-11 items-center gap-1 font-body text-xs font-semibold text-action hover:underline"
                >
                  Lihat papan
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>

              <EmptyState
                icon={ClipboardList}
                title="Belum ada lamaran"
                description="Tempel lowongan di samping. Setelah masuk, hasilnya tersimpan dan bisa kamu atur di papan."
                action={
                  <Button asChild variant="outline">
                    <Link href="/masuk">Masuk untuk menyimpan</Link>
                  </Button>
                }
              />
            </aside>
          </div>
        </section>

        {/* 2. Single honest marquee: 17 real fields from extraction schema */}
        <FieldMarqueeStrip />

        {/* 3. Interactive Before / After Slider */}
        <BeforeAfterSlider />

        {/* 4. Scroll Storytelling with Gutter Line Numbers + 4 Real App Screenshots + SVG Route */}
        <StoryScrollSection />

        {/* 5. Live Interactive Deterministic Eligibility Lab */}
        <EligibilityLab />

        {/* 6. Interactive Privacy Architecture Diagram */}
        <PrivacyFlowSection />

        {/* 7. Authentic FAQ from docs/11 */}
        <FaqSection />

        {/* 8. High-Impact Closing Band with Friendly Waving Owl Mascot */}
        <section
          aria-labelledby="heading-penutup"
          className="border-t border-line bg-cloud py-16 sm:py-24"
        >
          <div className="mx-auto grid max-w-[1200px] gap-8 px-4 sm:px-8 lg:grid-cols-12 lg:items-center lg:px-10">
            <div className="flex flex-col gap-5 lg:col-span-7">
              <h2
                id="heading-penutup"
                className="text-balance font-head text-3xl leading-[1.1] tracking-tight text-navy sm:text-5xl"
              >
                Satu lowongan, syarat jelas, daftar kerja langsung jadi.
              </h2>
              <p className="max-w-lg font-body text-base leading-relaxed text-ink-muted">
                Coba langsung di kotak tempel di atas tanpa perlu bikin akun
                lebih dulu.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="#tempel-lowongan"
                  className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-6 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover active:scale-[0.98]"
                >
                  Baca lowongan
                  <ArrowUp className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/masuk"
                  className="inline-flex min-h-11 items-center rounded-sm border border-navy px-5 font-body text-sm font-semibold text-navy transition-colors hover:bg-white"
                >
                  Masuk
                </Link>
              </div>
            </div>

            <div className="mx-auto w-full max-w-sm lg:col-span-5 lg:max-w-none">
              <div className="overflow-hidden rounded-lg border border-line bg-cloud">
                <Image
                  src="/images/mascot/owl-cta.jpg"
                  alt="Maskot burung hantu INTERNSYNC melambai ramah sambil mengangkat stabilo biru muda di samping lembar lowongan"
                  width={1200}
                  height={900}
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 9. Deep Navy Footer with Giant Subtle Architectural Watermark */}
      <footer className="relative overflow-hidden bg-navy pt-16 pb-10 text-white">
        <div className="relative z-10 mx-auto flex max-w-[1200px] flex-col gap-12 px-4 sm:px-8 lg:px-10">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-12">
            <div className="flex flex-col gap-3 lg:col-span-5">
              <p className="font-head text-lg tracking-wide text-white">
                INTERNSYNC
              </p>
              <p className="max-w-sm font-body text-sm leading-relaxed text-white/75">
                Pendamping kesiapan magang mahasiswa Indonesia. Hasil ini alat
                bantu; aturan resmi perusahaan dan kampusmu tetap yang berlaku.
              </p>
            </div>

            <div className="flex flex-col gap-2 lg:col-span-2">
              <p className="font-mono text-xs text-sky">Produk</p>
              <Link
                href="/beranda"
                className="inline-flex min-h-11 items-center font-body text-sm text-white/80 hover:text-white"
              >
                Beranda
              </Link>
              <Link
                href="/papan"
                className="inline-flex min-h-11 items-center font-body text-sm text-white/80 hover:text-white"
              >
                Papan lamaran
              </Link>
              <Link
                href="/latihan"
                className="inline-flex min-h-11 items-center font-body text-sm text-white/80 hover:text-white"
              >
                Latihan
              </Link>
            </div>

            <div className="flex flex-col gap-2 lg:col-span-3">
              <p className="font-mono text-xs text-sky">Data dan privasi</p>
              <Link
                href="/privasi"
                className="inline-flex min-h-11 items-center font-body text-sm text-white/80 hover:text-white"
              >
                Kebijakan privasi
              </Link>
              <Link
                href="/akun"
                className="inline-flex min-h-11 items-center font-body text-sm text-white/80 hover:text-white"
              >
                Akun, ekspor, dan hapus data
              </Link>
              <Link
                href="/masuk"
                className="inline-flex min-h-11 items-center font-body text-sm text-white/80 hover:text-white"
              >
                Masuk
              </Link>
            </div>

            <div className="flex flex-col gap-2 lg:col-span-2">
              <p className="font-mono text-xs text-sky">Proyek</p>
              <a
                href="https://github.com/YogUNI/internsync"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-1 font-body text-sm text-white/80 hover:text-white"
              >
                Repositori GitHub
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
              <a
                href="https://github.com/YogUNI/internsync/issues"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-1 font-body text-sm text-white/80 hover:text-white"
              >
                Laporkan masukan
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Giant subtle architectural watermark (decorative SVG, excluded from text contrast checks) */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none overflow-hidden border-t border-white/10 pt-6"
          >
            <svg
              viewBox="0 0 1120 140"
              className="h-auto w-full text-white/[0.08]"
              role="presentation"
            >
              <text
                x="0"
                y="122"
                fill="currentColor"
                fontFamily="var(--font-head)"
                fontWeight="600"
                fontSize="144"
                letterSpacing="-2"
              >
                INTERNSYNC
              </text>
            </svg>
          </div>
        </div>
      </footer>
    </div>
  );
}

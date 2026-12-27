import { ArrowUp, ArrowUpRight, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { BrandLogo } from "@/components/brand/brand-logo";
import { Mascot } from "@/components/brand/mascot";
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

const QUICK_HIGHLIGHTS = [
  {
    icon: CheckCircle2,
    title: "Setiap syarat ada kutipannya",
    detail: "Tidak ada di lowongan? Ditandai Belum disebutkan, tidak dikarang.",
  },
  {
    icon: ShieldCheck,
    title: "Profil & CV tetap lokal",
    detail: "Data pribadimu tidak pernah dikirim ke penyedia AI.",
  },
  {
    icon: Clock,
    title: "Coba dulu tanpa bikin akun",
    detail: "Mode tamu aktif 60 menit; masuk kapan saja kalau mau simpan ke papan.",
  },
] as const;

export default function Home() {
  return (
    <div className="min-h-dvh bg-cloud text-ink">
      <LandingNavbar />

      <main>
        {/* 1. Energetic Deep Navy Hero with transparent robot mascot + floating proof cards */}
        <section
          data-testid="brand-panel"
          className="relative overflow-hidden bg-navy text-white"
        >
          <HeroDissectionStage />
        </section>

        {/* Overlapping Workbench Card straddling the Navy -> Cloud seam */}
        <section
          aria-labelledby="heading-workbench"
          className="relative z-20 mx-auto -mt-10 max-w-[1200px] px-4 pb-12 sm:-mt-14 sm:px-8 sm:pb-16 lg:px-10"
        >
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-8">
              <h2 id="heading-workbench" className="sr-only">
                Kotak tempel lowongan
              </h2>
              <S0Workbench />
            </div>

            <aside
              aria-labelledby="ringkasan-cepat"
              className="flex flex-col gap-4 rounded-lg border border-line bg-white p-5 shadow-card lg:col-span-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                <h2
                  id="ringkasan-cepat"
                  className="font-head text-base text-navy"
                >
                  Yang langsung kamu dapat
                </h2>
                <Link
                  href="/beranda"
                  className="inline-flex min-h-11 items-center gap-1 font-body text-xs font-semibold text-action hover:underline"
                >
                  Beranda kerja
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>

              <ul className="flex flex-col gap-3.5">
                {QUICK_HIGHLIGHTS.map(({ icon: Icon, title, detail }) => (
                  <li key={title} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-sm bg-cloud text-action">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-head text-sm text-navy">{title}</p>
                      <p className="mt-0.5 font-body text-xs leading-relaxed text-ink-muted">
                        {detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-1 flex items-center justify-between gap-3 rounded-md border border-line bg-cloud/60 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="font-head text-xs text-navy">
                    Sudah punya akun?
                  </p>
                  <p className="font-body text-xs text-ink-muted">
                    Buka papan & peta persiapanmu.
                  </p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href="/papan">Buka papan</Link>
                </Button>
              </div>
            </aside>
          </div>
        </section>

        {/* 2. Single honest marquee: 17 real fields from extraction schema */}
        <FieldMarqueeStrip />

        {/* 3. Interactive Before / After Slider */}
        <BeforeAfterSlider />

        {/* 4. Compact 4-Stage Showcase with real screenshots + SVG Route */}
        <StoryScrollSection />

        {/* 5. Live Interactive Deterministic Eligibility Lab */}
        <EligibilityLab />

        {/* 6. Privacy Architecture with Real Student Photo + Peeking Mascot */}
        <PrivacyFlowSection />

        {/* 7. Authentic FAQ */}
        <FaqSection />

        {/* 8. Compact Playful Closing Band with Cheerful Mascot */}
        <section
          aria-labelledby="heading-penutup"
          className="border-t border-line bg-cloud py-12 sm:py-16"
        >
          <div className="mx-auto max-w-[1200px] px-4 sm:px-8 lg:px-10">
            <div className="grid items-center gap-6 rounded-xl border border-line bg-white p-6 shadow-card sm:p-10 lg:grid-cols-12">
              <div className="flex flex-col gap-4 lg:col-span-8">
                <h2
                  id="heading-penutup"
                  className="text-balance font-head text-2xl leading-[1.12] tracking-tight text-navy sm:text-4xl"
                >
                  Satu lowongan, syarat jelas, daftar kerja langsung jadi.
                </h2>
                <p className="max-w-lg font-body text-sm leading-relaxed text-ink-muted sm:text-base">
                  Coba langsung di kotak tempel di atas tanpa perlu bikin akun
                  lebih dulu.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Button asChild variant="primary" size="lg">
                    <Link href="#tempel-lowongan">
                      Baca lowongan
                      <ArrowUp className="size-4" aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <Link href="/masuk">Masuk</Link>
                  </Button>
                </div>
              </div>

              <div className="flex justify-center lg:col-span-4 lg:justify-end">
                <Mascot
                  pose="cheerful"
                  alt="Maskot INTERNSYNC menyapa ramah mengajak mencoba bedah lowongan"
                  size={200}
                  className="w-40 sm:w-48"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 9. Clean, slim Deep Navy Footer (no giant watermark) */}
      <footer className="bg-navy py-12 text-white">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 sm:px-8 lg:px-10">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-12">
            <div className="flex flex-col gap-3 lg:col-span-5">
              <BrandLogo tone="dark" size="md" />
              <p className="max-w-sm font-body text-sm leading-relaxed text-cloud">
                Pendamping kesiapan magang mahasiswa Indonesia. Hasil ini alat
                bantu; aturan resmi perusahaan dan kampusmu tetap yang berlaku.
              </p>
            </div>

            <div className="flex flex-col gap-2 lg:col-span-2">
              <p className="font-mono text-xs text-sky">Produk</p>
              <Link
                href="/beranda"
                className="inline-flex min-h-11 items-center font-body text-sm text-cloud hover:text-white"
              >
                Beranda
              </Link>
              <Link
                href="/papan"
                className="inline-flex min-h-11 items-center font-body text-sm text-cloud hover:text-white"
              >
                Papan lamaran
              </Link>
              <Link
                href="/latihan"
                className="inline-flex min-h-11 items-center font-body text-sm text-cloud hover:text-white"
              >
                Latihan
              </Link>
            </div>

            <div className="flex flex-col gap-2 lg:col-span-3">
              <p className="font-mono text-xs text-sky">Data dan privasi</p>
              <Link
                href="/privasi"
                className="inline-flex min-h-11 items-center font-body text-sm text-cloud hover:text-white"
              >
                Kebijakan privasi
              </Link>
              <Link
                href="/akun"
                className="inline-flex min-h-11 items-center font-body text-sm text-cloud hover:text-white"
              >
                Akun, ekspor, dan hapus data
              </Link>
              <Link
                href="/masuk"
                className="inline-flex min-h-11 items-center font-body text-sm text-cloud hover:text-white"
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
                className="inline-flex min-h-11 items-center gap-1 font-body text-sm text-cloud hover:text-white"
              >
                Repositori GitHub
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
              <a
                href="https://github.com/YogUNI/internsync/issues"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-1 font-body text-sm text-cloud hover:text-white"
              >
                Laporkan masukan
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-6 font-mono text-xs text-cloud">
            <span>INTERNSYNC · Profilmu tidak pernah dikirim ke AI.</span>
            <span>Kebijakan privasi versi v1</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

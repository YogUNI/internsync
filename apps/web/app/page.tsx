import Link from "next/link";

import { BrandLogo } from "@/components/brand/brand-logo";

import { AboutEditorialSection } from "./_components/landing/about-editorial-section";
import { ClosingCtaCard } from "./_components/landing/closing-cta-card";
import { FaqSection } from "./_components/landing/faq-section";
import { HeroDissectionStage } from "./_components/landing/hero-dissection-stage";
import { LandingNavbar } from "./_components/landing/landing-navbar";
import { StoryScrollSection } from "./_components/landing/story-scroll";
import { S0Workbench } from "./_components/s0-workbench";

export default function Home() {
  return (
    <div className="min-h-dvh bg-white text-ink">
      <LandingNavbar />

      <main>
        {/* 1. Cinematic Smoky Office Hero (centered typography + parallax depth) */}
        <section data-testid="brand-panel" className="relative bg-navy">
          <HeroDissectionStage />
        </section>

        {/* 2. Asymmetric Editorial: What INTERNSYNC Does (interactive 01/02/03 + parallax photo) */}
        <AboutEditorialSection />

        {/* 3. Interactive 4-Stage Product Showcase (sliding pill tabs + crossfade) */}
        <StoryScrollSection />

        {/* 4. Focused Single-Column Try-It Workspace Band */}
        <section
          id="coba-bedah"
          aria-labelledby="heading-workbench"
          className="scroll-mt-24 border-t border-b border-line bg-cloud py-14 sm:py-20"
        >
          <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 sm:px-8">
            <div className="flex flex-col items-center gap-2.5 text-center">
              <h2
                id="heading-workbench"
                className="text-balance font-head text-3xl leading-[1.15] tracking-tight text-navy sm:text-4xl"
              >
                <span className="font-bold">Langsung coba dengan </span>
                <span className="font-normal text-action">
                  lowongan aslimu.
                </span>
              </h2>
              <p className="max-w-xl font-body text-sm leading-relaxed text-ink-muted sm:text-base">
                Tempel teks, masukkan tautan publik, atau unggah poster. Kamu
                bisa mencoba langsung tanpa membuat akun lebih dulu.
              </p>
            </div>

            <S0Workbench />

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-1 text-center font-body text-xs text-ink-muted">
              <span>Mode tamu aktif 60 menit</span>
              <span aria-hidden="true">·</span>
              <span>Profil tidak pernah dikirim ke AI</span>
              <span aria-hidden="true">·</span>
              <Link
                href="/privasi"
                className="font-semibold text-action hover:underline"
              >
                Baca kebijakan privasi
              </Link>
            </div>
          </div>
        </section>

        {/* 5. Honest FAQ with smooth height-animated accordion */}
        <FaqSection />

        {/* 6. Sculpted Dark Navy Closing Banner with subtle cursor spotlight */}
        <ClosingCtaCard />
      </main>

      {/* Clean Minimalist 2-Row Production Footer */}
      <footer className="border-t border-line bg-cloud py-10 text-ink">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-6 px-4 sm:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="flex flex-col gap-2">
              <BrandLogo tone="light" size="sm" />
              <p className="max-w-md font-body text-xs leading-relaxed text-ink-muted">
                Pendamping kesiapan magang mahasiswa Indonesia. Hasil ini alat
                bantu; aturan resmi perusahaan dan kampusmu tetap berlaku.
              </p>
            </div>

            <nav
              aria-label="Tautan kaki halaman"
              className="flex flex-wrap items-center gap-x-5 gap-y-2"
            >
              <Link
                href="/beranda"
                className="inline-flex min-h-11 items-center font-body text-sm font-medium text-navy hover:text-action"
              >
                Beranda
              </Link>
              <Link
                href="/papan"
                className="inline-flex min-h-11 items-center font-body text-sm font-medium text-navy hover:text-action"
              >
                Papan
              </Link>
              <Link
                href="/latihan"
                className="inline-flex min-h-11 items-center font-body text-sm font-medium text-navy hover:text-action"
              >
                Latihan
              </Link>
              <Link
                href="/privasi"
                className="inline-flex min-h-11 items-center font-body text-sm font-medium text-navy hover:text-action"
              >
                Privasi
              </Link>
              <Link
                href="/akun"
                className="inline-flex min-h-11 items-center font-body text-sm font-medium text-navy hover:text-action"
              >
                Akun
              </Link>
              <a
                href="https://github.com/YogUNI/internsync"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-body text-sm font-medium text-ink-muted hover:text-navy"
              >
                GitHub
              </a>
            </nav>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-5 font-mono text-xs text-ink-muted">
            <span>INTERNSYNC · Profilmu tidak pernah dikirim ke AI.</span>
            <span>Kebijakan privasi v1</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

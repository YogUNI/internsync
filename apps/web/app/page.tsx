import Image from "next/image";
import Link from "next/link";

import { BrandLogo } from "@/components/brand/brand-logo";
import { Mascot } from "@/components/brand/mascot";

import { FaqSection } from "./_components/landing/faq-section";
import { HeroDissectionStage } from "./_components/landing/hero-dissection-stage";
import { LandingNavbar } from "./_components/landing/landing-navbar";
import { StoryScrollSection } from "./_components/landing/story-scroll";
import { S0Workbench } from "./_components/s0-workbench";

const CORE_PILLARS = [
  {
    number: "01",
    title: "Syarat jelas beserta kutipannya",
    body: "Setiap syarat yang terbaca selalu menunjuk kalimat asli dari lowongan. Bila tidak tertulis, ditandai belum disebutkan.",
  },
  {
    number: "02",
    title: "Kelayakan dihitung aturan pasti",
    body: "Semester, jurusan, IPK, dan dokumen dicocokkan oleh kode deterministik yang konsisten, bukan tebakan AI.",
  },
  {
    number: "03",
    title: "Profil dan CV tetap di tanganmu",
    body: "CV PDF dibaca langsung di browser. Data pribadimu tidak pernah dikirim ke penyedia AI dan bisa dihapus kapan saja.",
  },
] as const;

export default function Home() {
  return (
    <div className="min-h-dvh bg-white text-ink">
      <LandingNavbar />

      <main>
        {/* 1. Cinematic Smoky Office Hero (centered typography only) */}
        <section data-testid="brand-panel" className="relative bg-navy">
          <HeroDissectionStage />
        </section>

        {/* 2. Asymmetric Editorial: What INTERNSYNC Does (clear, plain, non-monotonous) */}
        <section
          id="tentang"
          aria-labelledby="heading-tentang"
          className="bg-white py-14 sm:py-20"
        >
          <div className="mx-auto grid max-w-[1120px] items-center gap-10 px-4 sm:px-8 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col gap-6 lg:col-span-6">
              <div className="flex flex-col gap-3">
                <h2
                  id="heading-tentang"
                  className="text-balance font-head text-3xl leading-[1.15] tracking-tight text-navy sm:text-4xl"
                >
                  Satu ruang rapi supaya kamu tidak salah melamar.
                </h2>
                <p className="font-body text-base leading-relaxed text-ink-muted">
                  Lowongan magang sering panjang dan syaratnya tersebar di
                  caption atau poster. INTERNSYNC membantu kamu memahami syarat
                  sebelum melamar dan menyiapkan berkas tepat waktu.
                </p>
              </div>

              <ol className="divide-y divide-line border-t border-b border-line">
                {CORE_PILLARS.map((pillar) => (
                  <li
                    key={pillar.number}
                    className="grid grid-cols-[2.25rem_1fr] gap-3 py-4"
                  >
                    <span className="font-mono text-sm font-medium text-action">
                      {pillar.number}
                    </span>
                    <div className="flex flex-col gap-1">
                      <h3 className="font-head text-base text-navy">
                        {pillar.title}
                      </h3>
                      <p className="font-body text-sm leading-relaxed text-ink-muted">
                        {pillar.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Sculpted asymmetric real photo frame + playful peeking mascot */}
            <div className="relative lg:col-span-6">
              <div className="overflow-hidden rounded-[32px] rounded-tr-md border border-line bg-cloud shadow-float">
                <Image
                  src="/images/photos/office-window.webp"
                  alt="Meja kerja modern di dekat jendela kaca tinggi untuk menyiapkan lamaran magang"
                  width={1200}
                  height={800}
                  loading="eager"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
              <div className="pointer-events-none absolute -bottom-6 -left-4 hidden sm:block">
                <Mascot
                  pose="holding-document"
                  alt="Maskot INTERNSYNC membawa papan syarat magang"
                  size={152}
                  className="w-32 lg:w-36"
                />
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 sm:mt-3">
                <span className="rounded-pill border border-line bg-cloud px-3.5 py-1.5 font-body text-xs font-medium text-navy">
                  17 bidang syarat terstruktur
                </span>
                <span className="rounded-pill border border-line bg-cloud px-3.5 py-1.5 font-body text-xs font-medium text-navy">
                  Dukung teks, tautan & poster
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Interactive 4-Stage Product Showcase */}
        <StoryScrollSection />

        {/* 4. Focused Single-Column Try-It Workspace Band */}
        <section
          aria-labelledby="heading-workbench"
          className="border-t border-b border-line bg-cloud py-14 sm:py-20"
        >
          <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 sm:px-8">
            <div className="flex flex-col items-center gap-2.5 text-center">
              <h2
                id="heading-workbench"
                className="text-balance font-head text-3xl leading-[1.15] tracking-tight text-navy sm:text-4xl"
              >
                Langsung coba dengan lowongan aslimu.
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

        {/* 5. Honest FAQ */}
        <FaqSection />

        {/* 6. Sculpted Dark Navy Closing Banner */}
        <section
          aria-labelledby="heading-penutup"
          className="bg-white px-4 pb-16 sm:px-8 sm:pb-20"
        >
          <div className="relative mx-auto max-w-[1120px] overflow-hidden rounded-[32px] bg-navy px-6 py-10 text-white shadow-float sm:px-12 sm:py-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse 60% 70% at 88% 50%, color-mix(in srgb, var(--sky) 18%, transparent) 0%, transparent 70%)",
              }}
            />

            <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
              <div className="flex flex-col gap-4 lg:col-span-8">
                <h2
                  id="heading-penutup"
                  className="text-balance font-head text-2xl leading-[1.15] tracking-tight text-white sm:text-4xl"
                >
                  Mulai dari satu lowongan, siapkan langkahmu dengan tenang.
                </h2>
                <p className="max-w-lg font-body text-sm leading-relaxed text-cloud sm:text-base">
                  Coba gratis di kotak bedah di atas, atau masuk untuk menyimpan
                  profil, peta persiapan, dan papan lamaranmu.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="#tempel-lowongan"
                    className="inline-flex min-h-12 items-center rounded-pill bg-action px-6 font-body text-sm font-semibold text-white transition-all hover:bg-action-hover active:scale-[0.98]"
                  >
                    Coba bedah lowongan
                  </Link>
                  <Link
                    href="/masuk"
                    className="inline-flex min-h-12 items-center rounded-pill border border-white/30 px-6 font-body text-sm font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    Masuk ke akun
                  </Link>
                </div>
              </div>

              <div className="flex justify-center lg:col-span-4 lg:justify-end">
                <Mascot
                  pose="cheerful"
                  alt="Maskot INTERNSYNC menyapa ramah"
                  size={190}
                  className="w-36 sm:w-44"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimalist 2-Row Production Footer (zero 4-column template bloat) */}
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

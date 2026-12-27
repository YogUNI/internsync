"use client";

import { Lock, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { Mascot } from "@/components/brand/mascot";
import { cn } from "@/lib/utils";

type FlowView = "ai" | "local";

const FLOW_DETAILS: Record<
  FlowView,
  {
    badge: string;
    heading: string;
    points: string[];
  }
> = {
  ai: {
    badge: "Jalur keluar · Hanya pembacaan teks",
    heading: "Yang dikirim ke penyedia AI",
    points: [
      "Hanya teks lowongan publik atau poster yang kamu berikan (dan teks panduan jika kamu memakainya).",
      "NIM, NIK, email, dan nomor telepon disensor otomatis sebelum teks keluar.",
      "Teks lowongan mentah tidak disimpan di akunmu kecuali kamu menyalakan saklar izinnya.",
    ],
  },
  local: {
    badge: "Jalur lokal · Dijaga Row Level Security",
    heading: "Yang tetap terkunci di akunmu",
    points: [
      "Email, jurusan, semester, IPK, CV PDF, keterampilan, dan dokumen tidak pernah dikirim ke AI.",
      "Kelayakan dihitung kode deterministik di server kami, lalu disimpan di Supabase region Singapura.",
      "Kapan saja kamu bisa ekspor seluruh data ke satu JSON atau hapus akun di halaman Akun.",
    ],
  },
};

/**
 * Privacy architecture showcase pairing real student editorial photography
 * with our playful transparent `kind` mascot peeking at the corner.
 */
export function PrivacyFlowSection() {
  const [view, setView] = useState<FlowView>("ai");
  const active = FLOW_DETAILS[view];

  return (
    <section
      aria-labelledby="heading-privasi"
      className="border-t border-navy-2 bg-navy py-14 text-white sm:py-18"
    >
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 sm:px-8 lg:grid-cols-12 lg:items-center lg:px-10">
        {/* Left: Real student photography + transparent mascot peeking playfully */}
        <figure className="relative flex flex-col gap-3 lg:col-span-6">
          <div className="relative overflow-hidden rounded-lg border border-white/15 bg-navy-2 shadow-float">
            <Image
              src="/images/photos/student-review.webp"
              alt="Mahasiswa memeriksa syarat lowongan di laptop dengan tenang karena profil tetap terjaga di akun"
              width={1200}
              height={800}
              loading="eager"
              className="aspect-[16/10] w-full object-cover"
            />
            <div className="absolute inset-0 bg-navy/25" />
            <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-pill border border-white/20 bg-navy/90 px-3 py-1 font-mono text-xs text-sky">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              CV dibaca 100% lokal di browser
            </span>
          </div>

          {/* Transparent mascot peeking playfully over the bottom-right corner */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-2 bottom-10 hidden sm:block"
          >
            <Mascot pose="kind" alt="" size={124} className="w-28" />
          </div>

          <figcaption className="grid grid-cols-2 gap-2.5 text-center font-mono text-xs">
            <span
              className={cn(
                "rounded-sm border px-2.5 py-2 transition-colors",
                view === "local"
                  ? "border-sky bg-sky font-semibold text-navy"
                  : "border-white/20 bg-navy-2 text-white",
              )}
            >
              Kiri: Profilmu (lokal)
            </span>
            <span
              className={cn(
                "rounded-sm border px-2.5 py-2 transition-colors",
                view === "ai"
                  ? "border-sky bg-sky font-semibold text-navy"
                  : "border-white/20 bg-navy-2 text-white",
              )}
            >
              Kanan: Teks lowongan (AI)
            </span>
          </figcaption>
        </figure>

        {/* Right: Concise Interactive Inspector */}
        <div
          data-testid="privacy-flow-diagram"
          data-view={view}
          className="flex flex-col gap-5 lg:col-span-6"
        >
          <div className="flex flex-col gap-2.5">
            <h2
              id="heading-privasi"
              className="text-balance font-head text-2xl leading-[1.15] text-white sm:text-4xl"
            >
              Profilmu tetap di akunmu, tidak pernah ke penyedia AI.
            </h2>
            <p className="max-w-lg font-body text-sm text-cloud sm:text-base">
              Ketuk salah satu jalur untuk melihat batas datanya secara jelas.
            </p>
          </div>

          <div
            role="group"
            aria-label="Pilih jalur data"
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              aria-pressed={view === "ai"}
              onClick={() => setView("ai")}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-sm border px-4 font-body text-sm font-semibold transition-colors",
                view === "ai"
                  ? "border-sky bg-sky text-navy"
                  : "border-white/25 bg-navy-2 text-white hover:bg-white/10",
              )}
            >
              Apa yang dikirim ke AI?
            </button>
            <button
              type="button"
              aria-pressed={view === "local"}
              onClick={() => setView("local")}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-sm border px-4 font-body text-sm font-semibold transition-colors",
                view === "local"
                  ? "border-sky bg-sky text-navy"
                  : "border-white/25 bg-navy-2 text-white hover:bg-white/10",
              )}
            >
              Apa yang tetap di akunmu?
            </button>
          </div>

          <div className="rounded-lg border border-white/15 bg-navy-2 p-5">
            <p className="inline-flex items-center gap-1.5 font-mono text-xs text-sky">
              {view === "ai" ? (
                <ShieldCheck className="size-4" aria-hidden="true" />
              ) : (
                <Lock className="size-4" aria-hidden="true" />
              )}
              {active.badge}
            </p>
            <h3 className="mt-2 font-head text-lg text-white">
              {active.heading}
            </h3>
            <ul className="mt-3 flex flex-col gap-2 font-body text-sm leading-relaxed text-cloud">
              {active.points.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-2 size-1.5 shrink-0 rounded-pill bg-sky"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/privasi"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/25 px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              Baca kebijakan privasi
            </Link>
            <Link
              href="/akun"
              className="inline-flex min-h-11 items-center px-2 font-body text-sm font-medium text-sky hover:underline"
            >
              Atur izin di Akun
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

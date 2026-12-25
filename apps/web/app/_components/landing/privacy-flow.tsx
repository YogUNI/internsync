"use client";

import { Lock, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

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
      "Hanya teks lowongan publik yang kamu tempel (atau teks panduan jika kamu memakainya).",
      "NIM, NIK, email, dan nomor telepon disensor otomatis sebelum teks keluar.",
      "Teks lowongan mentah tidak disimpan di akunmu kecuali kamu menyalakan saklar izinnya.",
    ],
  },
  local: {
    badge: "Jalur lokal · Dijaga Row Level Security",
    heading: "Yang tetap terkunci di akunmu",
    points: [
      "Email, jurusan, semester, IPK, keterampilan, dan daftar dokumen tidak pernah dikirim ke AI.",
      "Kelayakan dihitung kode deterministik di server kami, lalu disimpan di Supabase region Singapura.",
      "Kapan saja kamu bisa ekspor seluruh data ke satu JSON atau hapus akun di halaman Akun.",
    ],
  },
};

/**
 * Visual-first Privacy Section: large bespoke 3D owl-vault separation scene paired
 * with a clean two-mode interactive inspector (replaces the old 6-box text grid).
 */
export function PrivacyFlowSection() {
  const [view, setView] = useState<FlowView>("ai");
  const active = FLOW_DETAILS[view];

  return (
    <section
      aria-labelledby="heading-privasi"
      className="border-t border-navy-2 bg-navy py-20 text-white sm:py-28"
    >
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 sm:px-8 lg:grid-cols-12 lg:items-center lg:px-10">
        {/* Left: Dominant 3D Owl Privacy Separation Visual */}
        <figure className="flex flex-col gap-3 lg:col-span-6">
          <div className="overflow-hidden rounded-lg border border-white/15 bg-navy shadow-float">
            <Image
              src="/images/mascot/owl-vault.jpg"
              alt="Maskot burung hantu INTERNSYNC menjaga folder profil akademik di kiri garis pemisah biru muda, terpisah dari lembar lowongan yang keluar di kanan"
              width={1200}
              height={900}
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <figcaption className="grid grid-cols-2 gap-2.5 text-center font-mono text-xs">
            <span
              className={cn(
                "rounded-sm border px-2.5 py-1.5 transition-colors",
                view === "local"
                  ? "border-sky bg-sky font-semibold text-navy"
                  : "border-white/20 bg-navy-2 text-white",
              )}
            >
              Kiri: Profilmu (lokal)
            </span>
            <span
              className={cn(
                "rounded-sm border px-2.5 py-1.5 transition-colors",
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
          className="flex flex-col gap-6 lg:col-span-6"
        >
          <div className="flex flex-col gap-3">
            <h2
              id="heading-privasi"
              className="text-balance font-head text-3xl leading-[1.14] text-white sm:text-[2.5rem]"
            >
              Profilmu tetap di akunmu, tidak pernah ke penyedia AI.
            </h2>
            <p className="font-body text-base text-white/80">
              Ketuk salah satu jalur untuk melihat batas datanya secara jelas.
            </p>
          </div>

          <div
            role="group"
            aria-label="Pilih jalur aliran data"
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              aria-pressed={view === "ai"}
              onClick={() => setView("ai")}
              className={cn(
                "min-h-11 rounded-sm border px-4 font-body text-sm font-semibold transition-colors",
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
                "min-h-11 rounded-sm border px-4 font-body text-sm font-semibold transition-colors",
                view === "local"
                  ? "border-sky bg-sky text-navy"
                  : "border-white/25 bg-navy-2 text-white hover:bg-white/10",
              )}
            >
              Apa yang tetap di akunmu?
            </button>
          </div>

          <div className="rounded-lg border border-sky/40 bg-navy-2 p-5">
            <div className="flex items-center gap-2 font-mono text-xs text-sky">
              {view === "local" ? (
                <Lock className="size-4" aria-hidden="true" />
              ) : (
                <ShieldCheck className="size-4" aria-hidden="true" />
              )}
              <span>{active.badge}</span>
            </div>
            <h3 className="mt-2 font-head text-lg text-white">
              {active.heading}
            </h3>
            <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 font-body text-sm leading-relaxed text-white/90">
              {active.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/privasi"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/30 px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              Baca kebijakan privasi
            </Link>
            <Link
              href="/akun"
              className="inline-flex min-h-11 items-center px-2 font-body text-sm font-semibold text-sky hover:underline"
            >
              Atur izin di Akun
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

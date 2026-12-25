"use client";

import { ArrowRight, Database, FileText, Lock, Server, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { DataFlowNote } from "@/components/domain/data-flow-note";
import { cn } from "@/lib/utils";

type FlowView = "ai" | "local";

/**
 * Interactive privacy architecture diagram: lets visitors inspect exactly which
 * data leaves to an AI provider vs which data stays strictly inside their account.
 */
export function PrivacyFlowSection() {
  const [view, setView] = useState<FlowView>("ai");

  return (
    <section
      aria-labelledby="heading-privasi"
      className="border-t border-navy-2 bg-navy py-20 text-white sm:py-28"
    >
      <div className="mx-auto flex max-w-[1200px] flex-col gap-10 px-4 sm:px-8 lg:px-10">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <h2
              id="heading-privasi"
              className="text-balance font-head text-3xl leading-[1.14] text-white sm:text-[2.5rem]"
            >
              Profilmu tidak pernah keluar ke penyedia AI.
            </h2>
            <p className="mt-3 font-body text-base leading-relaxed text-white/80">
              Pilih jalur di samping untuk melihat data mana yang dikirim saat
              membaca lowongan dan data mana yang tetap di server kami.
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
        </div>

        {/* Interactive two-lane data flow diagram */}
        <div
          data-testid="privacy-flow-diagram"
          data-view={view}
          className="grid gap-4 rounded-lg border border-white/15 bg-navy-2/80 p-5 sm:p-7"
        >
          {/* Lane 1: Public posting text -> PII Redaction -> AI Provider */}
          <div
            className={cn(
              "rounded-md border p-4 transition-colors sm:p-5",
              view === "ai"
                ? "border-sky bg-navy ring-1 ring-sky/40"
                : "border-white/15 bg-navy/90",
            )}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs text-sky">
                Jalur 1 · Pembacaan teks (keluar ke penyedia LLM)
              </span>
              <span
                className={cn(
                  "rounded-pill px-2.5 py-0.5 font-mono text-xs font-semibold",
                  view === "ai"
                    ? "bg-sky text-navy"
                    : "bg-white/15 text-white",
                )}
              >
                {view === "ai" ? "Aktif disorot" : "Terpisah dari profil"}
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
              <div className="flex items-start gap-3 rounded-sm border border-white/15 bg-white/5 p-3.5">
                <FileText className="mt-0.5 size-5 shrink-0 text-sky" aria-hidden="true" />
                <div>
                  <p className="font-body text-sm font-semibold text-white">
                    Teks lowongan publik
                  </p>
                  <p className="font-body text-xs text-white/75">
                    Hanya teks yang kamu tempel. Tidak disimpan tanpa izinmu.
                  </p>
                </div>
              </div>

              <ArrowRight className="hidden size-5 text-sky md:block" aria-hidden="true" />

              <div className="flex items-start gap-3 rounded-sm border border-white/15 bg-white/5 p-3.5">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-sky" aria-hidden="true" />
                <div>
                  <p className="font-body text-sm font-semibold text-white">
                    Redaksi PII otomatis
                  </p>
                  <p className="font-body text-xs text-white/75">
                    NIM, NIK, email, dan nomor telepon disensor sebelum keluar.
                  </p>
                </div>
              </div>

              <ArrowRight className="hidden size-5 text-sky md:block" aria-hidden="true" />

              <div className="flex items-start gap-3 rounded-sm border border-sky/50 bg-sky/10 p-3.5">
                <Server className="mt-0.5 size-5 shrink-0 text-sky" aria-hidden="true" />
                <div>
                  <p className="font-body text-sm font-semibold text-white">
                    Penyedia AI (hanya baca)
                  </p>
                  <p className="font-body text-xs text-white/75">
                    Keluaran wajib kutipan sumber; tidak menghitung kelayakan.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Lane 2: Student Profile -> Local Rule Engine -> Supabase RLS */}
          <div
            className={cn(
              "rounded-md border p-4 transition-colors sm:p-5",
              view === "local"
                ? "border-sky bg-navy ring-1 ring-sky/40"
                : "border-white/15 bg-navy/90",
            )}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-sky">
                <Lock className="size-3.5" aria-hidden="true" />
                Jalur 2 · Data pribadimu (tidak pernah ke penyedia AI)
              </span>
              <span
                className={cn(
                  "rounded-pill px-2.5 py-0.5 font-mono text-xs font-semibold",
                  view === "local"
                    ? "bg-sky text-navy"
                    : "bg-ok-bg text-ok",
                )}
              >
                Tetap di server kami
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
              <div className="flex items-start gap-3 rounded-sm border border-white/15 bg-white/5 p-3.5">
                <Lock className="mt-0.5 size-5 shrink-0 text-sky" aria-hidden="true" />
                <div>
                  <p className="font-body text-sm font-semibold text-white">
                    Profil akademik & dokumen
                  </p>
                  <p className="font-body text-xs text-white/75">
                    Email, prodi, semester, IPK, keterampilan, riwayat lamaran.
                  </p>
                </div>
              </div>

              <ArrowRight className="hidden size-5 text-sky md:block" aria-hidden="true" />

              <div className="flex items-start gap-3 rounded-sm border border-white/15 bg-white/5 p-3.5">
                <Server className="mt-0.5 size-5 shrink-0 text-sky" aria-hidden="true" />
                <div>
                  <p className="font-body text-sm font-semibold text-white">
                    Mesin kelayakan lokal
                  </p>
                  <p className="font-body text-xs text-white/75">
                    Kode deterministik di API FastAPI, tanpa panggilan LLM.
                  </p>
                </div>
              </div>

              <ArrowRight className="hidden size-5 text-sky md:block" aria-hidden="true" />

              <div className="flex items-start gap-3 rounded-sm border border-white/25 bg-white/10 p-3.5">
                <Database className="mt-0.5 size-5 shrink-0 text-sky" aria-hidden="true" />
                <div>
                  <p className="font-body text-sm font-semibold text-white">
                    Supabase Singapura (RLS)
                  </p>
                  <p className="font-body text-xs text-white/75">
                    Bisa diekspor ke JSON atau dihapus tuntas lewat /akun.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="rounded-lg border border-white/15 lg:col-span-7">
            <DataFlowNote />
          </div>
          <div className="flex flex-col gap-3 lg:col-span-5">
            <p className="font-body text-sm leading-relaxed text-white/80">
              Seluruh dasar pemrosesan, retensi data, daftar pihak ketiga, dan
              hak aksesmu tertulis dalam bahasa Indonesia biasa tanpa istilah
              hukum berbelit.
            </p>
            <div className="flex flex-wrap gap-3">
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
      </div>
    </section>
  );
}

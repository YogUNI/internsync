"use client";

import {
  ArrowRight,
  Briefcase,
  GraduationCap,
  Mic,
  Presentation,
  ShieldCheck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { cn } from "@/lib/utils";

const SCENARIOS = [
  {
    key: "wawancara",
    title: "Wawancara magang",
    description:
      "Pertanyaan HR dan user seputar pengalaman proyek, motivasi melamar, dan cara menghadapi kendala.",
    Icon: Briefcase,
  },
  {
    key: "sidang",
    title: "Sidang tugas akhir",
    description:
      "Latihan mempertahankan rumusan masalah, metode, hasil temuan, serta menjawab pertanyaan penguji.",
    Icon: GraduationCap,
  },
  {
    key: "presentasi",
    title: "Presentasi singkat",
    description:
      "Latihan pitch 3 sampai 5 menit dengan pemantauan tempo bicara, jeda, dan kata pengisi.",
    Icon: Presentation,
  },
] as const;

const STYLES = [
  {
    key: "ramah",
    label: "Ramah",
    detail:
      "Penguji memberi jeda nyaman dan umpan balik hangat untuk membantu kamu membangun rasa percaya diri.",
  },
  {
    key: "standar",
    label: "Standar",
    detail:
      "Alur wawancara realistis seperti rekruter magang pada umumnya, lengkap dengan ringkasan struktur jawaban.",
  },
  {
    key: "tegas",
    label: "Tegas",
    detail:
      "Pertanyaan lanjutan tajam untuk menguji konsistensi argumen dan kesiapan menghadapi tekanan wawancara.",
  },
] as const;

export function LatihanPreview() {
  const [selectedScenario, setSelectedScenario] =
    useState<(typeof SCENARIOS)[number]["key"]>("wawancara");
  const [selectedStyle, setSelectedStyle] =
    useState<(typeof STYLES)[number]["key"]>("standar");

  const activeStyle =
    STYLES.find((style) => style.key === selectedStyle) ?? STYLES[1];

  return (
    <section className="flex flex-col gap-6 pb-12">
      <header className="relative overflow-hidden rounded-lg bg-navy p-5 text-white shadow-card sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 size-4 border-t-2 border-r-2 border-sky/50"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-3 size-4 border-b-2 border-l-2 border-sky/50"
        />

        <div className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="inline-flex w-fit items-center gap-1.5 font-mono text-xs tracking-wide text-sky">
              <Mic className="size-3.5 shrink-0" aria-hidden="true" />
              Panggung latihan · Hadir di Fase 8
            </p>
            <h1 className="font-head text-2xl leading-tight text-white sm:text-3xl">
              Ruang Latihan
            </h1>
            <p className="max-w-xl font-body text-sm leading-relaxed text-cloud">
              Latih jawaban wawancara, sidang, atau presentasi bersama penguji
              virtual berkarakter. Rekaman suara tidak pernah disimpan;
              penyimpanan transkrip mati secara bawaan.
            </p>
          </div>

          <div className="flex items-center gap-4 rounded-md border border-white/15 bg-navy-2 p-3.5 sm:min-w-72">
            <Image
              src="/images/mascot/owl-cta.jpg"
              alt="Maskot Ruang Latihan INTERNSYNC"
              width={72}
              height={72}
              className="size-16 shrink-0 rounded-sm border border-white/15 object-cover sm:size-[72px]"
            />
            <div className="flex flex-col gap-1">
              <span className="inline-flex w-fit items-center gap-1 rounded-pill bg-sky px-2.5 py-0.5 font-mono text-xs font-semibold text-navy">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Privasi suara terjaga
              </span>
              <p className="font-body text-xs leading-relaxed text-cloud">
                Suara diproses langsung tanpa rekaman permanen.
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-head text-lg text-navy">
            Pilih situasi latihan
          </h2>
          <p className="font-mono text-xs text-ink-muted">Pratinjau S6</p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {SCENARIOS.map(({ key, title, description, Icon }) => {
            const active = selectedScenario === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedScenario(key)}
                className={cn(
                  "flex min-h-36 flex-col items-start gap-3 rounded-lg border p-5 text-left transition-colors",
                  active
                    ? "border-blue bg-white shadow-card ring-1 ring-blue/25"
                    : "border-line bg-white hover:border-line-strong",
                )}
              >
                <span
                  className={cn(
                    "flex size-10 items-center justify-center rounded-sm",
                    active
                      ? "bg-navy text-sky"
                      : "bg-cloud text-action",
                  )}
                >
                  <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-1">
                  <span className="font-head text-base text-navy">{title}</span>
                  <span className="font-body text-sm leading-relaxed text-ink-muted">
                    {description}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4 rounded-lg border border-line bg-white p-5 shadow-card">
          <div className="flex flex-col gap-1">
            <h2 className="font-head text-base text-navy">Gaya penguji</h2>
            <p className="font-body text-xs text-ink-muted">
              Pilih gaya dialog untuk melihat cara penguji merespons jawabanmu.
            </p>
          </div>

          <div
            role="group"
            aria-label="Gaya penguji"
            className="flex flex-wrap gap-2"
          >
            {STYLES.map((style) => {
              const active = selectedStyle === style.key;
              return (
                <button
                  key={style.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedStyle(style.key)}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-pill border px-4 font-body text-sm font-semibold transition-colors",
                    active
                      ? "border-navy bg-navy text-white"
                      : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-navy",
                  )}
                >
                  {style.label}
                </button>
              );
            })}
          </div>

          <p
            data-testid="style-description"
            className="rounded-md border border-line bg-cloud/55 px-4 py-3 font-body text-sm leading-relaxed text-navy"
          >
            {activeStyle.detail}
          </p>
        </div>

        <aside className="flex flex-col gap-3 rounded-lg border border-line bg-white p-5 shadow-card">
          <h2 className="font-head text-base text-navy">Status fitur</h2>
          <p className="font-body text-sm leading-relaxed text-ink-muted">
            Sesi suara & dialog Ruang Latihan sedang disiapkan untuk{" "}
            <span className="font-semibold text-navy">Fase 8</span> setelah
            evaluasi inti selesai.
          </p>
          <button
            type="button"
            disabled
            className="inline-flex min-h-11 w-full items-center justify-center rounded-sm bg-action px-4 font-body text-sm font-semibold text-white opacity-55"
          >
            Mulai latihan (segera di Fase 8)
          </button>
          <Link
            href="/papan"
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-sm border border-line bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
          >
            Siapkan berkas di Papan
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </aside>
      </div>
    </section>
  );
}

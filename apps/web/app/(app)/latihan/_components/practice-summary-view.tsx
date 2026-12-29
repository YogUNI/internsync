"use client";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock,
  Copy,
  Gauge,
  MessageSquareText,
  PauseCircle,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Mascot, type MascotPose } from "@/components/brand/mascot";
import { MetricBar } from "@/components/domain/metric-bar";
import type { PracticeSummary } from "@/lib/api/practice";
import {
  comparePracticeSummaries,
  formatSummaryForClipboard,
} from "@/lib/practice/summary-tools";
import { cn } from "@/lib/utils";

type StructurePart = {
  name: string;
  present: number;
  note?: string;
};

type PracticeSummaryViewProps = {
  summary: PracticeSummary;
  scenarioLabel: string;
  sessionSubtitle?: string | null;
  previousSummary?: PracticeSummary | null;
  isHistory?: boolean;
  onBack?: () => void;
  onRestart: () => void;
};

const TEMPO_LABELS: Record<string, { label: string; tone: string }> = {
  ideal: { label: "Ideal (110–170 kpm)", tone: "bg-ok-bg text-ok" },
  lambat: { label: "Agak pelan (< 110 kpm)", tone: "bg-warn-bg text-warn" },
  cepat: { label: "Agak cepat (> 170 kpm)", tone: "bg-warn-bg text-warn" },
  belum_terukur: { label: "Mode ketik / belum terukur", tone: "bg-cloud text-ink-muted" },
};

const PART_LABELS: Record<string, string> = {
  situasi: "Situasi",
  tugas: "Tugas",
  aksi: "Aksi",
  hasil: "Hasil",
  pertanyaan: "Pertanyaan penelitian",
  metode: "Metode",
  keterbatasan: "Keterbatasan",
  pesan: "Pesan utama",
  bukti: "Bukti / data",
  ajakan: "Ajakan bertindak",
  penutup: "Penutup",
};

function readNumber(obj: Record<string, unknown>, key: string): number {
  const val = obj[key];
  return typeof val === "number" && Number.isFinite(val) ? val : 0;
}

function readString(obj: Record<string, unknown>, key: string, fallback = ""): string {
  const val = obj[key];
  return typeof val === "string" ? val : fallback;
}

function readParts(structure: Record<string, unknown>): StructurePart[] {
  const raw = structure.parts;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item) => ({
      name: readString(item, "name"),
      present: readNumber(item, "present"),
      note: readString(item, "note"),
    }))
    .filter((item) => item.name.length > 0);
}

function formatDecimalId(value: number): string {
  return String(value).replace(".", ",");
}

export function PracticeSummaryView({
  summary,
  scenarioLabel,
  sessionSubtitle,
  previousSummary = null,
  isHistory = false,
  onBack,
  onRestart,
}: PracticeSummaryViewProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const avgWpm = readNumber(summary.tempo, "avg_wpm");
  const tempoStatus = readString(summary.tempo, "status", "belum_terukur");
  const tempoMeta = TEMPO_LABELS[tempoStatus] ?? TEMPO_LABELS.belum_terukur;

  const fillerTotal = readNumber(summary.fillers, "total");
  const fillerPerMin = readNumber(summary.fillers, "per_minute");
  const pauseTotal = readNumber(summary.pauses, "total");
  const pauseAvg = readNumber(summary.pauses, "avg_per_turn");

  const score = readNumber(summary.structure, "score");
  const totalOf = readNumber(summary.structure, "of") || 4;
  const parts = readParts(summary.structure);
  const trendBadges = comparePracticeSummaries(summary, previousSummary);
  const mascotPose: MascotPose =
    score >= Math.ceil(totalOf * 0.75) ? "grateful" : "determined";

  const handleCopySummary = async () => {
    const plain = formatSummaryForClipboard({
      summary,
      scenarioLabel,
      sessionSubtitle,
    });
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(plain);
      } else if (typeof document !== "undefined") {
        const helper = document.createElement("textarea");
        helper.value = plain;
        helper.setAttribute("readonly", "true");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        document.execCommand("copy");
        document.body.removeChild(helper);
      }
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="flex flex-col gap-6 pb-12" aria-label="Rangkuman sesi latihan">
      {isHistory && onBack ? (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-2 font-body text-sm font-medium text-ink-muted transition-colors hover:text-navy"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Kembali ke Ruang Latihan
          </button>
          <span className="rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
            Riwayat sesi
          </span>
        </div>
      ) : null}

      <header className="relative overflow-hidden rounded-[32px] bg-navy p-6 text-white shadow-card sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-sky/12 blur-3xl"
        />
        <div className="relative grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="inline-flex w-fit rounded-pill border border-white/15 bg-navy-2/80 px-3 py-1 font-mono text-xs tracking-wide text-sky">
              Rangkuman {scenarioLabel}
            </p>
            <h1 className="font-head text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
              Struktur jawaban: {score} dari {totalOf} bagian terpenuhi
            </h1>
            {sessionSubtitle ? (
              <p className="font-body text-sm font-medium text-sky">
                {sessionSubtitle}
              </p>
            ) : null}
            <p className="max-w-2xl font-body text-sm leading-relaxed text-cloud/90">
              Ringkasan ini hanya mengukur struktur jawaban dan pola penyampaianmu,
              tanpa menilai kepribadian atau kelayakan dirimu.
            </p>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-navy-2/90 p-4">
            <Mascot
              pose={mascotPose}
              alt="Ilustrasi maskot rangkuman Ruang Latihan"
              size={84}
              priority
              className="w-16 shrink-0 sm:w-20"
            />
            <div className="flex flex-col gap-1">
              <span className="font-mono text-xs text-sky">Jawaban dinilai</span>
              <span className="font-head text-xl text-white">
                {summary.turns_answered} giliran
              </span>
              <span className="font-body text-xs text-cloud">
                Total durasi {summary.duration_total_s} dtk
              </span>
            </div>
          </div>
        </div>
      </header>

      {trendBadges.length > 0 ? (
        <div
          data-testid="practice-trend-strip"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-line bg-white px-5 py-3.5 shadow-card"
        >
          <div className="flex items-center gap-2 font-head text-sm font-semibold text-navy">
            <TrendingUp className="size-4 text-action" aria-hidden="true" />
            Dibanding sesi sebelumnya ({scenarioLabel})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {trendBadges.map((badge) => (
              <span
                key={badge.label}
                className={cn(
                  "rounded-pill px-3 py-1 font-mono text-xs font-semibold",
                  badge.tone === "ok"
                    ? "bg-ok-bg text-ok"
                    : badge.tone === "warn"
                      ? "bg-warn-bg text-warn"
                      : "bg-cloud text-ink-muted",
                )}
              >
                {badge.label}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="flex flex-col gap-2 rounded-[24px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center gap-2 text-ink-muted">
            <Gauge className="size-4 text-action" aria-hidden="true" />
            <span className="font-mono text-xs">Tempo bicara</span>
          </div>
          <p className="font-head text-2xl text-navy">
            {avgWpm > 0 ? `${avgWpm} kpm` : "Belum diukur"}
          </p>
          <span
            className={cn(
              "inline-flex w-fit rounded-pill px-2.5 py-0.5 font-body text-xs font-semibold",
              tempoMeta.tone,
            )}
          >
            {tempoMeta.label}
          </span>
        </article>

        <article className="flex flex-col gap-2 rounded-[24px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center gap-2 text-ink-muted">
            <MessageSquareText className="size-4 text-action" aria-hidden="true" />
            <span className="font-mono text-xs">Kata pengisi</span>
          </div>
          <p className="font-head text-2xl text-navy">{fillerTotal} kata</p>
          <p className="font-body text-xs text-ink-muted">
            {fillerPerMin > 0
              ? `${formatDecimalId(fillerPerMin)} kata/menit`
              : "Cukup bersih"}
          </p>
        </article>

        <article className="flex flex-col gap-2 rounded-[24px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center gap-2 text-ink-muted">
            <PauseCircle className="size-4 text-action" aria-hidden="true" />
            <span className="font-mono text-xs">Jeda panjang (&gt; 1,2 dtk)</span>
          </div>
          <p className="font-head text-2xl text-navy">{pauseTotal} jeda</p>
          <p className="font-body text-xs text-ink-muted">
            Rata-rata {formatDecimalId(pauseAvg)} per jawaban
          </p>
        </article>

        <article className="flex flex-col gap-2 rounded-[24px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center gap-2 text-ink-muted">
            <Clock className="size-4 text-action" aria-hidden="true" />
            <span className="font-mono text-xs">Durasi bicara</span>
          </div>
          <p className="font-head text-2xl text-navy">{summary.duration_total_s} dtk</p>
          <p className="font-body text-xs text-ink-muted">
            {summary.turns_answered} jawaban selesai
          </p>
        </article>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4 rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-head text-lg text-navy">Rincian struktur jawaban</h2>
            <span className="font-mono text-xs text-ink-muted">
              Skor {score}/{totalOf}
            </span>
          </div>

          <MetricBar
            label="Kelengkapan struktur jawaban"
            value={totalOf > 0 ? (score / totalOf) * 100 : 0}
            display={`${score} / ${totalOf} bagian`}
            hint="Diukur dari kelengkapan bagian utama yang muncul pada transkrip jawabanmu."
          />

          <ul className="flex flex-col gap-3">
            {parts.map((part) => {
              const ok = part.present === 1;
              return (
                <li
                  key={part.name}
                  className="flex items-start gap-3 rounded-md border border-line bg-cloud/35 p-3.5"
                >
                  {ok ? (
                    <CheckCircle2
                      className="mt-0.5 size-5 shrink-0 text-ok"
                      aria-hidden="true"
                    />
                  ) : (
                    <CircleAlert
                      className="mt-0.5 size-5 shrink-0 text-warn"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-head text-sm font-semibold text-navy">
                        {PART_LABELS[part.name] ?? part.name}
                      </span>
                      <span
                        className={cn(
                          "rounded-pill px-2.5 py-0.5 font-mono text-xs font-semibold",
                          ok ? "bg-ok-bg text-ok" : "bg-warn-bg text-warn",
                        )}
                      >
                        {ok ? "Terlihat" : "Perlu ditambah"}
                      </span>
                    </div>
                    {part.note ? (
                      <p className="mt-1 font-body text-sm leading-relaxed text-ink-muted">
                        {part.note}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <aside className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-[24px] border border-blue/40 bg-cloud/55 p-5 shadow-card">
            <div className="flex items-center gap-2 text-navy">
              <Sparkles className="size-5 text-action" aria-hidden="true" />
              <h2 className="font-head text-base">Satu saran paling berdampak</h2>
            </div>
            <p
              data-testid="practice-advice"
              className="font-body text-sm leading-relaxed text-navy"
            >
              {summary.advice}
            </p>
          </div>

          <div className="rounded-[24px] border border-line bg-white p-5">
            <p className="font-body text-xs leading-relaxed text-ink-muted">
              Catatan jujur: akurasi pengenalan suara bergantung pada mikrofon dan
              ruangan. Karakter virtual bukan manusia dan tidak menggantikan latihan
              bersama mentor atau teman.
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-pill bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Latihan lagi
            </button>
            <button
              type="button"
              data-testid="copy-summary-btn"
              onClick={() => void handleCopySummary()}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-pill border border-line bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
            >
              {copied ? (
                <>
                  <Check className="size-4 text-ok" aria-hidden="true" />
                  Rangkuman tersalin
                </>
              ) : (
                <>
                  <Copy className="size-4 text-action" aria-hidden="true" />
                  Salin rangkuman
                </>
              )}
            </button>
            <Link
              href="/papan"
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-pill border border-line bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
            >
              Kembali ke Papan
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </aside>
      </div>
    </section>
  );
}

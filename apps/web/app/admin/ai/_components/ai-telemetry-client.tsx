"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  BookOpen,
  ClipboardCheck,
  Clock,
  Compass,
  FileSearch,
  FileText,
  FolderCheck,
  HeartHandshake,
  Image as ImageIcon,
  Link2,
  MessageSquare,
  MessagesSquare,
  Mic,
  RefreshCw,
  Target,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  fetchAdminAiTelemetry,
  formatIdDateTime,
  formatIdInt,
  formatIdPercent,
  formatUsd,
} from "@/lib/api/admin";
import { problemMessage } from "@/lib/api/problem";
import { cn } from "@/lib/utils";

import {
  BudgetBurnBar,
  DailyUsageSvgChart,
  HorizontalBarList,
  RadialScoreGauge,
} from "../../_components/admin-charts";
import { AdminPageHeader } from "../../_components/admin-shell";
import { useAdminToken } from "../../_components/use-admin-token";

const FIELD_LABELS: Record<string, string> = {
  position: "Posisi magang",
  company: "Nama perusahaan",
  field_area: "Bidang pekerjaan",
  location: "Lokasi",
  work_mode: "Mode kerja",
  duration_months: "Durasi magang",
  start_date: "Tanggal mulai",
  deadline: "Tenggat lamaran",
  min_semester: "Semester minimal",
  accepted_majors: "Jurusan diterima",
  min_gpa: "IPK minimal",
  required_documents: "Dokumen wajib",
  required_skills: "Keterampilan wajib",
  preferred_skills: "Keterampilan nilai tambah",
  program_type: "Jenis program",
  benefits: "Manfaat / uang saku",
  contact: "Kontak / tautan",
};

const KIND_META: Record<string, { label: string; Icon: typeof FileSearch }> = {
  extract: { label: "Bedah lowongan", Icon: FileSearch },
  assistant: { label: "Asisten Percakapan", Icon: MessageSquare },
  dialog: { label: "Ruang Latihan (Dialog)", Icon: Mic },
  guide: { label: "Panduan kampus", Icon: BookOpen },
  rubric: { label: "Rangkuman latihan", Icon: ClipboardCheck },
};

const KB_DOC_ICONS: Record<string, typeof Compass> = {
  "01_internsync_product": Compass,
  "02_cv_dan_portofolio": FileText,
  "03_strategi_magang_id": Target,
  "04_wawancara_dan_star": MessagesSquare,
  "05_dokumen_dan_administrasi": FolderCheck,
  "06_mental_dan_persiapan": HeartHandshake,
};

const DAY_OPTIONS = [7, 14, 30] as const;

export function AiTelemetryClient() {
  const { token, ready } = useAdminToken();
  const [days, setDays] = useState<(typeof DAY_OPTIONS)[number]>(14);
  const [metric, setMetric] = useState<"cost_usd" | "requests">("cost_usd");

  const query = useQuery({
    queryKey: ["admin", "ai-telemetry", days],
    enabled: ready && Boolean(token),
    queryFn: ({ signal }) => fetchAdminAiTelemetry(token as string, days, signal),
  });

  const data = query.data;
  const totalPeriodCost = (data?.daily_usage ?? []).reduce(
    (acc, item) => acc + item.cost_usd,
    0,
  );
  const totalPeriodReq = (data?.daily_usage ?? []).reduce(
    (acc, item) => acc + item.requests,
    0,
  );
  const todayUsage =
    data && data.daily_usage.length > 0
      ? data.daily_usage[data.daily_usage.length - 1]
      : null;

  const srcTotal = data
    ? data.extraction_perf.by_source_type.text +
      data.extraction_perf.by_source_type.url +
      data.extraction_perf.by_source_type.image
    : 0;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Telemetri AI & Peta Akurasi"
        description="Pantau tren biaya LLM harian, kecepatan ekstraksi, bidang yang paling sering dikoreksi pengguna, serta skor Golden Set terverifikasi."
        actions={
          <>
            <div
              role="group"
              aria-label="Rentang hari telemetri"
              className="inline-flex rounded-xl border border-line bg-white p-1"
            >
              {DAY_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDays(opt)}
                  aria-pressed={days === opt}
                  className={cn(
                    "min-h-11 rounded-lg px-3 font-mono text-xs font-semibold transition-colors",
                    days === opt
                      ? "bg-navy text-white"
                      : "text-navy hover:bg-cloud",
                  )}
                >
                  {opt} hari
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              <RefreshCw
                className={cn(
                  "size-4",
                  query.isFetching && "animate-spin motion-reduce:animate-none",
                )}
                aria-hidden="true"
              />
              Muat ulang
            </Button>
          </>
        }
      />

      {!ready || query.isLoading ? (
        <div className="space-y-5" aria-busy="true" aria-label="Memuat telemetri AI">
          <div className="h-24 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none" />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="h-80 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none lg:col-span-8" />
            <div className="h-80 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none lg:col-span-4" />
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="h-72 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none" />
            <div className="h-72 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none" />
          </div>
        </div>
      ) : query.isError ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-danger/30 bg-danger-bg p-5 text-danger sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm">{problemMessage(query.error)}</p>
          </div>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : data ? (
        <>
          {typeof data.llm_budget_daily_usd === "number" &&
          data.llm_budget_daily_usd > 0 ? (
            <BudgetBurnBar
              spentUsd={todayUsage?.cost_usd ?? 0}
              budgetUsd={data.llm_budget_daily_usd}
              keyCount={data.llm_key_count}
            />
          ) : null}

          {/* Row 1: Daily Interactive SVG Bar Chart + Feature Share Breakdown */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1 lg:col-span-8">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Penggunaan LLM ({data.days} hari terakhir)
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-ink-muted tabular-nums">
                    Total{" "}
                    <strong className="font-semibold text-navy">
                      {formatUsd(totalPeriodCost)}
                    </strong>{" "}
                    · {formatIdInt(totalPeriodReq)} permintaan · Arahkan kursor ke batang
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Pilih metrik grafik"
                  className="inline-flex rounded-xl border border-line bg-cloud/50 p-1"
                >
                  <button
                    type="button"
                    onClick={() => setMetric("cost_usd")}
                    aria-pressed={metric === "cost_usd"}
                    className={cn(
                      "min-h-11 rounded-lg px-3 font-body text-xs font-semibold transition-colors",
                      metric === "cost_usd"
                        ? "bg-action text-white"
                        : "text-navy hover:bg-white",
                    )}
                  >
                    Biaya USD
                  </button>
                  <button
                    type="button"
                    onClick={() => setMetric("requests")}
                    aria-pressed={metric === "requests"}
                    className={cn(
                      "min-h-11 rounded-lg px-3 font-body text-xs font-semibold transition-colors",
                      metric === "requests"
                        ? "bg-action text-white"
                        : "text-navy hover:bg-white",
                    )}
                  >
                    Permintaan
                  </button>
                </div>
              </div>

              <DailyUsageSvgChart data={data.daily_usage} metric={metric} />
            </section>

            <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1 lg:col-span-4">
              <h2 className="font-head text-base font-bold text-navy">
                Rincian per Fitur AI
              </h2>
              <p className="mt-0.5 font-body text-xs text-ink-muted">
                Porsi biaya & token {data.days} hari terakhir (0 PII)
              </p>

              {data.usage_by_kind.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-line bg-cloud/35 px-4 py-6 text-center font-body text-xs text-ink-muted">
                  Belum ada panggilan LLM tercatat pada periode ini.
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5" role="list">
                  {data.usage_by_kind.map((item) => {
                    const meta = KIND_META[item.kind] ?? {
                      label: item.kind,
                      Icon: FileSearch,
                    };
                    const Icon = meta.Icon;
                    const sharePct =
                      totalPeriodCost > 0
                        ? Math.round((item.cost_usd / totalPeriodCost) * 100)
                        : 0;
                    return (
                      <li
                        key={item.kind}
                        className="rounded-xl border border-line bg-cloud/25 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white text-action ring-1 ring-line">
                              <Icon className="size-3.5" aria-hidden="true" />
                            </span>
                            <span className="truncate font-body text-xs font-semibold text-navy">
                              {meta.label}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-xs font-bold text-action tabular-nums">
                            {formatUsd(item.cost_usd)}
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-pill bg-white">
                          <div
                            className="h-full rounded-pill bg-action"
                            style={{ width: `${Math.max(4, sharePct)}%` }}
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-ink-muted tabular-nums">
                          <span>
                            {formatIdInt(item.requests)}x ·{" "}
                            {formatIdInt(item.input_tokens + item.output_tokens)} token
                          </span>
                          <span className="font-semibold text-navy">{sharePct}%</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {data.usage_by_model.length > 0 ? (
                <div className="mt-4 border-t border-line pt-3.5">
                  <p className="mb-2 font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                    Model aktif
                  </p>
                  <ul className="space-y-1.5" role="list">
                    {data.usage_by_model.map((m) => (
                      <li
                        key={m.model}
                        className="flex items-center justify-between gap-2 rounded-lg bg-cloud/40 px-2.5 py-1.5 font-mono text-xs tabular-nums"
                      >
                        <span className="truncate font-medium text-navy">{m.model}</span>
                        <span className="shrink-0 font-semibold text-action">
                          {formatIdInt(m.requests)}x
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          </div>

          {/* Row 2: 17-Field Correction Map + Extraction & Practice Performance */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1 lg:col-span-6">
              <div className="mb-4 flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Peta Koreksi 17 Bidang Ekstraksi
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Bidang yang paling sering disunting mahasiswa saat meninjau hasil bedah
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-pill bg-cloud px-2.5 py-0.5 font-mono text-xs font-semibold text-navy tabular-nums">
                  {formatIdInt(data.field_corrections_total)} koreksi
                </span>
              </div>

              <HorizontalBarList
                items={data.field_corrections.map((fc) => ({
                  id: fc.field,
                  label: FIELD_LABELS[fc.field] ?? fc.field,
                  value: fc.count,
                  sublabel: formatIdPercent(fc.pct),
                  tone: fc.pct >= 20 ? "warn" : "action",
                }))}
                emptyLabel="Belum ada koreksi bidang yang dicatat pengguna."
              />
            </section>

            <div className="flex flex-col gap-5 lg:col-span-6">
              <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-head text-base font-bold text-navy">
                      Performa Pipeline Ekstraksi
                    </h2>
                    <p className="font-body text-xs text-ink-muted">
                      Total {formatIdInt(data.extraction_perf.total_count)} ekstraksi tercatat
                    </p>
                  </div>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-cloud text-action">
                    <Clock className="size-4" aria-hidden="true" />
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-line bg-cloud/35 p-3">
                    <p className="font-body text-[11px] text-ink-muted">Rata-rata</p>
                    <p className="mt-1 font-mono text-base font-bold text-navy tabular-nums">
                      {formatIdInt(data.extraction_perf.avg_latency_ms)} ms
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-cloud/35 p-3">
                    <p className="font-body text-[11px] text-ink-muted">Latensi P95</p>
                    <p className="mt-1 font-mono text-base font-bold text-navy tabular-nums">
                      {formatIdInt(data.extraction_perf.p95_latency_ms)} ms
                    </p>
                  </div>
                  <div className="rounded-xl border border-ok/30 bg-ok-bg/50 p-3">
                    <p className="font-body text-[11px] text-ok">Tingkat gagal</p>
                    <p className="mt-1 font-mono text-base font-bold text-ok tabular-nums">
                      {formatIdPercent(data.extraction_perf.failure_rate_pct)}
                    </p>
                  </div>
                </div>

                {/* Segmented Input Source Bar */}
                <div className="mt-4 space-y-2.5">
                  <div className="flex h-2 w-full overflow-hidden rounded-pill bg-cloud">
                    {srcTotal > 0 ? (
                      <>
                        <div
                          className="h-full bg-navy"
                          style={{
                            width: `${(data.extraction_perf.by_source_type.text / srcTotal) * 100}%`,
                          }}
                        />
                        <div
                          className="h-full bg-action"
                          style={{
                            width: `${(data.extraction_perf.by_source_type.url / srcTotal) * 100}%`,
                          }}
                        />
                        <div
                          className="h-full bg-sky"
                          style={{
                            width: `${(data.extraction_perf.by_source_type.image / srcTotal) * 100}%`,
                          }}
                        />
                      </>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                    <div className="flex items-center justify-between rounded-lg border border-line px-2.5 py-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
                        <FileText className="size-3.5 text-navy" aria-hidden="true" />
                        Teks
                      </span>
                      <strong className="text-navy">
                        {formatIdInt(data.extraction_perf.by_source_type.text)}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-line px-2.5 py-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
                        <Link2 className="size-3.5 text-action" aria-hidden="true" />
                        Tautan
                      </span>
                      <strong className="text-navy">
                        {formatIdInt(data.extraction_perf.by_source_type.url)}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-line px-2.5 py-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
                        <ImageIcon className="size-3.5 text-action" aria-hidden="true" />
                        Poster
                      </span>
                      <strong className="text-navy">
                        {formatIdInt(data.extraction_perf.by_source_type.image)}
                      </strong>
                    </div>
                  </div>
                </div>

                {data.extraction_perf.top_errors.length > 0 ? (
                  <div className="mt-3.5 border-t border-line pt-3">
                    <p className="mb-1.5 font-mono text-xs font-semibold text-ink-muted">
                      Kode galat tersering
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {data.extraction_perf.top_errors.map((err) => (
                        <span
                          key={err.error_code}
                          className="rounded-pill border border-danger/30 bg-danger-bg px-2.5 py-0.5 font-mono text-xs text-danger tabular-nums"
                        >
                          {err.error_code}: {formatIdInt(err.count)}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>

              <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-head text-base font-bold text-navy">
                      Aktivitas Ruang Latihan 3D
                    </h2>
                    <p className="font-body text-xs text-ink-muted">
                      Statistik sesi agregat (tanpa transkrip atau rekaman suara)
                    </p>
                  </div>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-cloud text-action">
                    <Mic className="size-4" aria-hidden="true" />
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-line bg-cloud/35 p-3">
                    <p className="font-body text-[11px] text-ink-muted">Total sesi</p>
                    <p className="mt-1 font-mono text-base font-bold text-navy tabular-nums">
                      {formatIdInt(data.practice_stats.total_sessions)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-ok/30 bg-ok-bg/50 p-3">
                    <p className="font-body text-[11px] text-ok">Selesai</p>
                    <p className="mt-1 font-mono text-base font-bold text-ok tabular-nums">
                      {formatIdInt(data.practice_stats.completed_sessions)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-cloud/35 p-3">
                    <p className="font-body text-[11px] text-ink-muted">Rata-rata</p>
                    <p className="mt-1 font-mono text-base font-bold text-navy tabular-nums">
                      {String(data.practice_stats.avg_duration_min).replace(".", ",")} mnt
                    </p>
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* Row 3: Scientific Golden Set Scorecards with Radial Gauges */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-navy text-sky">
                  <Award className="size-4" aria-hidden="true" />
                </span>
                <h2 className="font-head text-base font-bold text-navy">
                  Benchmark Ilmiah Golden Set (eval/reports)
                </h2>
              </div>
              <span className="font-mono text-xs text-ink-muted">
                Diperbarui {formatIdDateTime(data.generated_at)}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* NER IndoBERT v2 */}
              <article className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-semibold tracking-wider text-action uppercase">
                      Tier 2 · ONNX INT8
                    </span>
                    <h3 className="mt-0.5 font-head text-sm font-bold text-navy">
                      Ekstraksi NER IndoBERT v2
                    </h3>
                  </div>
                  {data.golden_benchmarks.ner_indobert_v2 ? (
                    <RadialScoreGauge
                      valuePct={
                        data.golden_benchmarks.ner_indobert_v2.core_f1_macro * 100
                      }
                      label="Core F1 Macro NER"
                      tone="action"
                    />
                  ) : null}
                </div>
                {data.golden_benchmarks.ner_indobert_v2 ? (
                  <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 font-mono text-xs tabular-nums">
                    <div>
                      <dt className="text-[10px] text-ink-muted">Halusinasi</dt>
                      <dd className="mt-0.5 font-bold text-ok">
                        {formatIdPercent(
                          data.golden_benchmarks.ner_indobert_v2.hallucination_rate *
                            100,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-ink-muted">Latensi P95</dt>
                      <dd className="mt-0.5 font-bold text-navy">
                        {formatIdInt(
                          data.golden_benchmarks.ner_indobert_v2.latency_p95_ms,
                        )}{" "}
                        ms
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-ink-muted">Sampel</dt>
                      <dd className="mt-0.5 font-bold text-navy">
                        {formatIdInt(
                          data.golden_benchmarks.ner_indobert_v2.example_count,
                        )}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-3 font-body text-xs text-ink-muted">
                    Laporan benchmark NER belum tersedia di server ini.
                  </p>
                )}
              </article>

              {/* Assistant Tier C */}
              <article className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-semibold tracking-wider text-action uppercase">
                      Intent Router · ONNX
                    </span>
                    <h3 className="mt-0.5 font-head text-sm font-bold text-navy">
                      Router Asisten Tier C
                    </h3>
                  </div>
                  {data.golden_benchmarks.assistant_tier_c ? (
                    <RadialScoreGauge
                      valuePct={
                        data.golden_benchmarks.assistant_tier_c.intent_accuracy *
                        100
                      }
                      label="Intent Accuracy Asisten"
                      tone="navy"
                    />
                  ) : null}
                </div>
                {data.golden_benchmarks.assistant_tier_c ? (
                  <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 font-mono text-xs tabular-nums">
                    <div>
                      <dt className="text-[10px] text-ink-muted">Slot F1</dt>
                      <dd className="mt-0.5 font-bold text-navy">
                        {formatIdPercent(
                          data.golden_benchmarks.assistant_tier_c.slot_f1 * 100,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-ink-muted">OOS False</dt>
                      <dd className="mt-0.5 font-bold text-ok">
                        {formatIdPercent(
                          data.golden_benchmarks.assistant_tier_c
                            .oos_false_trigger_rate * 100,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-ink-muted">Latensi P50</dt>
                      <dd className="mt-0.5 font-bold text-navy">
                        {formatIdInt(
                          data.golden_benchmarks.assistant_tier_c.latency_p50_ms,
                        )}{" "}
                        ms
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-3 font-body text-xs text-ink-muted">
                    Laporan model card Asisten belum tersedia di server ini.
                  </p>
                )}
              </article>

              {/* RAG BM25 */}
              <article className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-semibold tracking-wider text-ok uppercase">
                      Retrieval · BM25 Lokal
                    </span>
                    <h3 className="mt-0.5 font-head text-sm font-bold text-navy">
                      Retrieval RAG BM25
                    </h3>
                  </div>
                  {data.golden_benchmarks.rag_bm25 ? (
                    <RadialScoreGauge
                      valuePct={
                        data.golden_benchmarks.rag_bm25.recall_at_3 * 100
                      }
                      label="Recall@3 RAG"
                      tone="ok"
                    />
                  ) : null}
                </div>
                {data.golden_benchmarks.rag_bm25 ? (
                  <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 font-mono text-xs tabular-nums">
                    <div>
                      <dt className="text-[10px] text-ink-muted">MRR@3</dt>
                      <dd className="mt-0.5 font-bold text-ok">
                        {formatIdPercent(
                          data.golden_benchmarks.rag_bm25.mrr_at_3 * 100,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-ink-muted">Bagian KB</dt>
                      <dd className="mt-0.5 font-bold text-navy">
                        {formatIdInt(
                          data.golden_benchmarks.rag_bm25.kb_chunk_count,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-ink-muted">Kueri Uji</dt>
                      <dd className="mt-0.5 font-bold text-navy">
                        {formatIdInt(
                          data.golden_benchmarks.rag_bm25.total_queries,
                        )}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-3 font-body text-xs text-ink-muted">
                    Laporan evaluasi RAG belum tersedia di server ini.
                  </p>
                )}
              </article>
            </div>
          </section>

          {/* Row 4: Assistant Knowledge Base Coverage Monitor */}
          {data.kb_coverage ? (
            <section
              aria-label="Cakupan Knowledge Base Asisten"
              className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-cloud text-action">
                    <BookOpen className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-head text-base font-bold text-navy">
                      Cakupan Knowledge Base Asisten
                    </h2>
                    <p className="font-body text-xs text-ink-muted">
                      Distribusi materi panduan magang aktif & rekap penilaian anonim per topik KB
                    </p>
                  </div>
                </div>
                <span className="rounded-pill border border-line-strong bg-cloud/60 px-3 py-1 font-mono text-xs font-semibold text-navy tabular-nums">
                  {formatIdInt(data.kb_coverage.total_docs)} dokumen ·{" "}
                  {formatIdInt(data.kb_coverage.total_chunks)} bagian aktif
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {data.kb_coverage.documents.map((doc) => {
                  const totalFb = doc.helpful + doc.unhelpful;
                  const DocIcon = KB_DOC_ICONS[doc.doc_id] ?? BookOpen;
                  const densityPct =
                    data.kb_coverage && data.kb_coverage.total_chunks > 0
                      ? Math.round(
                          (doc.chunk_count / data.kb_coverage.total_chunks) * 100,
                        )
                      : 0;
                  return (
                    <article
                      key={doc.doc_id}
                      className="flex flex-col justify-between rounded-xl border border-line bg-cloud/20 p-3.5 transition-colors hover:border-line-strong hover:bg-cloud/40"
                    >
                      <div>
                        <div className="flex items-start gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-action ring-1 ring-line">
                            <DocIcon className="size-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-head text-xs font-bold text-navy">
                                {doc.doc_title}
                              </h3>
                              <span className="shrink-0 rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-action ring-1 ring-line tabular-nums">
                                {formatIdInt(doc.chunk_count)}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate font-mono text-[10px] text-ink-muted">
                              {doc.doc_id}
                            </p>
                          </div>
                        </div>

                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-pill bg-white">
                          <div
                            className="h-full rounded-pill bg-action"
                            style={{ width: `${Math.min(100, Math.max(8, densityPct * 3))}%` }}
                          />
                        </div>

                        {doc.sample_sections.length > 0 ? (
                          <p className="mt-2 line-clamp-2 font-body text-xs text-ink-muted">
                            {doc.sample_sections.join(" · ")}
                          </p>
                        ) : null}
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-line pt-2 font-mono text-[11px] tabular-nums">
                        <span className="text-ink-muted">Penilaian topik</span>
                        {totalFb > 0 ? (
                          <span className="font-semibold text-navy">
                            <span className="text-ok">
                              {formatIdInt(doc.helpful)} baik
                            </span>
                            {" · "}
                            <span className="text-danger">
                              {formatIdInt(doc.unhelpful)} kurang
                            </span>
                          </span>
                        ) : (
                          <span className="text-ink-muted">Belum ada</span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {data.kb_coverage.unmapped_feedback.helpful +
                data.kb_coverage.unmapped_feedback.unhelpful >
              0 ? (
                <p className="mt-3 font-mono text-xs text-ink-muted tabular-nums">
                  Topik umum tanpa dokumen KB spesifik:{" "}
                  <strong className="text-ok">
                    {formatIdInt(data.kb_coverage.unmapped_feedback.helpful)} membantu
                  </strong>
                  {" · "}
                  <strong className="text-danger">
                    {formatIdInt(data.kb_coverage.unmapped_feedback.unhelpful)} kurang
                  </strong>
                </p>
              ) : null}
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

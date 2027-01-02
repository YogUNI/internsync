"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Award,
  BriefcaseBusiness,
  CalendarRange,
  CheckCircle2,
  Download,
  FileText,
  GraduationCap,
  Layers,
  RefreshCw,
  Repeat,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import {
  type OpportunityDomain,
  buildMonthlyGrowthReportMd,
  buildSafeMonthlyReportCsv,
  fetchAdminGrowth,
  fetchAdminPresence,
  formatIdDateTime,
  formatIdInt,
  formatIdMonth,
  formatIdPercent,
  formatUsd,
} from "@/lib/api/admin";
import { problemMessage } from "@/lib/api/problem";
import { cn } from "@/lib/utils";

import {
  HorizontalBarList,
  LivePresenceStrip,
  MonthlyGrowthSvgChart,
  type MonthlyMetricKey,
} from "../../_components/admin-charts";
import { AdminPageHeader } from "../../_components/admin-shell";
import { useAdminToken } from "../../_components/use-admin-token";

const METRIC_TABS: readonly { id: MonthlyMetricKey; label: string }[] = [
  { id: "new_users", label: "Pendaftar Baru" },
  { id: "extractions", label: "Bedah Lowongan" },
  { id: "applications_applied", label: "Lamaran Dikirim" },
  { id: "practice_sessions", label: "Ruang Latihan" },
  { id: "portfolios_published", label: "Portofolio Terbit" },
  { id: "llm_cost_usd", label: "Biaya AI" },
];

const DOMAIN_LABELS: Record<OpportunityDomain, string> = {
  teknologi: "Teknologi & IT",
  data: "Data & Analitik",
  desain: "Desain & UI/UX",
  pemasaran: "Pemasaran & Humas",
  keuangan: "Keuangan & Akuntansi",
  sdm: "SDM & Psikologi",
  bisnis: "Bisnis & Produk",
  hukum: "Hukum & Kepatuhan",
  teknik: "Teknik & Industri",
  lainnya: "Lainnya",
};

export function GrowthClient() {
  const { token, ready } = useAdminToken();
  const { show } = useToast();

  const [months, setMonths] = useState<6 | 12>(6);
  const [metric, setMetric] = useState<MonthlyMetricKey>("new_users");

  const growthQuery = useQuery({
    queryKey: ["admin", "growth", months],
    enabled: ready && Boolean(token),
    queryFn: ({ signal }) => fetchAdminGrowth(token as string, months, signal),
  });

  const presenceQuery = useQuery({
    queryKey: ["admin", "presence"],
    enabled: ready && Boolean(token),
    queryFn: ({ signal }) => fetchAdminPresence(token as string, signal),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  const data = growthQuery.data;
  const livePresence = presenceQuery.data ?? data?.live_presence;

  function handleExportCsv() {
    if (!data || data.monthly_series.length === 0) return;
    const csv = buildSafeMonthlyReportCsv(data.monthly_series);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `internsync-rapor-bulanan-${months}bln-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    show("Rapor bulanan CSV (0 PII) berhasil diunduh.");
  }

  function handleExportMd() {
    if (!data) return;
    const md = buildMonthlyGrowthReportMd(data);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `internsync-laporan-pertumbuhan-${months}bln-${stamp}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    show("Laporan pertumbuhan Markdown (0 PII) berhasil diunduh.");
  }

  const totals = data
    ? data.monthly_series.reduce(
        (acc, row) => ({
          new_users: acc.new_users + row.new_users,
          extractions: acc.extractions + row.extractions,
          eligibility_runs: acc.eligibility_runs + row.eligibility_runs,
          applications_applied: acc.applications_applied + row.applications_applied,
          practice_sessions: acc.practice_sessions + row.practice_sessions,
          portfolios_published: acc.portfolios_published + row.portfolios_published,
          llm_cost_usd: acc.llm_cost_usd + row.llm_cost_usd,
        }),
        {
          new_users: 0,
          extractions: 0,
          eligibility_runs: 0,
          applications_applied: 0,
          practice_sessions: 0,
          portfolios_published: 0,
          llm_cost_usd: 0,
        },
      )
    : null;

  const returningRatePct =
    data && data.kpis.mau > 0
      ? Math.round((data.kpis.returning_users_30d / data.kpis.mau) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Pertumbuhan & Rapor Bulanan"
        description="Pantau akun mahasiswa terdaftar, pengunjung online real-time, progres bulanan, dan kesenjangan minat vs lowongan (100% data riil, 0 PII)."
        actions={
          <>
            <div
              role="group"
              aria-label="Rentang bulan laporan"
              className="inline-flex rounded-xl border border-line-strong bg-white p-1"
            >
              {([6, 12] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMonths(m)}
                  aria-pressed={months === m}
                  className={cn(
                    "min-h-9 rounded-lg px-3 font-mono text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    months === m
                      ? "bg-navy text-white"
                      : "text-ink-muted hover:text-navy",
                  )}
                >
                  {m} bln
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={!data || data.monthly_series.length === 0}
              onClick={handleExportCsv}
            >
              <Download className="size-4" aria-hidden="true" />
              Unduh CSV
            </Button>
            <Button type="button" disabled={!data} onClick={handleExportMd}>
              <FileText className="size-4" aria-hidden="true" />
              Laporan (.md)
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void growthQuery.refetch();
                void presenceQuery.refetch();
              }}
              disabled={growthQuery.isFetching}
            >
              <RefreshCw
                className={cn(
                  "size-4",
                  growthQuery.isFetching && "animate-spin motion-reduce:animate-none",
                )}
                aria-hidden="true"
              />
              Muat ulang
            </Button>
          </>
        }
      />

      {/* Row 1: Real-Time Online Visitors & Logged-In Students */}
      <LivePresenceStrip
        presence={livePresence}
        isRefreshing={presenceQuery.isFetching}
      />

      {!ready || growthQuery.isLoading ? (
        <div className="space-y-5" aria-busy="true" aria-label="Memuat laporan pertumbuhan">
          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="h-36 bg-white p-5">
                <div className="h-4 w-28 animate-pulse rounded bg-cloud/80 motion-reduce:animate-none" />
                <div className="mt-4 h-9 w-24 animate-pulse rounded bg-cloud/80 motion-reduce:animate-none" />
                <div className="mt-4 h-3 w-36 animate-pulse rounded bg-cloud/80 motion-reduce:animate-none" />
              </div>
            ))}
          </div>
          <div className="h-72 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none" />
        </div>
      ) : growthQuery.isError ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-danger/30 bg-danger-bg p-5 text-danger sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-head text-sm font-semibold">
                Gagal memuat laporan pertumbuhan
              </p>
              <p className="font-body text-sm">{problemMessage(growthQuery.error)}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => void growthQuery.refetch()}
          >
            Coba lagi
          </Button>
        </div>
      ) : data ? (
        <>
          {/* Row 2: Architectural Hairline KPI Strip (Cell #1 Deep Navy Spotlight) */}
          <section
            aria-label="Ringkasan pertumbuhan mahasiswa"
            className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-line-strong/80 bg-line shadow-1 sm:grid-cols-2 xl:grid-cols-4"
          >
            {/* Cell 1: Deep Navy Spotlight */}
            <article className="flex flex-col justify-between bg-navy p-5 text-white">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[11px] font-medium tracking-wider text-sky uppercase">
                  Mahasiswa terdaftar
                </p>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-navy-2 text-sky ring-1 ring-white/10">
                  <Users className="size-4" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-baseline gap-2.5">
                <p className="font-head text-4xl font-bold tracking-tight text-white tabular-nums">
                  {formatIdInt(data.kpis.total_users)}
                </p>
                <span className="rounded-pill bg-sky/20 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-sky tabular-nums">
                  +{formatIdInt(data.kpis.new_users_this_month)} bln ini
                </span>
              </div>
              <p className="mt-3 font-mono text-xs text-cloud/75 tabular-nums">
                7 hari +{formatIdInt(data.kpis.new_users_7d)} · 30 hari +
                {formatIdInt(data.kpis.new_users_30d)}
                {data.kpis.mom_growth_pct !== null
                  ? ` · MoM ${data.kpis.mom_growth_pct > 0 ? "+" : ""}${formatIdPercent(data.kpis.mom_growth_pct)}`
                  : ""}
              </p>
            </article>

            {/* Cell 2: Active Users (MAU / WAU / DAU) */}
            <article className="flex flex-col justify-between bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-body text-xs font-semibold text-ink-muted">
                  Pengguna aktif bulanan (MAU)
                </p>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-cloud text-action">
                  <Activity className="size-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 font-head text-3xl font-bold tracking-tight text-navy tabular-nums">
                {formatIdInt(data.kpis.mau)}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
                <span className="rounded-md bg-cloud/60 px-2 py-0.5 text-navy">
                  WAU {formatIdInt(data.kpis.wau)}
                </span>
                <span className="rounded-md bg-cloud/60 px-2 py-0.5 text-navy">
                  DAU {formatIdInt(data.kpis.dau)}
                </span>
              </div>
            </article>

            {/* Cell 3: Onboarding Activation */}
            <article className="flex flex-col justify-between bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-body text-xs font-semibold text-ink-muted">
                  Aktivasi profil kelayakan
                </p>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ok-bg text-ok">
                  <UserCheck className="size-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 font-head text-3xl font-bold tracking-tight text-navy tabular-nums">
                {formatIdPercent(data.kpis.onboarding_rate_pct)}
              </p>
              <div className="mt-2.5 space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-pill bg-cloud">
                  <div
                    className="h-full rounded-pill bg-ok"
                    style={{
                      width: `${Math.min(100, Math.max(0, data.kpis.onboarding_rate_pct))}%`,
                    }}
                  />
                </div>
                <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {formatIdInt(data.kpis.onboarding_completed)} dari{" "}
                  {formatIdInt(data.kpis.total_users)} mahasiswa lengkap
                </p>
              </div>
            </article>

            {/* Cell 4: Returning Users */}
            <article className="flex flex-col justify-between bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-body text-xs font-semibold text-ink-muted">
                  Pengguna kembali (30 hari)
                </p>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-cloud text-navy">
                  <Repeat className="size-4" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <p className="font-head text-3xl font-bold tracking-tight text-navy tabular-nums">
                  {formatIdInt(data.kpis.returning_users_30d)}
                </p>
                {data.kpis.mau > 0 ? (
                  <span className="font-mono text-xs font-semibold text-ok tabular-nums">
                    {returningRatePct}% dari MAU
                  </span>
                ) : null}
              </div>
              <p className="mt-3 font-body text-xs text-ink-muted">
                Aktif pada minimal 2 hari berbeda
              </p>
            </article>
          </section>

          {/* Row 3: Interactive Monthly Growth SVG Chart */}
          <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-navy text-sky">
                  <TrendingUp className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Grafik Progres Bulanan ({data.months} Bulan WIB)
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Arahkan kursor atau fokus pada batang bulan untuk melihat rincian & perbandingan bulan lalu
                  </p>
                </div>
              </div>

              <div
                role="group"
                aria-label="Pilih metrik grafik bulanan"
                className="flex flex-wrap gap-1.5"
              >
                {METRIC_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMetric(tab.id)}
                    aria-pressed={metric === tab.id}
                    className={cn(
                      "min-h-11 rounded-xl border px-3 font-body text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                      metric === tab.id
                        ? "border-navy bg-navy text-white"
                        : "border-line bg-cloud/35 text-navy hover:border-line-strong hover:bg-cloud/70",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <MonthlyGrowthSvgChart data={data.monthly_series} metric={metric} />
          </section>

          {/* Row 4: Application Pipeline + Supply vs Demand Gap */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cloud text-action">
                    <Layers className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-head text-base font-bold text-navy">
                      Tahap Papan Lamaran
                    </h2>
                    <p className="font-body text-xs text-ink-muted">
                      Distribusi nyata seluruh lamaran mahasiswa
                    </p>
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-pill bg-cloud px-2.5 py-0.5 font-mono text-xs font-semibold text-navy tabular-nums">
                  {formatIdInt(data.application_pipeline.total)} total
                </span>
              </div>

              <HorizontalBarList
                items={[
                  {
                    id: "saved",
                    label: "Persiapan (Disimpan)",
                    value: data.application_pipeline.saved,
                    tone: "navy",
                  },
                  {
                    id: "preparing",
                    label: "Sedang Disiapkan",
                    value: data.application_pipeline.preparing,
                    tone: "action",
                  },
                  {
                    id: "ready",
                    label: "Siap Kirim",
                    value: data.application_pipeline.ready,
                    tone: "action",
                  },
                  {
                    id: "applied",
                    label: "Sudah Dilamar",
                    value: data.application_pipeline.applied,
                    tone: "ok",
                  },
                  {
                    id: "interview",
                    label: "Tahap Wawancara",
                    value: data.application_pipeline.interview,
                    tone: "ok",
                  },
                  {
                    id: "result",
                    label: "Selesai / Hasil",
                    value: data.application_pipeline.result,
                    tone: "ok",
                  },
                  {
                    id: "withdrawn",
                    label: "Ditarik",
                    value: data.application_pipeline.withdrawn,
                    tone: "warn",
                  },
                ]}
                emptyLabel="Belum ada lamaran tercatat di Papan Lamaran."
              />
            </section>

            <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1 lg:col-span-7">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-navy text-sky">
                    <BriefcaseBusiness className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-head text-base font-bold text-navy">
                      Minat Mahasiswa vs Stok Lowongan Aktif
                    </h2>
                    <p className="font-body text-xs text-ink-muted">
                      Panduan prioritas kurasi bidang yang paling dibutuhkan mahasiswa
                    </p>
                  </div>
                </div>
                <Link
                  href="/admin/lowongan"
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-line-strong bg-white px-3 font-body text-xs font-semibold text-navy transition-colors hover:border-action hover:text-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  Kurasi lowongan
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>

              {data.supply_demand_gap.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line bg-cloud/35 px-4 py-6 text-center font-body text-sm text-ink-muted">
                  Belum ada data minat maupun lowongan aktif untuk dibandingkan.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[460px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-line font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                        <th className="py-2.5 pr-3">Bidang</th>
                        <th className="px-3 py-2.5 text-right">Peminat</th>
                        <th className="px-3 py-2.5 text-right">Lowongan Aktif</th>
                        <th className="py-2.5 pl-3 text-right">Status Stok</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line font-body text-xs">
                      {data.supply_demand_gap.map((row) => (
                        <tr key={row.domain} className="hover:bg-cloud/30">
                          <td className="py-2.5 pr-3 font-semibold text-navy">
                            {DOMAIN_LABELS[row.domain] ?? row.domain}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-navy tabular-nums">
                            {formatIdInt(row.student_demand)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-action tabular-nums">
                            {formatIdInt(row.active_opportunities)}
                          </td>
                          <td className="py-2.5 pl-3 text-right">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap",
                                row.status === "kurang_lowongan"
                                  ? "border border-warn/30 bg-warn-bg text-warn"
                                  : row.status === "seimbang"
                                    ? "border border-ok/30 bg-ok-bg text-ok"
                                    : "border border-line bg-cloud/60 text-ink-muted",
                              )}
                            >
                              {row.status === "kurang_lowongan" ? (
                                <AlertTriangle className="size-3" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 className="size-3" aria-hidden="true" />
                              )}
                              {row.status === "kurang_lowongan"
                                ? "Perlu ditambah"
                                : row.status === "seimbang"
                                  ? "Seimbang"
                                  : "Stok tersedia"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Row 5: Anonymous Student Demographics (3 Cards, 0 PII) */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cloud text-action">
                  <GraduationCap className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-head text-sm font-bold text-navy">
                    Top Program Studi
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Agregat dari {formatIdInt(data.demographics.profiles_with_program)}{" "}
                    profil terisi
                  </p>
                </div>
              </div>
              <HorizontalBarList
                items={data.demographics.top_programs.map((p) => ({
                  id: p.program,
                  label: p.program,
                  value: p.count,
                  sublabel: formatIdPercent(p.pct),
                  tone: "navy",
                }))}
                emptyLabel="Belum ada data program studi yang tercatat."
              />
            </section>

            <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cloud text-navy">
                  <CalendarRange className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-head text-sm font-bold text-navy">
                    Distribusi Semester
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Sebaran jenjang semester akun mahasiswa
                  </p>
                </div>
              </div>
              <HorizontalBarList
                items={data.demographics.semester_buckets.map((s) => ({
                  id: s.bucket,
                  label: s.bucket,
                  value: s.count,
                  tone: s.bucket === "Belum diisi" ? "warn" : "action",
                }))}
                emptyLabel="Belum ada data semester."
              />
            </section>

            <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-ok-bg text-ok">
                  <Sparkles className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-head text-sm font-bold text-navy">
                    Top Keterampilan Mahasiswa
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Keterampilan terbanyak tercatat di profil (0 PII)
                  </p>
                </div>
              </div>
              {data.demographics.top_skills.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line bg-cloud/35 px-4 py-6 text-center font-body text-xs text-ink-muted">
                  Belum ada keterampilan tercatat.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {data.demographics.top_skills.map((item) => (
                    <span
                      key={item.skill}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-cloud/40 px-3 py-1.5 font-body text-xs font-medium text-navy"
                    >
                      <span>{item.skill}</span>
                      <span className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[11px] font-bold text-action tabular-nums ring-1 ring-line">
                        {formatIdInt(item.count)}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Row 6: Full Monthly Report Table */}
          <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-navy text-sky">
                  <Award className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Tabel Rapor Bulanan Lengkap
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Diperbarui {formatIdDateTime(data.generated_at)} · Zona waktu WIB
                  </p>
                </div>
              </div>
              <span className="rounded-pill bg-cloud px-2.5 py-1 font-mono text-[11px] font-semibold text-navy">
                100% data riil · 0 PII
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line-strong bg-cloud/35 font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                    <th className="rounded-l-lg px-3 py-2.5">Bulan</th>
                    <th className="px-3 py-2.5 text-right">Baru</th>
                    <th className="px-3 py-2.5 text-right">Total Akun</th>
                    <th className="px-3 py-2.5 text-right">Aktif (MAU)</th>
                    <th className="px-3 py-2.5 text-right">Bedah</th>
                    <th className="px-3 py-2.5 text-right">Kelayakan</th>
                    <th className="px-3 py-2.5 text-right">Dilamar</th>
                    <th className="px-3 py-2.5 text-right">Latihan</th>
                    <th className="px-3 py-2.5 text-right">Portofolio</th>
                    <th className="rounded-r-lg px-3 py-2.5 text-right">Biaya AI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono text-xs tabular-nums">
                  {data.monthly_series.map((row) => (
                    <tr key={row.month} className="hover:bg-cloud/25">
                      <td className="px-3 py-2.5 font-body font-semibold text-navy">
                        {formatIdMonth(row.month)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-action">
                        {row.new_users > 0 ? `+${formatIdInt(row.new_users)}` : "0"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-navy">
                        {formatIdInt(row.cumulative_users)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-navy">
                        {formatIdInt(row.active_users)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-navy">
                        {formatIdInt(row.extractions)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-navy">
                        {formatIdInt(row.eligibility_runs)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-ok font-semibold">
                        {formatIdInt(row.applications_applied)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-navy">
                        {formatIdInt(row.practice_sessions)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-navy">
                        {formatIdInt(row.portfolios_published)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-ink-muted">
                        {formatUsd(row.llm_cost_usd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                {totals ? (
                  <tfoot>
                    <tr className="border-t-2 border-line-strong bg-cloud/45 font-mono text-xs font-bold text-navy tabular-nums">
                      <td className="rounded-bl-lg px-3 py-3 font-body">
                        Total Periode ({data.months} bln)
                      </td>
                      <td className="px-3 py-3 text-right text-action">
                        +{formatIdInt(totals.new_users)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {formatIdInt(data.kpis.total_users)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {formatIdInt(data.kpis.mau)} (30h)
                      </td>
                      <td className="px-3 py-3 text-right">
                        {formatIdInt(totals.extractions)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {formatIdInt(totals.eligibility_runs)}
                      </td>
                      <td className="px-3 py-3 text-right text-ok">
                        {formatIdInt(totals.applications_applied)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {formatIdInt(totals.practice_sessions)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {formatIdInt(totals.portfolios_published)}
                      </td>
                      <td className="rounded-br-lg px-3 py-3 text-right">
                        {formatUsd(totals.llm_cost_usd)}
                      </td>
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

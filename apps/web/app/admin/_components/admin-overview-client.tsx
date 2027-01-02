"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bot,
  BriefcaseBusiness,
  CheckCircle2,
  ClipboardList,
  Cpu,
  Database,
  DollarSign,
  Download,
  FileSearch,
  KeyRound,
  MailCheck,
  MessageSquareHeart,
  RefreshCw,
  ScanText,
  TrendingUp,
  Users,
  XCircle,
} from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import {
  buildExecutiveWeeklyReportMd,
  fetchAdminOverview,
  fetchAdminPresence,
  formatIdDateTime,
  formatIdInt,
  formatIdPercent,
  formatUsd,
} from "@/lib/api/admin";
import { problemMessage } from "@/lib/api/problem";
import { cn } from "@/lib/utils";

import {
  BudgetBurnBar,
  EligibilityDonutChart,
  InteractiveFunnelChart,
  LivePresenceStrip,
} from "./admin-charts";
import { AdminPageHeader } from "./admin-shell";
import { useAdminToken } from "./use-admin-token";

const TEMPLATE_META: Record<
  string,
  { label: string; swatchBg: string; swatchAccent: string }
> = {
  "editorial-atelier": {
    label: "Editorial Atelier",
    swatchBg: "bg-cloud",
    swatchAccent: "bg-navy",
  },
  "studio-grid": {
    label: "Studio Grid",
    swatchBg: "bg-white",
    swatchAccent: "bg-action",
  },
  "midnight-craft": {
    label: "Midnight Craft",
    swatchBg: "bg-navy",
    swatchAccent: "bg-sky",
  },
};

const QUICK_COMMANDS = [
  {
    href: "/admin/pertumbuhan",
    title: "Pertumbuhan & Rapor Bulanan",
    desc: "Pantau pendaftar bulanan, MAU/WAU, demografi, & ekspor CSV/MD.",
    Icon: TrendingUp,
  },
  {
    href: "/admin/lowongan",
    title: "Kurasi & Impor Lowongan",
    desc: "Tambah manual, auto-draft Engine, impor CSV, atau cek tautan mati.",
    Icon: BriefcaseBusiness,
  },
  {
    href: "/admin/ai",
    title: "Telemetri & Kuota AI",
    desc: "Pantau biaya harian LLM, latensi ekstraksi, dan cakupan KB Asisten.",
    Icon: Cpu,
  },
  {
    href: "/admin/umpan-balik",
    title: "Tinjau Suara Mahasiswa",
    desc: "Filter masukan perlu tindak lanjut dan ekspor CSV anonim.",
    Icon: MessageSquareHeart,
  },
  {
    href: "/admin/operasi",
    title: "Pengumuman & Operasi",
    desc: "Pasang banner /beranda, reset pengingat gagal, & cek jejak audit.",
    Icon: ClipboardList,
  },
] as const;

function EngineHeartbeatCell({
  label,
  detail,
  ok,
  Icon,
}: {
  label: string;
  detail: string;
  ok: boolean;
  Icon: typeof Database;
}) {
  return (
    <div className="flex items-start gap-3 bg-white p-4 transition-colors hover:bg-cloud/35">
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-xl",
          ok ? "bg-ok-bg text-ok" : "bg-warn-bg text-warn",
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate font-body text-xs font-bold text-navy">
            {label}
          </span>
          {ok ? (
            <CheckCircle2 className="size-3.5 shrink-0 text-ok" aria-hidden="true" />
          ) : (
            <XCircle className="size-3.5 shrink-0 text-warn" aria-hidden="true" />
          )}
        </div>
        <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted">
          {detail}
        </p>
      </div>
    </div>
  );
}

export function AdminOverviewClient() {
  const { token, ready } = useAdminToken();
  const { show } = useToast();

  const query = useQuery({
    queryKey: ["admin", "overview"],
    enabled: ready && Boolean(token),
    queryFn: ({ signal }) => fetchAdminOverview(token as string, signal),
  });

  const presenceQuery = useQuery({
    queryKey: ["admin", "presence"],
    enabled: ready && Boolean(token),
    queryFn: ({ signal }) => fetchAdminPresence(token as string, signal),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  const data = query.data;
  const livePresence = presenceQuery.data ?? data?.live_presence;

  function handleExportWeeklyMd() {
    if (!data) return;
    const md = buildExecutiveWeeklyReportMd(data);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `internsync-laporan-mingguan-${stamp}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    show("Laporan mingguan eksekutif (Markdown) berhasil diunduh.");
  }

  const totalCatalog = data
    ? data.kpis.opportunities_active +
      data.kpis.opportunities_expired +
      data.kpis.opportunities_archived
    : 0;
  const activeCatalogPct =
    data && totalCatalog > 0
      ? Math.round((data.kpis.opportunities_active / totalCatalog) * 100)
      : 0;
  const portfolioPublishedPct =
    data && data.portfolio_adoption.total > 0
      ? Math.round(
          (data.portfolio_adoption.published / data.portfolio_adoption.total) *
            100,
        )
      : 0;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Ikhtisar Operasional"
        description="Ringkasan agregat kesehatan engine, katalog Eksplor Magang, biaya AI, dan adopsi fitur tanpa menyentuh data pribadi mahasiswa."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void query.refetch();
                void presenceQuery.refetch();
              }}
              disabled={query.isFetching}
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
            <Button
              type="button"
              disabled={!data}
              onClick={handleExportWeeklyMd}
            >
              <Download className="size-4" aria-hidden="true" />
              Unduh Laporan (MD)
            </Button>
          </>
        }
      />

      {!ready || query.isLoading ? (
        <div className="space-y-5" aria-busy="true" aria-label="Memuat ikhtisar operasional">
          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="h-36 bg-white p-5">
                <div className="h-4 w-28 animate-pulse rounded bg-cloud/80 motion-reduce:animate-none" />
                <div className="mt-4 h-9 w-24 animate-pulse rounded bg-cloud/80 motion-reduce:animate-none" />
                <div className="mt-4 h-3 w-36 animate-pulse rounded bg-cloud/80 motion-reduce:animate-none" />
              </div>
            ))}
          </div>
          <div className="h-24 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none" />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="h-80 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none lg:col-span-7" />
            <div className="h-80 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none lg:col-span-5" />
          </div>
        </div>
      ) : query.isError ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-danger/30 bg-danger-bg p-5 text-danger sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-head text-sm font-semibold">
                Gagal memuat ikhtisar operasional
              </p>
              <p className="font-body text-sm">{problemMessage(query.error)}</p>
            </div>
          </div>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : data ? (
        <>
          {/* Live Online Presence + Registered Students Spotlight Row */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <article className="flex flex-col justify-between rounded-2xl border border-navy bg-navy p-5 text-white shadow-1 lg:col-span-4">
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
                  {formatIdInt(data.kpis.total_users ?? 0)}
                </p>
                <span className="rounded-pill bg-sky/20 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-sky tabular-nums">
                  +{formatIdInt(data.kpis.new_users_this_month ?? 0)} bln ini
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                <span className="font-mono text-[11px] text-cloud/80 tabular-nums">
                  MAU {formatIdInt(data.kpis.mau_30d ?? 0)} · Aktivasi{" "}
                  {formatIdPercent(data.kpis.onboarding_rate_pct ?? 0)}
                </span>
                <Link
                  href="/admin/pertumbuhan"
                  className="inline-flex items-center gap-1 font-body text-xs font-semibold text-sky hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  Rapor
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>

            <div className="flex flex-col lg:col-span-8 [&>section]:flex-1">
              <LivePresenceStrip
                presence={livePresence}
                isRefreshing={presenceQuery.isFetching}
                detailHref="/admin/pertumbuhan"
              />
            </div>
          </div>

          {/* Architectural Hairline KPI Strip (1 Deep Navy Spotlight + 3 Crisp White Cells) */}
          <section
            aria-label="Indikator kinerja utama"
            className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-line-strong/80 bg-line shadow-1 sm:grid-cols-2 xl:grid-cols-4"
          >
            {/* Cell 1: Deep Navy Spotlight */}
            <article className="flex flex-col justify-between bg-navy p-5 text-white">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[11px] font-medium tracking-wider text-sky uppercase">
                  Bedah lowongan · 7 hari
                </p>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-navy-2 text-sky ring-1 ring-white/10">
                  <FileSearch className="size-4" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2.5">
                <p className="font-head text-4xl font-bold tracking-tight text-white tabular-nums">
                  {formatIdInt(data.kpis.extractions_7d)}
                </p>
                <span className="rounded-pill bg-sky/20 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-sky tabular-nums">
                  {formatIdPercent(data.kpis.confirm_rate_pct)} konfirmasi
                </span>
              </div>
              <p className="mt-3 font-mono text-xs text-cloud/75 tabular-nums">
                Total kumulatif {formatIdInt(data.kpis.extractions_total)} ·{" "}
                {formatIdInt(data.kpis.postings_total)} disimpan
              </p>
            </article>

            {/* Cell 2: Active Catalog */}
            <article className="flex flex-col justify-between bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-body text-xs font-semibold text-ink-muted">
                  Lowongan aktif
                </p>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-cloud text-action">
                  <BriefcaseBusiness className="size-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 font-head text-3xl font-bold tracking-tight text-navy tabular-nums">
                {formatIdInt(data.kpis.opportunities_active)}
              </p>
              <div className="mt-2.5 space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-pill bg-cloud">
                  <div
                    className="h-full rounded-pill bg-action"
                    style={{ width: `${activeCatalogPct}%` }}
                  />
                </div>
                <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                  Lewat tenggat{" "}
                  <strong className="font-semibold text-navy">
                    {formatIdInt(data.kpis.opportunities_expired)}
                  </strong>{" "}
                  · Arsip {formatIdInt(data.kpis.opportunities_archived)}
                </p>
              </div>
            </article>

            {/* Cell 3: Daily AI Budget Burn */}
            <article className="flex flex-col justify-between bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-body text-xs font-semibold text-ink-muted">
                  Biaya AI hari ini
                </p>
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-xl",
                    data.kpis.llm_budget_pct >= 90
                      ? "bg-danger-bg text-danger"
                      : data.kpis.llm_budget_pct >= 75
                        ? "bg-warn-bg text-warn"
                        : "bg-cloud text-action",
                  )}
                >
                  <DollarSign className="size-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 font-head text-2xl font-bold tracking-tight text-navy tabular-nums">
                {formatUsd(data.kpis.llm_spent_today_usd)}
              </p>
              <BudgetBurnBar
                spentUsd={data.kpis.llm_spent_today_usd}
                budgetUsd={data.kpis.llm_budget_daily_usd}
                compact
              />
            </article>

            {/* Cell 4: Anonymized Feedback Satisfaction */}
            <article className="flex flex-col justify-between bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-body text-xs font-semibold text-ink-muted">
                  Umpan balik membantu
                </p>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ok-bg text-ok">
                  <MessageSquareHeart className="size-4" aria-hidden="true" />
                </span>
              </div>
              <p
                className={cn(
                  "mt-3 font-head font-bold tracking-tight tabular-nums",
                  data.kpis.feedback_total > 0
                    ? "text-3xl text-navy"
                    : "text-xl text-ink-muted",
                )}
              >
                {data.kpis.feedback_total > 0
                  ? formatIdPercent(data.kpis.feedback_helpful_pct)
                  : "Belum ada"}
              </p>
              <div className="mt-2.5 space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-pill bg-cloud">
                  <div
                    className="h-full rounded-pill bg-ok"
                    style={{
                      width: `${data.kpis.feedback_total > 0 ? data.kpis.feedback_helpful_pct : 0}%`,
                    }}
                  />
                </div>
                <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                  Dari {formatIdInt(data.kpis.feedback_total)} masukan anonim
                </p>
              </div>
            </article>
          </section>

          {/* System Heartbeat Matrix (1px Hairline Connected Cells) */}
          <section
            aria-label="Status engine live"
            className="overflow-hidden rounded-2xl border border-line-strong/80 bg-white shadow-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="size-2.5 rounded-pill bg-ok" aria-hidden="true" />
                <h2 className="font-head text-sm font-bold text-navy">
                  Status Engine Live
                </h2>
                <span className="hidden font-mono text-xs text-ink-muted sm:inline">
                  · Diperbarui {formatIdDateTime(data.generated_at)}
                </span>
              </div>
              <Link
                href="/admin/ai"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-body text-xs font-semibold text-action transition-colors hover:bg-cloud"
              >
                Lihat telemetri AI
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 xl:grid-cols-5">
              <EngineHeartbeatCell
                label="Basis data"
                detail={
                  data.runtime_health.supabase_ok
                    ? `Aktif (${formatIdInt(data.runtime_health.supabase_latency_ms)} ms)`
                    : "Terputus"
                }
                ok={data.runtime_health.supabase_ok}
                Icon={Database}
              />
              <EngineHeartbeatCell
                label="NER IndoBERT"
                detail={
                  data.runtime_health.ner_onnx_active
                    ? data.runtime_health.ner_model_name || "ONNX aktif"
                    : "Aturan lokal saja"
                }
                ok={data.runtime_health.ner_onnx_active}
                Icon={ScanText}
              />
              <EngineHeartbeatCell
                label="Router Asisten"
                detail={
                  data.runtime_health.assistant_onnx_active
                    ? data.runtime_health.assistant_model_name || "ONNX aktif"
                    : "Fallback aturan"
                }
                ok={data.runtime_health.assistant_onnx_active}
                Icon={Bot}
              />
              <EngineHeartbeatCell
                label="Penyedia LLM"
                detail={
                  data.runtime_health.llm_configured
                    ? `${data.runtime_health.llm_provider || "aktif"} (${formatIdInt(data.runtime_health.llm_key_count)} kunci)`
                    : "Belum dikonfigurasi"
                }
                ok={data.runtime_health.llm_configured}
                Icon={KeyRound}
              />
              <EngineHeartbeatCell
                label="Pengingat Email"
                detail={data.runtime_health.email_provider}
                ok={Boolean(data.runtime_health.email_provider)}
                Icon={MailCheck}
              />
            </div>
          </section>

          {/* Main 12-Col Analytics Split */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            {/* 7 Cols: Interactive Conversion Funnel */}
            <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1 lg:col-span-7">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Corong Aktivitas Mahasiswa
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Arahkan kursor ke tiap tahap untuk melihat rasio konversi antar-langkah
                  </p>
                </div>
                <Link
                  href="/admin/lowongan"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-body text-xs font-semibold text-action transition-colors hover:bg-cloud"
                >
                  Kelola katalog
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>

              <InteractiveFunnelChart steps={data.funnel} />
            </section>

            {/* 5 Cols: Interactive Eligibility Donut + Portfolio Visual Swatches */}
            <div className="flex flex-col gap-5 lg:col-span-5">
              <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
                <div className="mb-4">
                  <h2 className="font-head text-base font-bold text-navy">
                    Distribusi Cek Kelayakan
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Arahkan kursor ke cincin atau status untuk melihat detail persen
                  </p>
                </div>

                <EligibilityDonutChart
                  total={data.eligibility_distribution.total}
                  slices={[
                    {
                      id: "memenuhi",
                      label: "Memenuhi",
                      value: data.eligibility_distribution.memenuhi,
                      strokeVar: "var(--ok)",
                      dotClass: "bg-ok",
                      badgeClass: "bg-ok-bg text-ok",
                    },
                    {
                      id: "perlu_dicek",
                      label: "Perlu dicek",
                      value: data.eligibility_distribution.perlu_dicek,
                      strokeVar: "var(--warn)",
                      dotClass: "bg-warn",
                      badgeClass: "bg-warn-bg text-warn",
                    },
                    {
                      id: "belum_memenuhi",
                      label: "Belum memenuhi",
                      value: data.eligibility_distribution.belum_memenuhi,
                      strokeVar: "var(--danger)",
                      dotClass: "bg-danger",
                      badgeClass: "bg-danger-bg text-danger",
                    },
                  ]}
                />
              </section>

              <section className="rounded-2xl border border-line-strong/80 bg-white p-5 shadow-1">
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-head text-base font-bold text-navy">
                      Adopsi Auto-Portofolio
                    </h2>
                    <p className="font-body text-xs text-ink-muted">
                      {formatIdInt(data.portfolio_adoption.published)} terbit ·{" "}
                      {formatIdInt(data.portfolio_adoption.draft)} draf ({portfolioPublishedPct}% terbit)
                    </p>
                  </div>
                  <span className="rounded-pill bg-cloud px-2.5 py-0.5 font-mono text-xs font-bold text-navy tabular-nums">
                    {formatIdInt(data.portfolio_adoption.total)} situs
                  </span>
                </div>

                {/* Published vs Draft ratio strip */}
                <div className="mb-4 h-2 w-full overflow-hidden rounded-pill bg-cloud">
                  <div
                    className="h-full rounded-pill bg-ok"
                    style={{ width: `${portfolioPublishedPct}%` }}
                  />
                </div>

                <ul className="space-y-2" role="list">
                  {Object.entries(data.portfolio_adoption.by_template).map(
                    ([slug, count]) => {
                      const meta = TEMPLATE_META[slug] ?? {
                        label: slug,
                        swatchBg: "bg-cloud",
                        swatchAccent: "bg-action",
                      };
                      const sharePct =
                        data.portfolio_adoption.total > 0
                          ? Math.round(
                              (count / data.portfolio_adoption.total) * 100,
                            )
                          : 0;
                      return (
                        <li
                          key={slug}
                          className="flex items-center justify-between gap-3 rounded-xl border border-line bg-cloud/20 px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={cn(
                                "flex size-7 shrink-0 items-center justify-center rounded-lg border border-line-strong",
                                meta.swatchBg,
                              )}
                            >
                              <span
                                className={cn("size-2.5 rounded-sm", meta.swatchAccent)}
                              />
                            </span>
                            <span className="truncate font-body text-xs font-semibold text-navy">
                              {meta.label}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-xs font-bold text-navy tabular-nums">
                            {formatIdInt(count)}{" "}
                            <span className="font-normal text-ink-muted">
                              ({sharePct}%)
                            </span>
                          </span>
                        </li>
                      );
                    },
                  )}
                </ul>
              </section>
            </div>
          </div>

          {/* Quick Command Dock */}
          <section aria-label="Aksi cepat operasional" className="space-y-3">
            <h2 className="font-mono text-xs font-semibold tracking-wider text-ink-muted uppercase">
              Akses Cepat Tim
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {QUICK_COMMANDS.map((cmd) => {
                const Icon = cmd.Icon;
                return (
                  <Link
                    key={cmd.href}
                    href={cmd.href}
                    className="group flex flex-col justify-between rounded-2xl border border-line-strong/80 bg-white p-4 shadow-1 transition-colors hover:border-action/60 hover:bg-cloud/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex size-9 items-center justify-center rounded-xl bg-cloud text-action transition-colors group-hover:bg-navy group-hover:text-sky">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <ArrowUpRight
                        className="size-4 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-action motion-reduce:transform-none"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="mt-3">
                      <p className="font-head text-sm font-bold text-navy">
                        {cmd.title}
                      </p>
                      <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
                        {cmd.desc}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

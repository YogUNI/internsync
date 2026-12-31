"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  Cpu,
  Database,
  DollarSign,
  Download,
  FileSearch,
  Mail,
  MessageSquareHeart,
  RefreshCw,
  XCircle,
} from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import {
  buildExecutiveWeeklyReportMd,
  fetchAdminOverview,
  formatIdDateTime,
  formatIdInt,
  formatIdPercent,
  formatUsd,
} from "@/lib/api/admin";
import { problemMessage } from "@/lib/api/problem";
import { cn } from "@/lib/utils";

import {
  BudgetBurnBar,
  HorizontalBarList,
  SegmentedBar,
} from "./admin-charts";
import { AdminPageHeader } from "./admin-shell";
import { useAdminToken } from "./use-admin-token";

const TEMPLATE_LABELS: Record<string, string> = {
  "editorial-atelier": "Editorial Atelier",
  "studio-grid": "Studio Grid",
  "midnight-craft": "Midnight Craft",
};

function EngineStatusPill({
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
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5",
        ok
          ? "border-ok/30 bg-ok-bg/60 text-navy"
          : "border-warn/35 bg-warn-bg/75 text-navy",
      )}
    >
      <Icon
        className={cn("size-4 shrink-0", ok ? "text-ok" : "text-warn")}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate font-body text-xs font-semibold text-navy">
            {label}
          </span>
          {ok ? (
            <CheckCircle2 className="size-3.5 shrink-0 text-ok" aria-hidden="true" />
          ) : (
            <XCircle className="size-3.5 shrink-0 text-warn" aria-hidden="true" />
          )}
        </div>
        <p className="truncate font-mono text-[11px] text-ink-muted">{detail}</p>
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

  const data = query.data;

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
              onClick={() => void query.refetch()}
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-32 rounded-2xl border border-line bg-white p-5"
              >
                <div className="h-4 w-28 animate-pulse rounded bg-cloud/80 motion-reduce:animate-none" />
                <div className="mt-4 h-8 w-24 animate-pulse rounded bg-cloud/80 motion-reduce:animate-none" />
                <div className="mt-3 h-3 w-36 animate-pulse rounded bg-cloud/80 motion-reduce:animate-none" />
              </div>
            ))}
          </div>
          <div className="h-24 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none" />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="h-72 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none lg:col-span-7" />
            <div className="h-72 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none lg:col-span-5" />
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
          {/* 4 KPI Cards */}
          <section
            aria-label="Indikator kinerja utama"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <article className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-1 transition-colors hover:border-line-strong">
              <div className="flex items-center justify-between gap-2">
                <p className="font-body text-xs font-semibold text-ink-muted">
                  Bedah lowongan (7 hari)
                </p>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-cloud text-action">
                  <FileSearch className="size-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 font-head text-3xl font-bold tracking-tight text-navy tabular-nums">
                {formatIdInt(data.kpis.extractions_7d)}
              </p>
              <p className="mt-2 font-mono text-xs text-ink-muted tabular-nums">
                Total {formatIdInt(data.kpis.extractions_total)} · Konfirmasi{" "}
                <strong className="font-semibold text-navy">
                  {formatIdPercent(data.kpis.confirm_rate_pct)}
                </strong>
              </p>
            </article>

            <article className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-1 transition-colors hover:border-line-strong">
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
              <p className="mt-2 font-mono text-xs text-ink-muted tabular-nums">
                Lewat tenggat{" "}
                <strong className="font-semibold text-navy">
                  {formatIdInt(data.kpis.opportunities_expired)}
                </strong>{" "}
                · Arsip {formatIdInt(data.kpis.opportunities_archived)}
              </p>
            </article>

            <article className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-1 transition-colors hover:border-line-strong">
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

            <article className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-1 transition-colors hover:border-line-strong">
              <div className="flex items-center justify-between gap-2">
                <p className="font-body text-xs font-semibold text-ink-muted">
                  Umpan balik membantu
                </p>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ok-bg text-ok">
                  <MessageSquareHeart className="size-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 font-head text-3xl font-bold tracking-tight text-navy tabular-nums">
                {data.kpis.feedback_total > 0
                  ? formatIdPercent(data.kpis.feedback_helpful_pct)
                  : "Belum ada"}
              </p>
              <p className="mt-2 font-mono text-xs text-ink-muted tabular-nums">
                Dari {formatIdInt(data.kpis.feedback_total)} masukan anonim
              </p>
            </article>
          </section>

          {/* Runtime Engine Health Strip */}
          <section
            aria-label="Status engine live"
            className="rounded-2xl border border-line bg-white p-5 shadow-1"
          >
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-head text-base font-bold text-navy">
                  Status Engine Live
                </h2>
                <p className="font-body text-xs text-ink-muted">
                  Diperbarui {formatIdDateTime(data.generated_at)}
                </p>
              </div>
              <Link
                href="/admin/ai"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-body text-xs font-semibold text-action transition-colors hover:bg-cloud"
              >
                Lihat telemetri AI
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
              <EngineStatusPill
                label="Basis data"
                detail={
                  data.runtime_health.supabase_ok
                    ? `Aktif (${formatIdInt(data.runtime_health.supabase_latency_ms)} ms)`
                    : "Terputus"
                }
                ok={data.runtime_health.supabase_ok}
                Icon={Database}
              />
              <EngineStatusPill
                label="NER IndoBERT"
                detail={
                  data.runtime_health.ner_onnx_active
                    ? data.runtime_health.ner_model_name || "ONNX aktif"
                    : "Aturan lokal saja"
                }
                ok={data.runtime_health.ner_onnx_active}
                Icon={Cpu}
              />
              <EngineStatusPill
                label="Router Asisten"
                detail={
                  data.runtime_health.assistant_onnx_active
                    ? data.runtime_health.assistant_model_name || "ONNX aktif"
                    : "Fallback aturan"
                }
                ok={data.runtime_health.assistant_onnx_active}
                Icon={Cpu}
              />
              <EngineStatusPill
                label="Penyedia LLM"
                detail={
                  data.runtime_health.llm_configured
                    ? `${data.runtime_health.llm_provider || "aktif"} (${formatIdInt(data.runtime_health.llm_key_count)} kunci)`
                    : "Belum dikonfigurasi"
                }
                ok={data.runtime_health.llm_configured}
                Icon={Cpu}
              />
              <EngineStatusPill
                label="Pengingat Email"
                detail={data.runtime_health.email_provider}
                ok={Boolean(data.runtime_health.email_provider)}
                Icon={Mail}
              />
            </div>
          </section>

          {/* Main 12-Col Analytics Split */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* 7 Cols: Student Activity Funnel */}
            <section className="rounded-2xl border border-line bg-white p-5 shadow-1 lg:col-span-7">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Corong Aktivitas Mahasiswa
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Volume agregat antar tahap alur persiapan magang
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

              <HorizontalBarList
                items={data.funnel.map((step, index) => ({
                  id: step.stage,
                  label: `${index + 1}. ${step.label}`,
                  value: step.count,
                  tone: index === 0 ? "navy" : "action",
                }))}
              />
            </section>

            {/* 5 Cols: Eligibility Distribution + Portfolio Adoption */}
            <div className="flex flex-col gap-5 lg:col-span-5">
              <section className="rounded-2xl border border-line bg-white p-5 shadow-1">
                <div className="mb-4">
                  <h2 className="font-head text-base font-bold text-navy">
                    Distribusi Cek Kelayakan
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Hasil mesin kelayakan deterministik ({formatIdInt(data.eligibility_distribution.total)} cek)
                  </p>
                </div>

                <SegmentedBar
                  total={data.eligibility_distribution.total}
                  items={[
                    {
                      id: "memenuhi",
                      label: "Memenuhi",
                      value: data.eligibility_distribution.memenuhi,
                      barClass: "bg-ok",
                      dotClass: "bg-ok",
                    },
                    {
                      id: "perlu_dicek",
                      label: "Perlu dicek",
                      value: data.eligibility_distribution.perlu_dicek,
                      barClass: "bg-warn",
                      dotClass: "bg-warn",
                    },
                    {
                      id: "belum_memenuhi",
                      label: "Belum memenuhi",
                      value: data.eligibility_distribution.belum_memenuhi,
                      barClass: "bg-danger",
                      dotClass: "bg-danger",
                    },
                  ]}
                />
              </section>

              <section className="rounded-2xl border border-line bg-white p-5 shadow-1">
                <div className="mb-4 flex items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-head text-base font-bold text-navy">
                      Adopsi Auto-Portofolio
                    </h2>
                    <p className="font-body text-xs text-ink-muted">
                      {formatIdInt(data.portfolio_adoption.published)} terbit ·{" "}
                      {formatIdInt(data.portfolio_adoption.draft)} draf
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-navy tabular-nums">
                    {formatIdInt(data.portfolio_adoption.total)} situs
                  </span>
                </div>

                <HorizontalBarList
                  items={Object.entries(data.portfolio_adoption.by_template).map(
                    ([slug, count]) => ({
                      id: slug,
                      label: TEMPLATE_LABELS[slug] ?? slug,
                      value: count,
                      tone: "navy",
                    }),
                  )}
                  emptyLabel="Belum ada portofolio dibuat."
                />
              </section>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

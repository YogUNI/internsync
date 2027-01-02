"use client";

import {
  AlertTriangle,
  ArrowUpRight,
  BookmarkCheck,
  CheckCircle2,
  FileSearch,
  Globe,
  Mic,
  Radio,
  Send,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  type AdminLivePresence,
  type AdminMonthlyPoint,
  formatIdDate,
  formatIdInt,
  formatIdMonth,
  formatIdPercent,
  formatUsd,
} from "@/lib/api/admin";
import { cn } from "@/lib/utils";

export type HorizontalBarItem = {
  id: string;
  label: string;
  value: number;
  sublabel?: string;
  tone?: "action" | "navy" | "ok" | "warn" | "danger";
};

const TONE_BAR_CLASS: Record<NonNullable<HorizontalBarItem["tone"]>, string> = {
  action: "bg-action",
  navy: "bg-navy",
  ok: "bg-ok",
  warn: "bg-warn",
  danger: "bg-danger",
};

export function HorizontalBarList({
  items,
  emptyLabel = "Belum ada data tercatat.",
}: {
  items: HorizontalBarItem[];
  emptyLabel?: string;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-line bg-cloud/35 px-4 py-6 text-center font-body text-sm text-ink-muted">
        {emptyLabel}
      </p>
    );
  }

  const maxVal = Math.max(1, ...items.map((item) => item.value));

  return (
    <ul className="space-y-3" role="list">
      {items.map((item) => {
        const pct =
          item.value > 0 ? Math.max(4, Math.round((item.value / maxVal) * 100)) : 0;
        const barClass = TONE_BAR_CLASS[item.tone ?? "action"];
        const isHot = hoveredId === item.id;
        return (
          <li
            key={item.id}
            onMouseEnter={() => setHoveredId(item.id)}
            onMouseLeave={() => setHoveredId(null)}
            className={cn(
              "space-y-1.5 rounded-xl px-2.5 py-2 transition-colors",
              isHot ? "bg-cloud/60" : "bg-transparent",
            )}
          >
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0 truncate font-body font-medium text-navy">
                {item.label}
              </span>
              <span className="shrink-0 font-mono text-xs font-semibold text-navy tabular-nums">
                {formatIdInt(item.value)}
                {item.sublabel ? (
                  <span className="font-normal text-ink-muted"> ({item.sublabel})</span>
                ) : null}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-pill bg-cloud">
              <div
                className={cn(
                  "h-full rounded-pill transition-all duration-300 motion-reduce:transition-none",
                  isHot ? "bg-navy" : barClass,
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Interactive Conversion Funnel (for /admin) ---------- */

const FUNNEL_STAGE_ICONS: Record<string, typeof FileSearch> = {
  extractions: FileSearch,
  postings: BookmarkCheck,
  applied: Send,
  practice: Mic,
  portfolios: Globe,
};

export type FunnelStepItem = {
  stage: string;
  label: string;
  count: number;
};

export function InteractiveFunnelChart({
  steps,
}: {
  steps: FunnelStepItem[];
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (steps.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-line bg-cloud/35 px-4 py-8 text-center font-body text-sm text-ink-muted">
        Belum ada aktivitas tercatat.
      </p>
    );
  }

  const topCount = Math.max(1, ...steps.map((s) => s.count));
  const firstCount = Math.max(1, steps[0]?.count ?? 1);

  return (
    <ul className="space-y-2.5" role="list">
      {steps.map((step, index) => {
        const Icon = FUNNEL_STAGE_ICONS[step.stage] ?? FileSearch;
        const barPct =
          step.count > 0 ? Math.max(6, Math.round((step.count / topCount) * 100)) : 0;
        const prevCount = index > 0 ? steps[index - 1].count : null;
        const stepRatio =
          prevCount && prevCount > 0 ? (step.count / prevCount) * 100 : null;
        const ofStartPct =
          steps[0].count > 0 ? (step.count / firstCount) * 100 : 0;
        const isActive = hoveredIdx === index;

        return (
          <li
            key={step.stage}
            tabIndex={0}
            onMouseEnter={() => setHoveredIdx(index)}
            onMouseLeave={() => setHoveredIdx(null)}
            onFocus={() => setHoveredIdx(index)}
            onBlur={() => setHoveredIdx(null)}
            className={cn(
              "relative rounded-xl border px-3.5 py-3 transition-colors outline-none",
              isActive
                ? "border-action/50 bg-cloud/55"
                : "border-line bg-cloud/15 hover:border-line-strong",
            )}
          >
            {/* Floating Hover Tooltip Pill */}
            {isActive ? (
              <div
                role="tooltip"
                className="pointer-events-none absolute -top-9 right-3 z-20 hidden items-center gap-2 rounded-lg bg-navy px-3 py-1.5 font-mono text-[11px] text-white shadow-float sm:flex"
              >
                <span className="font-semibold text-sky">
                  {formatIdInt(step.count)} aksi
                </span>
                <span className="text-cloud/60">·</span>
                <span>{formatIdPercent(ofStartPct)} dari tahap awal</span>
                {stepRatio !== null ? (
                  <>
                    <span className="text-cloud/60">·</span>
                    <span>{formatIdPercent(stepRatio)} dari tahap sebelumnya</span>
                  </>
                ) : null}
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                    isActive
                      ? "bg-navy text-sky"
                      : index === 0
                        ? "bg-navy text-white"
                        : "bg-white text-action ring-1 ring-line",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-ink-muted">
                      0{index + 1}
                    </span>
                    <span className="truncate font-body text-sm font-semibold text-navy">
                      {step.label}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                {stepRatio !== null ? (
                  <span className="hidden rounded-md bg-white px-2 py-0.5 text-[11px] text-ink-muted ring-1 ring-line sm:inline-flex">
                    {formatIdPercent(stepRatio)}
                  </span>
                ) : null}
                <span className="text-sm font-bold text-navy">
                  {formatIdInt(step.count)}
                </span>
              </div>
            </div>

            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-pill bg-white ring-1 ring-line/60">
              <div
                className={cn(
                  "h-full rounded-pill transition-all duration-300 motion-reduce:transition-none",
                  isActive
                    ? "bg-navy"
                    : index === 0
                      ? "bg-navy"
                      : index === steps.length - 1
                        ? "bg-ok"
                        : "bg-action",
                )}
                style={{ width: `${barPct}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Interactive SVG Donut Ring Chart (Eligibility Distribution) ---------- */

export type DonutSlice = {
  id: string;
  label: string;
  value: number;
  strokeVar: string;
  dotClass: string;
  badgeClass: string;
};

export function EligibilityDonutChart({
  slices,
  total,
}: {
  slices: DonutSlice[];
  total: number;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const size = 152;
  const center = size / 2;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  const activeSlice = slices.find((s) => s.id === activeId) ?? null;
  const activePct =
    activeSlice && total > 0 ? (activeSlice.value / total) * 100 : null;

  const segments = slices.reduce<
    { slice: DonutSlice; dashLen: number; offset: number }[]
  >((acc, slice) => {
    const prevSum = acc.reduce((sum, item) => sum + item.dashLen, 0);
    const ratio = total > 0 ? slice.value / total : 0;
    const dashLen = ratio * circumference;
    acc.push({ slice, dashLen, offset: prevSum });
    return acc;
  }, []);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative shrink-0">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={`Distribusi cek kelayakan dari ${formatIdInt(total)} pemeriksaan`}
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--cloud)"
            strokeWidth="16"
          />
          {total > 0
            ? segments.map(({ slice, dashLen, offset }) => {
                if (slice.value <= 0) return null;
                const isHot = activeId === slice.id;
                const isDim = activeId !== null && !isHot;
                return (
                  <circle
                    key={slice.id}
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="none"
                    stroke={slice.strokeVar}
                    strokeWidth={isHot ? 20 : 16}
                    strokeDasharray={`${Math.max(2, dashLen - 1.5)} ${circumference}`}
                    strokeDashoffset={-offset}
                    opacity={isDim ? 0.35 : 1}
                    tabIndex={0}
                    role="button"
                    aria-label={`${slice.label}: ${formatIdInt(slice.value)} (${Math.round((slice.value / total) * 100)}%)`}
                    onMouseEnter={() => setActiveId(slice.id)}
                    onMouseLeave={() => setActiveId(null)}
                    onFocus={() => setActiveId(slice.id)}
                    onBlur={() => setActiveId(null)}
                    className="cursor-pointer transition-all duration-200 outline-none motion-reduce:transition-none"
                  />
                );
              })
            : null}
        </svg>

        {/* Dynamic Center Metric Readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {activeSlice && activePct !== null ? (
            <>
              <span className="font-head text-xl font-bold text-navy tabular-nums">
                {Math.round(activePct)}%
              </span>
              <span className="max-w-[84px] truncate font-mono text-[10px] font-medium text-ink-muted">
                {activeSlice.label}
              </span>
              <span className="font-mono text-[10px] text-action tabular-nums">
                {formatIdInt(activeSlice.value)} cek
              </span>
            </>
          ) : (
            <>
              <span className="font-head text-2xl font-bold text-navy tabular-nums">
                {formatIdInt(total)}
              </span>
              <span className="font-mono text-[10px] font-medium tracking-wide text-ink-muted uppercase">
                Total cek
              </span>
            </>
          )}
        </div>
      </div>

      {/* Synchronized Interactive Legend */}
      <ul className="w-full min-w-0 flex-1 space-y-2" role="list">
        {slices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          const isHot = activeId === slice.id;
          return (
            <li
              key={slice.id}
              tabIndex={0}
              onMouseEnter={() => setActiveId(slice.id)}
              onMouseLeave={() => setActiveId(null)}
              onFocus={() => setActiveId(slice.id)}
              onBlur={() => setActiveId(null)}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-3 py-2 transition-colors outline-none",
                isHot
                  ? "border-navy/40 bg-cloud/75"
                  : "border-line bg-cloud/25 hover:border-line-strong",
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={cn("size-2.5 shrink-0 rounded-pill", slice.dotClass)}
                />
                <span className="truncate font-body text-xs font-semibold text-navy">
                  {slice.label}
                </span>
              </div>
              <span className="shrink-0 font-mono text-xs font-bold text-navy tabular-nums">
                {formatIdInt(slice.value)}{" "}
                <span className="font-normal text-ink-muted">({pct}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- Scientific Radial Score Gauge (Golden Set Benchmarks) ---------- */

export function RadialScoreGauge({
  valuePct,
  label,
  tone = "action",
}: {
  valuePct: number;
  label: string;
  tone?: "action" | "ok" | "navy";
}) {
  const clamped = Math.max(0, Math.min(100, valuePct));
  const size = 76;
  const center = size / 2;
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeVar =
    tone === "ok"
      ? "var(--ok)"
      : tone === "navy"
        ? "var(--navy)"
        : "var(--action)";

  return (
    <div className="relative flex size-[76px] shrink-0 items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        role="img"
        aria-label={`${label}: ${formatIdPercent(clamped)}`}
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="var(--cloud)"
          strokeWidth="7"
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={strokeVar}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute font-mono text-xs font-bold text-navy tabular-nums">
        {formatIdPercent(clamped)}
      </span>
    </div>
  );
}

/* ---------- Budget Burn-Rate Bar ---------- */

export function BudgetBurnBar({
  spentUsd,
  budgetUsd,
  keyCount,
  compact = false,
}: {
  spentUsd: number;
  budgetUsd: number;
  keyCount?: number;
  compact?: boolean;
}) {
  const pct = budgetUsd > 0 ? Math.min(999.9, (spentUsd / budgetUsd) * 100) : 0;
  const barWidth = Math.max(pct > 0 ? 3 : 0, Math.min(100, pct));

  const tier =
    pct >= 90
      ? {
          label: "Kritis, segera mode hemat",
          shortLabel: "Kritis",
          barClass: "bg-danger",
          pillClass: "border-danger/30 bg-danger-bg text-danger",
          Icon: ShieldAlert,
        }
      : pct >= 75
        ? {
            label: "Mendekati batas harian",
            shortLabel: "Waspada",
            barClass: "bg-warn",
            pillClass: "border-warn/30 bg-warn-bg text-warn",
            Icon: AlertTriangle,
          }
        : {
            label: "Kuota harian aman",
            shortLabel: "Aman",
            barClass: "bg-ok",
            pillClass: "border-ok/30 bg-ok-bg text-ok",
            Icon: CheckCircle2,
          };

  const StatusIcon = tier.Icon;

  if (compact) {
    return (
      <div className="mt-2.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 font-mono text-[11px] font-medium",
              tier.pillClass,
            )}
          >
            <StatusIcon className="size-3 shrink-0" aria-hidden="true" />
            {tier.shortLabel}
          </span>
          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
            {formatIdPercent(pct)} / {formatUsd(budgetUsd)}
          </span>
        </div>
        <div
          className="h-2 w-full overflow-hidden rounded-pill bg-cloud"
          role="progressbar"
          aria-label="Pemakaian kuota LLM harian"
          aria-valuenow={Math.round(Math.min(100, pct))}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={cn(
              "h-full rounded-pill transition-[width] duration-300 motion-reduce:transition-none",
              tier.barClass,
            )}
            style={{ width: `${barWidth}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Monitor kuota AI harian"
      className="rounded-2xl border border-line-strong/80 bg-white p-4 shadow-1 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-pill border px-3 py-1 font-mono text-xs font-medium",
              tier.pillClass,
            )}
          >
            <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" />
            {tier.label}
          </span>
          <span className="font-body text-xs text-ink-muted">
            Pemakaian hari ini{" "}
            <strong className="font-mono font-semibold text-navy tabular-nums">
              {formatUsd(spentUsd)}
            </strong>{" "}
            dari batas{" "}
            <strong className="font-mono font-semibold text-navy tabular-nums">
              {formatUsd(budgetUsd)}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-ink-muted tabular-nums">
          <span className="font-semibold text-navy">{formatIdPercent(pct)}</span>
          {typeof keyCount === "number" ? (
            <span className="rounded-md border border-line bg-cloud/60 px-2.5 py-0.5 font-medium text-navy">
              {formatIdInt(keyCount)} kunci API aktif
            </span>
          ) : null}
        </div>
      </div>

      <div
        className="mt-3 h-2.5 w-full overflow-hidden rounded-pill bg-cloud"
        role="progressbar"
        aria-label="Pemakaian kuota LLM harian"
        aria-valuenow={Math.round(Math.min(100, pct))}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={cn(
            "h-full rounded-pill transition-[width] duration-300 motion-reduce:transition-none",
            tier.barClass,
          )}
          style={{ width: `${barWidth}%` }}
        />
      </div>
    </section>
  );
}

/* ---------- Interactive Daily Usage SVG Bar Chart with Floating Cursor Tooltip ---------- */

export type DailyUsagePoint = {
  date: string;
  cost_usd: number;
  input_tokens: number;
  output_tokens: number;
  requests: number;
};

export function DailyUsageSvgChart({
  data,
  metric,
}: {
  data: DailyUsagePoint[];
  metric: "cost_usd" | "requests";
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-line bg-cloud/35 px-4 py-8 text-center font-body text-sm text-ink-muted">
        Belum ada catatan penggunaan LLM pada rentang hari ini.
      </p>
    );
  }

  const values = data.map((d) => (metric === "cost_usd" ? d.cost_usd : d.requests));
  const maxVal = Math.max(metric === "cost_usd" ? 0.001 : 1, ...values);

  const activeIdx =
    hoveredIndex !== null && hoveredIndex < data.length
      ? hoveredIndex
      : pinnedIndex !== null && pinnedIndex < data.length
        ? pinnedIndex
        : data.length - 1;
  const activePoint = data[activeIdx];
  const showFloatingTooltip = hoveredIndex !== null || pinnedIndex !== null;

  const chartWidth = 680;
  const chartHeight = 220;
  const padTop = 26;
  const padBottom = 30;
  const padLeft = 56;
  const padRight = 14;
  const usableWidth = chartWidth - padLeft - padRight;
  const usableHeight = chartHeight - padTop - padBottom;
  const slotWidth = usableWidth / data.length;
  const barWidth = Math.max(8, Math.min(30, slotWidth * 0.6));

  const formatYTick = (val: number) => {
    if (metric === "cost_usd") {
      return val === 0 ? "$0" : `$${val < 0.01 ? val.toFixed(4) : val.toFixed(2)}`;
    }
    return formatIdInt(Math.round(val));
  };

  // Percentage coordinates for the floating HTML tooltip anchored right above the active bar
  const activeBarCenterX = padLeft + activeIdx * slotWidth + slotWidth / 2;
  const activeVal =
    metric === "cost_usd" ? activePoint.cost_usd : activePoint.requests;
  const activeBarH =
    activeVal > 0 ? Math.max(6, (activeVal / maxVal) * usableHeight) : 3;
  const activeBarTopY = padTop + usableHeight - activeBarH;
  const tooltipLeftPct = Math.max(
    14,
    Math.min(86, (activeBarCenterX / chartWidth) * 100),
  );
  const tooltipTopPct = Math.max(
    4,
    ((activeBarTopY - 8) / chartHeight) * 100,
  );

  return (
    <div className="space-y-3">
      {/* Persistent Summary Strip (also great on touch mobile) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-cloud/45 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 font-body">
          <span className="size-2 rounded-pill bg-navy" aria-hidden="true" />
          <span className="font-semibold text-navy">
            {formatIdDate(activePoint.date)}
          </span>
          <span className="text-ink-muted">
            {formatIdInt(activePoint.requests)} permintaan
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
          <span className="font-bold text-action">
            {formatUsd(activePoint.cost_usd)}
          </span>
          <span className="text-ink-muted">
            {formatIdInt(activePoint.input_tokens + activePoint.output_tokens)} token
          </span>
        </div>
      </div>

      {/* Interactive SVG Canvas + Floating Dark Navy Tooltip */}
      <div
        className="relative w-full"
        onMouseLeave={() => setHoveredIndex(null)}
      >
        {showFloatingTooltip ? (
          <div
            role="tooltip"
            data-testid="daily-usage-floating-tooltip"
            style={{
              left: `${tooltipLeftPct}%`,
              top: `${tooltipTopPct}%`,
            }}
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-xl bg-navy px-3 py-2 text-white shadow-float"
          >
            <p className="font-mono text-[10px] font-medium text-sky">
              {formatIdDate(activePoint.date)}
            </p>
            <p className="mt-0.5 font-mono text-xs font-bold whitespace-nowrap tabular-nums">
              {formatUsd(activePoint.cost_usd)} ·{" "}
              {formatIdInt(activePoint.requests)} req
            </p>
            <p className="font-mono text-[10px] text-cloud/75 whitespace-nowrap tabular-nums">
              {formatIdInt(activePoint.input_tokens + activePoint.output_tokens)} token
            </p>
          </div>
        ) : null}

        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={
            metric === "cost_usd"
              ? "Grafik batang biaya LLM harian dalam USD"
              : "Grafik batang jumlah permintaan LLM harian"
          }
        >
          {/* Horizontal hairline gridlines + Y-axis labels */}
          {[0, 0.5, 1].map((ratio) => {
            const y = padTop + usableHeight * (1 - ratio);
            const tickVal = maxVal * ratio;
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  x2={chartWidth - padRight}
                  y1={y}
                  y2={y}
                  stroke="var(--line)"
                  strokeWidth="1"
                  strokeDasharray={ratio === 0 ? undefined : "3 3"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--ink-muted)"
                  fontFamily="var(--font-mono)"
                >
                  {formatYTick(tickVal)}
                </text>
              </g>
            );
          })}

          {/* Vertical dashed crosshair on active column */}
          {showFloatingTooltip ? (
            <line
              x1={activeBarCenterX}
              x2={activeBarCenterX}
              y1={padTop}
              y2={padTop + usableHeight}
              stroke="var(--navy)"
              strokeOpacity="0.25"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          ) : null}

          {data.map((point, idx) => {
            const val = metric === "cost_usd" ? point.cost_usd : point.requests;
            const rawHeight = (val / maxVal) * usableHeight;
            const barH = val > 0 ? Math.max(6, rawHeight) : 3;
            const x = padLeft + idx * slotWidth + (slotWidth - barWidth) / 2;
            const y = padTop + usableHeight - barH;
            const isSelected = idx === activeIdx;
            const showLabel =
              data.length <= 7 ||
              idx === 0 ||
              idx === data.length - 1 ||
              idx % Math.ceil(data.length / 5) === 0;
            const shortDate = point.date.slice(5);

            return (
              <g
                key={point.date}
                tabIndex={0}
                role="button"
                aria-label={`${formatIdDate(point.date)}: ${formatUsd(point.cost_usd)}, ${formatIdInt(point.requests)} permintaan`}
                onMouseEnter={() => setHoveredIndex(idx)}
                onFocus={() => setHoveredIndex(idx)}
                onBlur={() => setHoveredIndex(null)}
                onClick={() => setPinnedIndex(idx)}
                className="cursor-pointer outline-none"
              >
                {/* Invisible full-slot hit area */}
                <rect
                  x={padLeft + idx * slotWidth}
                  y={padTop}
                  width={slotWidth}
                  height={usableHeight}
                  fill={isSelected && showFloatingTooltip ? "var(--cloud)" : "transparent"}
                  opacity={isSelected && showFloatingTooltip ? 0.45 : 1}
                  rx="4"
                />
                {/* Subtle full-height track behind each bar */}
                <rect
                  x={x}
                  y={padTop}
                  width={barWidth}
                  height={usableHeight}
                  rx="5"
                  fill="var(--cloud)"
                  opacity="0.4"
                />
                {/* Actual data bar */}
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx="5"
                  fill={
                    val === 0
                      ? "var(--line-strong)"
                      : isSelected
                        ? "var(--navy)"
                        : "var(--action)"
                  }
                />
                {/* Crisp value label on active bar when value > 0 (wide bars only to prevent overlap in 30d mode) */}
                {data.length <= 14 && isSelected && val > 0 && !showFloatingTooltip ? (
                  <text
                    x={x + barWidth / 2}
                    y={Math.max(12, y - 6)}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill="var(--navy)"
                    fontFamily="var(--font-mono)"
                  >
                    {metric === "cost_usd"
                      ? `$${val < 0.01 ? val.toFixed(4) : val.toFixed(2)}`
                      : formatIdInt(val)}
                  </text>
                ) : null}
                {showLabel ? (
                  <text
                    x={x + barWidth / 2}
                    y={chartHeight - 8}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight={isSelected ? "600" : "400"}
                    fill={isSelected ? "var(--navy)" : "var(--ink-muted)"}
                    fontFamily="var(--font-mono)"
                  >
                    {shortDate}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * Live online visitor & logged-in student presence strip (docs/24, 0 PII).
 */
export function LivePresenceStrip({
  presence,
  isRefreshing = false,
  detailHref,
}: {
  presence: AdminLivePresence | null | undefined;
  isRefreshing?: boolean;
  detailHref?: string;
}) {
  const onlineTotal = presence?.online_total ?? 0;
  const onlineLoggedIn = presence?.online_logged_in ?? 0;
  const onlineGuests = presence?.online_guests ?? 0;
  const activePages = presence?.active_pages ?? [];
  const windowSec = presence?.window_seconds ?? 90;

  return (
    <section
      aria-label="Monitor pengunjung aktif real-time"
      data-testid="live-presence-strip"
      className="rounded-2xl border border-line-strong/80 bg-white p-4 shadow-1"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span className="relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-ok-bg text-ok ring-1 ring-ok/25">
              <Radio className="size-4" aria-hidden="true" />
              <span
                className={cn(
                  "absolute -top-0.5 -right-0.5 size-2.5 rounded-pill bg-ok",
                  onlineTotal > 0 ? "motion-safe:animate-ping opacity-70" : "opacity-40",
                )}
                aria-hidden="true"
              />
              <span
                className="absolute -top-0.5 -right-0.5 size-2.5 rounded-pill bg-ok"
                aria-hidden="true"
              />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-head text-sm font-bold text-navy">
                  Sedang Online Sekarang
                </h2>
                <span className="shrink-0 whitespace-nowrap rounded-pill bg-ok-bg px-2 py-0.5 font-mono text-[10px] font-semibold text-ok">
                  {isRefreshing ? "Menyegarkan..." : "Live · 15 dtk"}
                </span>
              </div>
              <p className="font-body text-xs text-ink-muted">
                Jendela aktif {windowSec} detik terakhir (tanpa akun admin, 0 PII)
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-navy/15 bg-navy px-3.5 py-2 text-white">
            <Users className="size-4 text-sky" aria-hidden="true" />
            <span
              data-testid="live-online-total"
              className="font-mono text-base font-bold tabular-nums"
            >
              {formatIdInt(onlineTotal)}
            </span>
            <span className="font-body text-xs text-cloud/80">Total online</span>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-ok/30 bg-ok-bg/70 px-3 py-2 text-ok">
            <UserCheck className="size-4 shrink-0" aria-hidden="true" />
            <span
              data-testid="live-online-logged-in"
              className="font-mono text-sm font-bold tabular-nums"
            >
              {formatIdInt(onlineLoggedIn)}
            </span>
            <span className="font-body text-xs font-medium">Akun login</span>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-line-strong bg-cloud/60 px-3 py-2 text-navy">
            <Globe className="size-4 shrink-0 text-action" aria-hidden="true" />
            <span
              data-testid="live-online-guests"
              className="font-mono text-sm font-bold tabular-nums"
            >
              {formatIdInt(onlineGuests)}
            </span>
            <span className="font-body text-xs font-medium text-ink-muted">Tamu</span>
          </div>

          {detailHref ? (
            <Link
              href={detailHref}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line-strong bg-white px-3.5 font-body text-xs font-semibold text-navy transition-colors hover:border-action hover:text-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Lihat laporan bulanan
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>

      {/* Active pages strip */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
        <span className="mr-1 font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
          Halaman aktif:
        </span>
        {activePages.length === 0 ? (
          <span className="font-body text-xs text-ink-muted">
            Belum ada pengunjung mahasiswa aktif dalam {windowSec} detik terakhir.
          </span>
        ) : (
          activePages.map((page) => (
            <span
              key={page.route_group}
              className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-cloud/45 px-2.5 py-1 font-body text-xs text-navy"
            >
              <span className="size-1.5 rounded-pill bg-ok" aria-hidden="true" />
              <span>{page.label}</span>
              <strong className="font-mono text-[11px] text-action tabular-nums">
                {formatIdInt(page.count)}
              </strong>
            </span>
          ))
        )}
      </div>
    </section>
  );
}

export type MonthlyMetricKey =
  | "new_users"
  | "extractions"
  | "applications_applied"
  | "practice_sessions"
  | "portfolios_published"
  | "llm_cost_usd";

const MONTHLY_METRIC_META: Record<
  MonthlyMetricKey,
  { label: string; unit: string; isUsd?: boolean }
> = {
  new_users: { label: "Pendaftar Baru", unit: "akun" },
  extractions: { label: "Bedah Lowongan", unit: "bedah" },
  applications_applied: { label: "Lamaran Dikirim", unit: "lamaran" },
  practice_sessions: { label: "Sesi Ruang Latihan", unit: "sesi" },
  portfolios_published: { label: "Portofolio Terbit", unit: "portofolio" },
  llm_cost_usd: { label: "Biaya AI", unit: "USD", isUsd: true },
};

function readMonthlyMetric(point: AdminMonthlyPoint, metric: MonthlyMetricKey): number {
  return point[metric];
}

function formatMonthlyValue(val: number, metric: MonthlyMetricKey): string {
  const meta = MONTHLY_METRIC_META[metric];
  if (meta.isUsd) return formatUsd(val);
  return `${formatIdInt(val)} ${meta.unit}`;
}

/**
 * Interactive Monthly Growth SVG Bar + Trend Line Chart with Floating Dark Navy Hover Tooltip.
 */
export function MonthlyGrowthSvgChart({
  data,
  metric,
}: {
  data: AdminMonthlyPoint[];
  metric: MonthlyMetricKey;
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-line bg-cloud/35 px-4 py-8 text-center font-body text-sm text-ink-muted">
        Belum ada data deret bulanan pada rentang ini.
      </p>
    );
  }

  const meta = MONTHLY_METRIC_META[metric];
  const values = data.map((d) => readMonthlyMetric(d, metric));
  const maxVal = Math.max(meta.isUsd ? 0.01 : 1, ...values);

  const activeIdx =
    hoveredIndex !== null && hoveredIndex < data.length
      ? hoveredIndex
      : pinnedIndex !== null && pinnedIndex < data.length
        ? pinnedIndex
        : data.length - 1;
  const activePoint = data[activeIdx];
  const prevPoint = activeIdx > 0 ? data[activeIdx - 1] : null;
  const activeVal = readMonthlyMetric(activePoint, metric);
  const prevVal = prevPoint ? readMonthlyMetric(prevPoint, metric) : null;
  const showFloatingTooltip = hoveredIndex !== null || pinnedIndex !== null;

  let deltaText = "Bulan pertama pada rentang";
  if (prevVal !== null) {
    const diff = activeVal - prevVal;
    if (prevVal === 0 && activeVal === 0) {
      deltaText = "Tetap 0 dibanding bulan lalu";
    } else if (prevVal === 0) {
      deltaText = meta.isUsd
        ? `+${formatUsd(activeVal)} dari bulan lalu`
        : `+${formatIdInt(activeVal)} dari bulan lalu`;
    } else {
      const pct = (diff / prevVal) * 100;
      const sign = pct > 0 ? "+" : "";
      deltaText = `${sign}${formatIdPercent(pct)} vs bulan lalu`;
    }
  }

  const chartWidth = 680;
  const chartHeight = 236;
  const padTop = 28;
  const padBottom = 32;
  const padLeft = 58;
  const padRight = 18;
  const usableWidth = chartWidth - padLeft - padRight;
  const usableHeight = chartHeight - padTop - padBottom;
  const slotWidth = usableWidth / data.length;
  const barWidth = Math.max(16, Math.min(44, slotWidth * 0.54));

  const formatYTick = (val: number) => {
    if (meta.isUsd) {
      return val === 0 ? "$0" : `$${val < 0.01 ? val.toFixed(4) : val.toFixed(2)}`;
    }
    return formatIdInt(Math.round(val));
  };

  const barCoords = data.map((point, idx) => {
    const val = readMonthlyMetric(point, metric);
    const rawH = (val / maxVal) * usableHeight;
    const barH = val > 0 ? Math.max(8, rawH) : 3;
    const cx = padLeft + idx * slotWidth + slotWidth / 2;
    const x = cx - barWidth / 2;
    const y = padTop + usableHeight - barH;
    return { point, val, barH, cx, x, y };
  });

  const activeCoord = barCoords[activeIdx];
  const tooltipLeftPct = Math.max(
    16,
    Math.min(84, (activeCoord.cx / chartWidth) * 100),
  );
  const tooltipTopPct = Math.max(
    4,
    ((activeCoord.y - 10) / chartHeight) * 100,
  );

  const polylinePoints = barCoords
    .map((c) => `${c.cx.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");

  return (
    <div className="space-y-3">
      {/* Persistent Summary Strip (also mobile touch friendly) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-cloud/45 px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 font-body">
          <span className="size-2 rounded-pill bg-navy" aria-hidden="true" />
          <span className="font-semibold text-navy">
            {formatIdMonth(activePoint.month)}
          </span>
          <span className="font-mono font-bold text-action tabular-nums">
            {formatMonthlyValue(activeVal, metric)}
          </span>
          <span className="text-ink-muted">({deltaText})</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-ink-muted tabular-nums">
          <span>Total akun: {formatIdInt(activePoint.cumulative_users)}</span>
          <span>MAU: {formatIdInt(activePoint.active_users)}</span>
        </div>
      </div>

      {/* SVG Canvas + Floating Dark Navy Tooltip */}
      <div
        className="relative mt-6 w-full pt-2"
        onMouseLeave={() => setHoveredIndex(null)}
      >
        {showFloatingTooltip ? (
          <div
            role="tooltip"
            data-testid="monthly-growth-floating-tooltip"
            style={{
              left: `${tooltipLeftPct}%`,
              top: `${tooltipTopPct}%`,
            }}
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-xl bg-navy px-3.5 py-2 text-white shadow-float"
          >
            <p className="font-mono text-[10px] font-medium text-sky">
              {formatIdMonth(activePoint.month)} · {meta.label}
            </p>
            <p className="mt-0.5 font-mono text-xs font-bold whitespace-nowrap tabular-nums">
              {formatMonthlyValue(activeVal, metric)}
            </p>
            <p className="font-mono text-[10px] text-cloud/80 whitespace-nowrap tabular-nums">
              {deltaText} · Total akun {formatIdInt(activePoint.cumulative_users)}
            </p>
          </div>
        ) : null}

        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={`Grafik progres bulanan ${meta.label}`}
        >
          {/* Horizontal hairline gridlines + Y-axis labels */}
          {[0, 0.5, 1].map((ratio) => {
            const y = padTop + usableHeight * (1 - ratio);
            const tickVal = maxVal * ratio;
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  x2={chartWidth - padRight}
                  y1={y}
                  y2={y}
                  stroke="var(--line)"
                  strokeWidth="1"
                  strokeDasharray={ratio === 0 ? undefined : "3 3"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--ink-muted)"
                  fontFamily="var(--font-mono)"
                >
                  {formatYTick(tickVal)}
                </text>
              </g>
            );
          })}

          {/* Vertical dashed crosshair on hovered/focused month */}
          {showFloatingTooltip ? (
            <line
              x1={activeCoord.cx}
              x2={activeCoord.cx}
              y1={padTop}
              y2={padTop + usableHeight}
              stroke="var(--navy)"
              strokeOpacity="0.25"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          ) : null}

          {/* Bars */}
          {barCoords.map(({ point, val, barH, cx, x, y }, idx) => {
            const isSelected = idx === activeIdx;
            const label = formatIdMonth(point.month);
            const shortMonth = label.split(" ")[0] ?? point.month;
            return (
              <g
                key={point.month}
                tabIndex={0}
                role="button"
                aria-label={`${label}: ${formatMonthlyValue(val, metric)}, total akun ${formatIdInt(point.cumulative_users)}`}
                onMouseEnter={() => setHoveredIndex(idx)}
                onFocus={() => setHoveredIndex(idx)}
                onBlur={() => setHoveredIndex(null)}
                onClick={() => setPinnedIndex(idx)}
                className="cursor-pointer outline-none"
              >
                <rect
                  x={padLeft + idx * slotWidth}
                  y={padTop}
                  width={slotWidth}
                  height={usableHeight}
                  fill={
                    isSelected && showFloatingTooltip
                      ? "var(--cloud)"
                      : "transparent"
                  }
                  opacity={isSelected && showFloatingTooltip ? 0.45 : 1}
                  rx="6"
                />
                <rect
                  x={x}
                  y={padTop}
                  width={barWidth}
                  height={usableHeight}
                  rx="6"
                  fill="var(--cloud)"
                  opacity="0.4"
                />
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx="6"
                  fill={
                    val === 0
                      ? "var(--line-strong)"
                      : isSelected
                        ? "var(--navy)"
                        : "var(--action)"
                  }
                />
                {!showFloatingTooltip && val > 0 && data.length <= 8 ? (
                  <text
                    x={cx}
                    y={Math.max(12, y - 6)}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill={isSelected ? "var(--navy)" : "var(--ink-muted)"}
                    fontFamily="var(--font-mono)"
                  >
                    {meta.isUsd
                      ? `$${val < 0.01 ? val.toFixed(4) : val.toFixed(2)}`
                      : formatIdInt(val)}
                  </text>
                ) : null}
                <text
                  x={cx}
                  y={chartHeight - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight={isSelected ? "700" : "400"}
                  fill={isSelected ? "var(--navy)" : "var(--ink-muted)"}
                  fontFamily="var(--font-mono)"
                >
                  {data.length <= 6 ? label : shortMonth}
                </text>
              </g>
            );
          })}

          {/* Subtle trend polyline connecting bar tops */}
          {barCoords.length >= 2 ? (
            <polyline
              fill="none"
              stroke="var(--navy)"
              strokeOpacity="0.35"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              points={polylinePoints}
              className="pointer-events-none"
            />
          ) : null}
        </svg>
      </div>
    </div>
  );
}

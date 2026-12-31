"use client";

import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { useState } from "react";

import { formatIdDate, formatIdInt, formatIdPercent, formatUsd } from "@/lib/api/admin";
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
        const pct = item.value > 0 ? Math.max(4, Math.round((item.value / maxVal) * 100)) : 0;
        const barClass = TONE_BAR_CLASS[item.tone ?? "action"];
        return (
          <li key={item.id} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0 truncate font-body font-medium text-navy">
                {item.label}
              </span>
              <span className="shrink-0 font-mono text-xs font-medium text-ink-muted tabular-nums">
                {formatIdInt(item.value)}
                {item.sublabel ? ` (${item.sublabel})` : ""}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-pill bg-cloud">
              <div
                className={cn(
                  "h-full rounded-pill transition-[width] duration-300 motion-reduce:transition-none",
                  barClass,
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

export type SegmentedItem = {
  id: string;
  label: string;
  value: number;
  barClass: string;
  dotClass: string;
};

export function SegmentedBar({
  items,
  total,
}: {
  items: SegmentedItem[];
  total: number;
}) {
  return (
    <div className="space-y-3">
      <div
        className="flex h-3 w-full overflow-hidden rounded-pill bg-cloud"
        role="img"
        aria-label={items.map((i) => `${i.label} ${formatIdInt(i.value)}`).join(", ")}
      >
        {total > 0 ? (
          items.map((item) => {
            if (item.value <= 0) return null;
            const widthPct = (item.value / total) * 100;
            return (
              <div
                key={item.id}
                className={cn("h-full", item.barClass)}
                style={{ width: `${widthPct}%` }}
              />
            );
          })
        ) : (
          <div className="h-full w-full bg-line/60" />
        )}
      </div>

      <ul className="space-y-2" role="list">
        {items.map((item) => {
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          return (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-cloud/30 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={cn("size-2.5 shrink-0 rounded-pill", item.dotClass)}
                />
                <span className="font-body text-xs font-semibold text-navy">
                  {item.label}
                </span>
              </div>
              <span className="shrink-0 font-mono text-xs font-semibold text-navy tabular-nums">
                {formatIdInt(item.value)}{" "}
                <span className="font-normal text-ink-muted">({pct}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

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
      className="rounded-2xl border border-line bg-white p-4 shadow-1 sm:p-5"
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
            <span className="rounded-md border border-line bg-cloud/50 px-2 py-0.5 text-navy">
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
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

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
    selectedIndex !== null && selectedIndex < data.length
      ? selectedIndex
      : data.length - 1;
  const activePoint = data[activeIdx];

  const chartWidth = 640;
  const chartHeight = 188;
  const padTop = 14;
  const padBottom = 28;
  const padX = 12;
  const usableWidth = chartWidth - padX * 2;
  const usableHeight = chartHeight - padTop - padBottom;
  const slotWidth = usableWidth / data.length;
  const barWidth = Math.max(8, Math.min(28, slotWidth * 0.62));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-cloud/35 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 font-body">
          <span className="font-semibold text-navy">
            {formatIdDate(activePoint.date)}
          </span>
          <span className="text-ink-muted">
            {formatIdInt(activePoint.requests)} permintaan
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
          <span className="font-semibold text-action">
            {formatUsd(activePoint.cost_usd)}
          </span>
          <span className="text-ink-muted">
            {formatIdInt(activePoint.input_tokens + activePoint.output_tokens)} token
          </span>
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="h-auto w-full"
          role="img"
          aria-label={
            metric === "cost_usd"
              ? "Grafik batang biaya LLM harian dalam USD"
              : "Grafik batang jumlah permintaan LLM harian"
          }
        >
          {/* Horizontal hairline gridlines */}
          {[0, 0.5, 1].map((ratio) => {
            const y = padTop + usableHeight * (1 - ratio);
            return (
              <line
                key={ratio}
                x1={padX}
                x2={chartWidth - padX}
                y1={y}
                y2={y}
                stroke="var(--line)"
                strokeWidth="1"
                strokeDasharray={ratio === 0 ? undefined : "3 3"}
              />
            );
          })}

          {data.map((point, idx) => {
            const val = metric === "cost_usd" ? point.cost_usd : point.requests;
            const rawHeight = (val / maxVal) * usableHeight;
            const barH = val > 0 ? Math.max(4, rawHeight) : 2;
            const x = padX + idx * slotWidth + (slotWidth - barWidth) / 2;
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
                onMouseEnter={() => setSelectedIndex(idx)}
                onFocus={() => setSelectedIndex(idx)}
                onClick={() => setSelectedIndex(idx)}
                className="cursor-pointer outline-none"
              >
                <rect
                  x={padX + idx * slotWidth}
                  y={padTop}
                  width={slotWidth}
                  height={usableHeight}
                  fill="transparent"
                />
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx="4"
                  fill={
                    val === 0
                      ? "var(--line)"
                      : isSelected
                        ? "var(--navy)"
                        : "var(--action)"
                  }
                />
                {showLabel ? (
                  <text
                    x={x + barWidth / 2}
                    y={chartHeight - 8}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--ink-muted)"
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

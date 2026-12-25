"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";

import { CriterionRow } from "@/components/domain/criterion-row";
import { EligibilityBanner } from "@/components/domain/eligibility-banner";
import { EvidenceText } from "@/components/domain/evidence-text";
import { MetricBar } from "@/components/domain/metric-bar";
import { RouteTimeline } from "@/components/domain/route-timeline";
import { StatusChip } from "@/components/domain/status-chip";
import { TaskItem } from "@/components/domain/task-item";
import { Progress } from "@/components/ui/progress";
import {
  BOARD_COLUMNS_PREVIEW,
  DEMO_PROFILES,
  SAMPLE_FIELDS,
  SAMPLE_HIGHLIGHTS,
  SAMPLE_POSTING_TEXT,
  SAMPLE_TASKS,
  SAMPLE_TIMELINE,
  type DemoProfileId,
} from "@/lib/copy/landing";
import { cn } from "@/lib/utils";

/** Subtle entrance animation that turns off automatically when reduced motion is active. */
export function RevealBlock({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1], delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Interactive preview of Signature #1: linked highlights between posting text and requirement cards. */
export function DissectionPreview() {
  const [activeId, setActiveId] = useState<string>("min_semester");

  return (
    <div
      data-testid="dissection-preview"
      className="grid gap-6 lg:grid-cols-[55%_45%] lg:items-start"
    >
      <div className="rounded-lg border border-line bg-cloud/60 p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <span className="font-mono text-xs font-medium text-navy">
            Contoh lowongan · PR Intern
          </span>
          <span className="rounded-pill bg-white px-2.5 py-0.5 font-mono text-xs text-ink-muted">
            Arahkan atau klik sorotan
          </span>
        </div>

        <EvidenceText
          text={SAMPLE_POSTING_TEXT}
          highlights={SAMPLE_HIGHLIGHTS}
          activeId={activeId}
          onHighlightFocus={setActiveId}
          className="whitespace-pre-line font-body text-sm leading-7 text-navy"
        />
      </div>

      <ul className="flex flex-col gap-3" aria-label="Kartu syarat contoh">
        {SAMPLE_FIELDS.map((field) => {
          const isActive = activeId === field.id;
          const isMissing = field.quote === null;
          if (isMissing) {
            return (
              <li key={field.id}>
                <div
                  data-testid={`preview-field-${field.id}`}
                  className="flex flex-col gap-1.5 rounded-md border border-dashed border-line-strong bg-cloud/40 p-4 text-left"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-body text-xs font-medium text-ink-muted">
                      {field.label}
                    </span>
                    <StatusChip tone={field.tone}>{field.statusLabel}</StatusChip>
                  </div>
                  <p className="font-head text-base text-navy">{field.value}</p>
                  <p className="font-body text-xs text-ink-muted">
                    {field.missingHint}
                  </p>
                </div>
              </li>
            );
          }

          return (
            <li key={field.id}>
              <button
                type="button"
                aria-pressed={isActive}
                data-testid={`preview-field-${field.id}`}
                data-active={isActive ? "true" : undefined}
                onMouseEnter={() => setActiveId(field.id)}
                onFocus={() => setActiveId(field.id)}
                onClick={() => setActiveId(field.id)}
                className={cn(
                  "flex min-h-11 w-full flex-col gap-1.5 rounded-md border p-4 text-left transition-colors",
                  isActive
                    ? "border-action bg-cloud/70 shadow-card"
                    : "border-line bg-white hover:border-line-strong",
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-body text-xs font-medium text-ink-muted">
                    {field.label}
                  </span>
                  <StatusChip tone={field.tone}>{field.statusLabel}</StatusChip>
                </div>
                <p className="font-head text-base text-navy">{field.value}</p>
                <p className="w-fit rounded-sm bg-hl px-2 py-0.5 font-mono text-xs text-navy">
                  “{field.quote}”
                </p>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Interactive preview of deterministic eligibility checks with two labeled sample profiles. */
export function EligibilitySimulator() {
  const [profileId, setProfileId] = useState<DemoProfileId>("ready");
  const current = DEMO_PROFILES[profileId];

  return (
    <div
      data-testid="eligibility-simulator"
      className="flex flex-col gap-4 rounded-lg border border-line bg-white p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-col gap-2">
        <p className="font-mono text-xs text-ink-muted">
          Pilih profil contoh untuk melihat aturan bekerja
        </p>
        <div
          className="grid gap-2 sm:grid-cols-2"
          role="group"
          aria-label="Pilihan profil contoh"
        >
          {(Object.keys(DEMO_PROFILES) as DemoProfileId[]).map((id) => {
            const option = DEMO_PROFILES[id];
            const selected = id === profileId;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={selected}
                onClick={() => setProfileId(id)}
                className={cn(
                  "min-h-11 rounded-sm border px-3 py-2 text-left font-body text-xs font-semibold transition-colors active:scale-[0.98]",
                  selected
                    ? "border-action bg-action text-white"
                    : "border-line-strong bg-cloud/50 text-navy hover:bg-cloud",
                )}
              >
                {option.buttonLabel}
              </button>
            );
          })}
        </div>
        <p className="font-mono text-xs text-ink-muted">{current.summaryMeta}</p>
      </div>

      <EligibilityBanner
        tone={current.bannerTone}
        title={current.bannerTitle}
        description={current.bannerDescription}
      />

      <div className="rounded-sm border border-line px-4 py-1">
        {current.criteria.map((row) => (
          <CriterionRow
            key={row.title}
            tone={row.tone}
            title={row.title}
            reason={row.reason}
          />
        ))}
      </div>

      <MetricBar
        label="Kecocokan keterampilan (bobot transparan)"
        value={current.skillScore}
        hint={current.skillHint}
      />
    </div>
  );
}

/** Interactive preview of Signature #2: countdown route timeline + live checkable tasks. */
export function RoutePreview() {
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(SAMPLE_TASKS.map((t) => [t.id, t.defaultChecked])),
  );

  const completedCount = SAMPLE_TASKS.filter((t) => checkedMap[t.id]).length;
  const percent = Math.round((completedCount / SAMPLE_TASKS.length) * 100);

  return (
    <div
      data-testid="route-preview"
      className="grid gap-6 lg:grid-cols-12 lg:items-start"
    >
      <div className="flex flex-col gap-5 rounded-lg border border-line bg-cloud/50 p-5 sm:p-6 lg:col-span-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-head text-base text-navy">
            Jalur mundur dari tenggat 20 Nov 2026
          </h3>
          <span className="font-mono text-xs text-ink-muted">
            Contoh · PR Intern
          </span>
        </div>

        <div className="hidden sm:block">
          <RouteTimeline items={SAMPLE_TIMELINE} orientation="horizontal" />
        </div>
        <div className="sm:hidden">
          <RouteTimeline items={SAMPLE_TIMELINE} orientation="vertical" />
        </div>

        <div className="border-t border-line pt-4">
          <p className="font-body text-xs font-semibold text-navy">
            Enam kolom papan lamaran dan pengingat H-7, H-3, H-1
          </p>
          <ol className="mt-2.5 flex flex-wrap gap-2">
            {BOARD_COLUMNS_PREVIEW.map((col, idx) => (
              <li
                key={col}
                className={cn(
                  "rounded-sm border px-2.5 py-1 font-body text-xs",
                  idx === 1
                    ? "border-action bg-action font-semibold text-white"
                    : "border-line bg-white text-ink-muted",
                )}
              >
                {col}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-line bg-white p-5 shadow-card sm:p-6 lg:col-span-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-head text-base text-navy">Daftar tugas contoh</h3>
          <span
            data-testid="route-progress-label"
            className="font-mono text-xs text-navy"
          >
            {completedCount} dari {SAMPLE_TASKS.length} selesai
          </span>
        </div>
        <Progress value={percent} aria-label="Progres tugas contoh" />
        <div className="mt-1 flex flex-col">
          {SAMPLE_TASKS.map((task) => (
            <TaskItem
              key={task.id}
              title={task.title}
              due={task.due}
              urgent={task.urgent}
              source={task.source}
              checked={Boolean(checkedMap[task.id])}
              onCheckedChange={(next) =>
                setCheckedMap((prev) => ({ ...prev, [task.id]: next }))
              }
            />
          ))}
        </div>
      </div>
    </div>
  );
}

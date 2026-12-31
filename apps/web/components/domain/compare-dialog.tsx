"use client";

import { ArrowRight, Columns3, X } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import type { BoardCard } from "@/components/domain/application-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import {
  formatDeadlineSummary,
  formatDurationLabel,
  formatEligibilitySummary,
  formatProgressSummary,
  formatSkillScoreSummary,
  formatStageLabel,
  formatWorkModeLabel,
} from "@/lib/applications/compare";
import { cn } from "@/lib/utils";

const TONE_CLASS: Record<"ok" | "warn" | "danger" | "neutral", string> = {
  ok: "bg-ok-bg text-ok border-ok/25",
  warn: "bg-warn-bg text-warn border-warn/25",
  danger: "bg-danger-bg text-danger border-danger/25",
  neutral: "bg-cloud text-ink-muted border-line",
};

export function CompareDialog({
  open,
  onOpenChange,
  cards,
  onRemove,
  onClear,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: BoardCard[];
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  const today = useMemo(() => new Date(), []);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="compare-dialog"
        className="max-h-[90dvh] overflow-y-auto sm:max-w-4xl"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-head text-navy">
            <Columns3 className="size-5 text-action" aria-hidden="true" />
            Bandingkan {cards.length} lamaran
          </DialogTitle>
          <DialogDescription>
            Bandingkan syarat lowongan, status kelayakan terakhirmu, tenggat,
            dan progres tugas secara berdampingan.
          </DialogDescription>
        </DialogHeader>

        {cards.length < 2 ? (
          <p className="rounded-2xl border border-dashed border-line-strong bg-cloud/50 p-5 text-center font-body text-sm text-ink-muted">
            Pilih minimal 2 lamaran di papan untuk membandingkannya secara
            berdampingan.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[560px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-cloud/60">
                  <th
                    scope="col"
                    className="w-36 p-3.5 align-top font-mono text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Kriteria
                  </th>
                  {cards.map((card) => (
                    <th
                      key={card.id}
                      scope="col"
                      className="min-w-44 border-l border-line p-3.5 align-top"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-head text-sm font-bold leading-snug text-navy">
                            {card.title}
                          </p>
                          <p className="mt-0.5 truncate font-body text-xs font-normal text-ink-muted">
                            {card.company ?? "Organisasi tidak disebutkan"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemove(card.id)}
                          aria-label={`Keluarkan ${card.title} dari perbandingan`}
                          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-pill text-ink-muted transition-colors hover:bg-white hover:text-navy"
                        >
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-body text-sm">
                <tr>
                  <th
                    scope="row"
                    className="bg-white p-3.5 font-body text-xs font-semibold text-navy"
                  >
                    Status kelayakan
                  </th>
                  {cards.map((card) => {
                    const summary = formatEligibilitySummary(
                      card.eligibilityOverall,
                    );
                    return (
                      <td
                        key={card.id}
                        className="border-l border-line bg-white p-3.5 align-middle"
                      >
                        <span
                          className={cn(
                            "inline-flex rounded-pill border px-2.5 py-1 font-body text-xs font-semibold",
                            TONE_CLASS[summary.tone],
                          )}
                        >
                          {summary.label}
                        </span>
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <th
                    scope="row"
                    className="bg-cloud/25 p-3.5 font-body text-xs font-semibold text-navy"
                  >
                    Skor keterampilan
                  </th>
                  {cards.map((card) => {
                    const skill = formatSkillScoreSummary(card);
                    return (
                      <td
                        key={card.id}
                        className="border-l border-line bg-cloud/25 p-3.5 align-middle"
                      >
                        {skill.percent !== null ? (
                          <div className="flex flex-col gap-1.5">
                            <span className="font-mono text-sm font-semibold text-navy">
                              {skill.label}
                            </span>
                            <Progress
                              value={skill.percent}
                              aria-label={`Skor keterampilan ${card.title}`}
                            />
                          </div>
                        ) : (
                          <span className="font-body text-xs text-ink-muted">
                            {skill.label}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <th
                    scope="row"
                    className="bg-white p-3.5 font-body text-xs font-semibold text-navy"
                  >
                    Tenggat
                  </th>
                  {cards.map((card) => {
                    const due = formatDeadlineSummary(card.deadline, today);
                    return (
                      <td
                        key={card.id}
                        className="border-l border-line bg-white p-3.5 align-middle"
                      >
                        <p className="font-body text-sm font-medium text-navy">
                          {due.dateText}
                        </p>
                        {due.relativeText ? (
                          <p
                            className={cn(
                              "mt-0.5 font-mono text-xs",
                              due.warn
                                ? "font-semibold text-warn"
                                : "text-ink-muted",
                            )}
                          >
                            {due.relativeText}
                          </p>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <th
                    scope="row"
                    className="bg-cloud/25 p-3.5 font-body text-xs font-semibold text-navy"
                  >
                    Mode kerja
                  </th>
                  {cards.map((card) => (
                    <td
                      key={card.id}
                      className="border-l border-line bg-cloud/25 p-3.5 align-middle text-ink"
                    >
                      {formatWorkModeLabel(card.workMode)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <th
                    scope="row"
                    className="bg-white p-3.5 font-body text-xs font-semibold text-navy"
                  >
                    Durasi
                  </th>
                  {cards.map((card) => (
                    <td
                      key={card.id}
                      className="border-l border-line bg-white p-3.5 align-middle text-ink"
                    >
                      {formatDurationLabel(card.durationMonths)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <th
                    scope="row"
                    className="bg-cloud/25 p-3.5 font-body text-xs font-semibold text-navy"
                  >
                    Progres tugas
                  </th>
                  {cards.map((card) => {
                    const progress = formatProgressSummary(card);
                    return (
                      <td
                        key={card.id}
                        className="border-l border-line bg-cloud/25 p-3.5 align-middle"
                      >
                        <div className="flex flex-col gap-1.5">
                          <span className="font-body text-xs font-medium text-navy">
                            {progress.label}
                          </span>
                          <Progress
                            value={progress.percent}
                            aria-label={`Progres tugas ${card.title}`}
                          />
                        </div>
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <th
                    scope="row"
                    className="bg-white p-3.5 font-body text-xs font-semibold text-navy"
                  >
                    Tahap papan
                  </th>
                  {cards.map((card) => (
                    <td
                      key={card.id}
                      className="border-l border-line bg-white p-3.5 align-middle font-body text-xs font-semibold text-navy"
                    >
                      {formatStageLabel(card)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <th
                    scope="row"
                    className="bg-cloud/25 p-3.5 font-body text-xs font-semibold text-navy"
                  >
                    Buka detail
                  </th>
                  {cards.map((card) => (
                    <td
                      key={card.id}
                      className="border-l border-line bg-cloud/25 p-3.5 align-middle"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="rounded-pill"
                        >
                          <Link href={`/kelayakan/${card.postingId}`}>
                            Kelayakan
                          </Link>
                        </Button>
                        <Button
                          asChild
                          variant="primary"
                          size="sm"
                          className="rounded-pill"
                        >
                          <Link href={`/peta/${card.postingId}`}>
                            Peta
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </Link>
                        </Button>
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            className="rounded-pill"
            onClick={onClear}
          >
            Kosongkan pilihan
          </Button>
          <Button
            type="button"
            variant="outline"
            className="rounded-pill"
            onClick={() => onOpenChange(false)}
          >
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

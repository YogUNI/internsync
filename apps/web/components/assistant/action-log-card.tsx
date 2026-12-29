"use client";

import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Loader2,
  Undo2,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

import {
  INTENT_LABELS,
  type AssistantIntent,
  type SlangReplacement,
} from "@/lib/assistant/action-protocol";
import type {
  ExecutedStep,
  PendingConfirmation,
  UndoPayload,
} from "@/lib/assistant/action-executor";

type ActionLogCardProps = {
  steps?: ExecutedStep[];
  slangReplacements?: SlangReplacement[];
  chips?: string[];
  targetLink?: { label: string; href: string };
  undo?: UndoPayload;
  undone?: boolean;
  confirmation?: PendingConfirmation;
  confirmationResolved?: "confirmed" | "cancelled";
  clarificationOptions?: AssistantIntent[];
  disabled?: boolean;
  onNavigate: (href: string) => void;
  onUndo: () => void;
  onConfirm: (approved: boolean) => void;
  onClarify: (intent: AssistantIntent) => void;
};

export function ActionLogCard({
  steps,
  slangReplacements,
  chips,
  targetLink,
  undo,
  undone,
  confirmation,
  confirmationResolved,
  clarificationOptions,
  disabled,
  onNavigate,
  onUndo,
  onConfirm,
  onClarify,
}: ActionLogCardProps) {
  const reduced = useReducedMotion();
  const visibleSlang = (slangReplacements ?? []).filter(
    (rep) => rep.target.trim().length > 0 && rep.source !== rep.target,
  );
  const hasSteps = Boolean(steps && steps.length > 0);
  const hasSlang = visibleSlang.length > 0;
  const hasChips = Boolean(chips && chips.length > 0);
  const hasClarify = Boolean(clarificationOptions && clarificationOptions.length > 0);

  if (!hasSteps && !hasSlang && !hasChips && !targetLink && !undo && !confirmation && !hasClarify) {
    return null;
  }

  return (
    <div className="mt-2.5 space-y-2.5">
      {hasSlang ? (
        <div
          className="flex flex-wrap items-center gap-1.5"
          aria-label="Normalisasi bahasa mahasiswa"
        >
          <span className="font-mono text-xs font-medium text-ink-muted">
            Dipahami:
          </span>
          {visibleSlang.slice(0, 4).map((rep, i) => (
            <span
              key={`${rep.source}-${rep.target}-${i}`}
              className="rounded-md border border-line bg-white px-2 py-0.5 font-mono text-xs text-ink-muted"
            >
              {rep.source} → {rep.target}
            </span>
          ))}
        </div>
      ) : null}

      {hasSteps ? (
        <ol
          className="space-y-1.5 rounded-2xl border border-line bg-white p-3"
          aria-label="Log aksi asisten"
        >
          {steps!.map((step, index) => (
            <motion.li
              key={`${step.id}-${index}`}
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduced ? { duration: 0 } : { duration: 0.16, delay: index * 0.04 }}
              className="flex items-start gap-2.5 text-xs"
            >
              <span className="mt-0.5 shrink-0" aria-hidden="true">
                {step.status === "done" ? (
                  <CheckCircle2 className="size-4 text-ok" />
                ) : step.status === "running" ? (
                  <Loader2
                    className={
                      reduced
                        ? "size-4 text-action"
                        : "size-4 animate-spin text-action"
                    }
                  />
                ) : step.status === "error" ? (
                  <AlertCircle className="size-4 text-err" />
                ) : (
                  <Clock3 className="size-4 text-ink-muted" />
                )}
              </span>
              <div className="min-w-0 flex-1 leading-snug">
                <span className="mr-1.5 font-mono text-xs text-ink-muted">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="font-medium text-ink">{step.label}</span>
                {step.detail ? (
                  <span className="ml-1.5 text-ink-muted">({step.detail})</span>
                ) : null}
              </div>
            </motion.li>
          ))}
        </ol>
      ) : null}

      {hasChips ? (
        <div className="flex flex-wrap gap-1.5">
          {chips!.map((chip, idx) => (
            <span
              key={`${chip}-${idx}`}
              className="rounded-pill border border-sky/40 bg-sky-soft/60 px-2.5 py-1 text-xs font-medium text-navy"
            >
              {chip}
            </span>
          ))}
        </div>
      ) : null}

      {hasClarify ? (
        <div className="flex flex-wrap gap-2 pt-0.5">
          {clarificationOptions!.map((option) => (
            <button
              key={option}
              type="button"
              disabled={disabled}
              onClick={() => onClarify(option)}
              className="min-h-11 rounded-pill border border-line-strong bg-white px-3.5 py-2 text-xs font-medium text-navy transition-colors hover:border-action hover:text-action disabled:opacity-50"
            >
              {INTENT_LABELS[option]}
            </button>
          ))}
        </div>
      ) : null}

      {confirmation && !confirmationResolved ? (
        <div
          role="group"
          aria-label="Konfirmasi aksi sensitif"
          className="rounded-2xl border border-warn/35 bg-warn-soft/50 p-3"
        >
          <p className="text-xs font-medium text-ink">
            Konfirmasi diperlukan sebelum menarik lamaran &ldquo;{confirmation.title}&rdquo;.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onConfirm(true)}
              className="min-h-11 rounded-pill bg-err px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              Ya, tarik lamaran
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onConfirm(false)}
              className="min-h-11 rounded-pill border border-line-strong bg-white px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-cloud disabled:opacity-50"
            >
              Batal
            </button>
          </div>
        </div>
      ) : null}

      {targetLink || undo ? (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {targetLink ? (
            <button
              type="button"
              onClick={() => onNavigate(targetLink.href)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-action px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-action-hover"
            >
              <span>{targetLink.label}</span>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}

          {undo ? (
            <button
              type="button"
              disabled={disabled || undone}
              onClick={onUndo}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-line-strong bg-white px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-navy hover:text-navy disabled:opacity-55"
            >
              <Undo2 className="size-3.5" aria-hidden="true" />
              <span>{undone ? "Sudah diurungkan" : "Urungkan"}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

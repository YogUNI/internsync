"use client";

import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  CornerDownRight,
  Play,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

import type {
  AssistantRagSource,
  AssistantSuggestedActionPayload,
} from "@/lib/api/assistant";

type TypingIndicatorProps = {
  visible: boolean;
};

export function TypingIndicator({ visible }: TypingIndicatorProps) {
  if (!visible) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="assistant-typing-indicator"
      className="inline-flex items-center gap-2.5 py-0.5 text-xs font-medium text-ink-muted"
    >
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        <span
          className="animate-liquid-float size-1.5 rounded-full bg-action"
          style={{ animationDelay: "0ms" }}
        />
        <span
          className="animate-liquid-float size-1.5 rounded-full bg-blue"
          style={{ animationDelay: "180ms" }}
        />
        <span
          className="animate-liquid-float size-1.5 rounded-full bg-sky"
          style={{ animationDelay: "360ms" }}
        />
      </span>
      <span>Lagi nyusun jawaban buat kamu...</span>
    </div>
  );
}

type ConsultationExtrasProps = {
  sources?: AssistantRagSource[];
  suggestedActions?: AssistantSuggestedActionPayload[];
  suggestedFollowups?: string[];
  executedActionIndexes?: number[];
  fallbackMode?: string | null;
  streaming?: boolean;
  feedbackChoice?: "up" | "down" | null;
  feedbackNote?: string | null;
  disabled?: boolean;
  onRunSuggestedAction: (index: number) => void;
  onSelectFollowup?: (prompt: string) => void;
  onFeedback: (helpful: boolean) => void;
};

export function ConsultationExtras({
  sources,
  suggestedActions,
  suggestedFollowups,
  executedActionIndexes,
  fallbackMode,
  streaming,
  feedbackChoice,
  feedbackNote,
  disabled,
  onRunSuggestedAction,
  onSelectFollowup,
  onFeedback,
}: ConsultationExtrasProps) {
  const reduced = useReducedMotion();

  // Staged reveal: only appear cleanly beneath the bubble once streaming finishes
  if (streaming) {
    return null;
  }

  const hasSources = Boolean(sources && sources.length > 0);
  const hasActions = Boolean(suggestedActions && suggestedActions.length > 0);
  const hasFollowups = Boolean(
    suggestedFollowups && suggestedFollowups.length > 0 && onSelectFollowup,
  );
  const showFeedback = fallbackMode !== "local_guard";

  if (!hasSources && !hasActions && !hasFollowups && !showFeedback) {
    return null;
  }

  const executedSet = new Set(executedActionIndexes ?? []);

  return (
    <motion.div
      data-testid="assistant-consultation-extras"
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="mt-2.5 space-y-2.5"
    >
      {hasSources ? (
        <div
          className="flex flex-wrap items-center gap-1.5"
          aria-label="Sumber referensi RAG"
        >
          <BookOpen className="size-3.5 shrink-0 text-action" aria-hidden="true" />
          {sources!.slice(0, 3).map((src) => (
            <span
              key={src.chunk_id}
              title={src.doc_title}
              className="rounded-pill border border-line bg-white px-2.5 py-0.5 text-xs font-medium text-navy"
            >
              {src.section_title}
            </span>
          ))}
        </div>
      ) : null}

      {hasActions ? (
        <div className="space-y-1.5" aria-label="Aksi siap dijalankan">
          {suggestedActions!.map((action, idx) => {
            const ran = executedSet.has(idx);
            return (
              <div
                key={`${action.intent}-${idx}`}
                data-testid={`suggested-action-${action.intent}`}
                className="flex flex-col gap-2 rounded-xl border border-line bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-navy">
                      {action.label}
                    </span>
                    {action.safety_level === "write_undoable" ? (
                      <span className="rounded-pill border border-line bg-cloud px-2 py-0.5 text-xs text-ink-muted">
                        Bisa diurungkan
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    {action.description}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={disabled || ran}
                  onClick={() => onRunSuggestedAction(idx)}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-pill bg-action px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-55"
                >
                  {ran ? (
                    <>
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      <span>Sudah dijalankan</span>
                    </>
                  ) : (
                    <>
                      {action.target_route ? (
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="size-3.5" aria-hidden="true" />
                      )}
                      <span>Jalankan</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {hasFollowups ? (
        <div
          data-testid="assistant-suggested-followups"
          aria-label="Pertanyaan lanjutan"
          className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap"
        >
          {suggestedFollowups!.slice(0, 2).map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={disabled}
              onClick={() => onSelectFollowup?.(prompt)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line-strong bg-white px-3 py-2 text-left text-xs font-medium text-navy transition-colors hover:border-action hover:text-action disabled:opacity-50"
            >
              <CornerDownRight
                className="size-3.5 shrink-0 text-action"
                aria-hidden="true"
              />
              <span>{prompt}</span>
            </button>
          ))}
        </div>
      ) : null}

      {showFeedback ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <span className="text-xs text-ink-muted">
            {feedbackNote ?? "Obrolan ini ngebantu?"}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={Boolean(feedbackChoice)}
              aria-label="Jawaban membantu"
              aria-pressed={feedbackChoice === "up"}
              data-testid="assistant-feedback-up"
              onClick={() => onFeedback(true)}
              className={`inline-flex size-11 items-center justify-center rounded-full border transition-colors ${
                feedbackChoice === "up"
                  ? "border-ok bg-ok-bg text-ok"
                  : "border-line bg-white text-ink-muted hover:border-navy hover:text-navy"
              } disabled:opacity-75`}
            >
              <ThumbsUp className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={Boolean(feedbackChoice)}
              aria-label="Jawaban kurang membantu"
              aria-pressed={feedbackChoice === "down"}
              data-testid="assistant-feedback-down"
              onClick={() => onFeedback(false)}
              className={`inline-flex size-11 items-center justify-center rounded-full border transition-colors ${
                feedbackChoice === "down"
                  ? "border-danger bg-danger-bg text-danger"
                  : "border-line bg-white text-ink-muted hover:border-navy hover:text-navy"
              } disabled:opacity-75`}
            >
              <ThumbsDown className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </motion.div>
  );
}

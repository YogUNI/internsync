"use client";

import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Play,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  WifiOff,
} from "lucide-react";
import { useEffect, useState } from "react";

import type {
  AssistantRagSource,
  AssistantSuggestedActionPayload,
} from "@/lib/api/assistant";
import { formatThinkingDurationId } from "@/lib/assistant/history-store";

type ThinkingStatusProps = {
  streaming?: boolean;
  thinkingStartedAt?: number;
  thinkingDurationMs?: number;
};

export function ThinkingStatus({
  streaming,
  thinkingStartedAt,
  thinkingDurationMs,
}: ThinkingStatusProps) {
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    if (!streaming || !thinkingStartedAt) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 150);
    return () => window.clearInterval(timer);
  }, [streaming, thinkingStartedAt]);

  if (streaming) {
    const elapsedMs =
      thinkingStartedAt && nowMs > 0 ? Math.max(100, nowMs - thinkingStartedAt) : null;
    return (
      <div
        data-testid="assistant-thinking-status"
        className="mb-2 inline-flex items-center gap-2.5 rounded-pill border border-sky/40 bg-sky-soft/35 px-3 py-1.5 text-xs font-medium"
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
        <span className="assistant-liquid-text">
          Sedang berpikir...
          {elapsedMs !== null ? ` · ${formatThinkingDurationId(elapsedMs)}` : ""}
        </span>
      </div>
    );
  }

  if (typeof thinkingDurationMs === "number" && thinkingDurationMs > 0) {
    return (
      <div
        data-testid="assistant-thinking-status"
        className="mb-2 inline-flex items-center gap-1.5 text-xs text-ink-muted"
      >
        <Sparkles className="size-3.5 shrink-0 text-action/80" aria-hidden="true" />
        <span>Berpikir selama {formatThinkingDurationId(thinkingDurationMs)}</span>
      </div>
    );
  }

  return null;
}

type ConsultationExtrasProps = {
  sources?: AssistantRagSource[];
  suggestedActions?: AssistantSuggestedActionPayload[];
  executedActionIndexes?: number[];
  fallbackMode?: string | null;
  usedLlm?: boolean;
  streaming?: boolean;
  feedbackChoice?: "up" | "down" | null;
  feedbackNote?: string | null;
  disabled?: boolean;
  onRunSuggestedAction: (index: number) => void;
  onFeedback: (helpful: boolean) => void;
};

export function ConsultationExtras({
  sources,
  suggestedActions,
  executedActionIndexes,
  fallbackMode,
  usedLlm,
  streaming,
  feedbackChoice,
  feedbackNote,
  disabled,
  onRunSuggestedAction,
  onFeedback,
}: ConsultationExtrasProps) {
  const hasSources = Boolean(sources && sources.length > 0);
  const hasActions = Boolean(suggestedActions && suggestedActions.length > 0);
  const showLocalIndicator =
    !streaming &&
    usedLlm === false &&
    Boolean(fallbackMode) &&
    fallbackMode !== "local_guard" &&
    fallbackMode !== "local_action";
  const showFeedback = !streaming && fallbackMode !== "local_guard";

  if (!hasSources && !hasActions && !showLocalIndicator && !showFeedback) {
    return null;
  }

  const executedSet = new Set(executedActionIndexes ?? []);

  return (
    <div className="mt-3 space-y-2.5">
      {showLocalIndicator ? (
        <div
          className="inline-flex items-center gap-1.5 rounded-pill border border-line-strong bg-cloud px-2.5 py-1 text-xs font-medium text-ink-muted"
          data-testid="assistant-local-mode-badge"
        >
          <WifiOff className="size-3.5 shrink-0 text-navy" aria-hidden="true" />
          <span>Mode referensi lokal</span>
        </div>
      ) : null}

      {hasSources ? (
        <div className="space-y-1.5" aria-label="Sumber referensi RAG">
          <p className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <BookOpen className="size-3.5 shrink-0 text-action" aria-hidden="true" />
            <span>Referensi INTERNSYNC</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {sources!.slice(0, 3).map((src) => (
              <span
                key={src.chunk_id}
                title={src.doc_title}
                className="rounded-pill border border-sky/45 bg-sky-soft/55 px-2.5 py-1 text-xs font-medium text-navy"
              >
                {src.section_title}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {hasActions ? (
        <div className="space-y-2" aria-label="Aksi siap dijalankan">
          <p className="text-xs font-semibold text-navy">
            Mau langsung aku bantu jalankan?
          </p>
          <div className="space-y-2">
            {suggestedActions!.map((action, idx) => {
              const ran = executedSet.has(idx);
              return (
                <div
                  key={`${action.intent}-${idx}`}
                  data-testid={`suggested-action-${action.intent}`}
                  className="flex flex-col gap-2 rounded-2xl border border-line-strong bg-cloud/60 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-navy">
                        {action.label}
                      </span>
                      {action.safety_level === "write_undoable" ? (
                        <span className="rounded-pill border border-line bg-white px-2 py-0.5 text-xs text-ink-muted">
                          Bisa diurungkan
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">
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
        </div>
      ) : null}

      {showFeedback ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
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
                  ? "border-ok bg-ok-soft text-ok"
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
                  ? "border-err bg-err-soft text-err"
                  : "border-line bg-white text-ink-muted hover:border-navy hover:text-navy"
              } disabled:opacity-75`}
            >
              <ThumbsDown className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { CheckCircle2, Send, ThumbsDown, ThumbsUp } from "lucide-react";
import { useState } from "react";

import { submitFeedback, type FeedbackTargetType } from "@/lib/api/client";
import { problemMessage } from "@/lib/api/problem";
import { cn } from "@/lib/utils";

export function FeedbackPrompt({
  targetType,
  targetId,
  token,
  heading = "Apakah hasil ini membantu?",
}: {
  targetType: FeedbackTargetType;
  targetId: string;
  token: string | null;
  heading?: string;
}) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token) return null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (choice === null || !token || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await submitFeedback(
        {
          target_type: targetType,
          target_id: targetId,
          helpful: choice,
          note: note.trim() || undefined,
        },
        token,
      );
      setSaved(true);
    } catch (err) {
      setError(problemMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (saved) {
    return (
      <div
        role="status"
        data-testid="feedback-saved"
        className="flex items-center gap-2.5 rounded-lg border border-ok/30 bg-ok-bg px-4 py-3 font-body text-sm font-medium text-ok"
      >
        <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
        Terima kasih! Masukanmu membantu kami meningkatkan kualitas INTERNSYNC.
      </div>
    );
  }

  return (
    <section
      aria-label="Masukan pengguna"
      className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-head text-sm text-navy">{heading}</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label={heading}>
          <button
            type="button"
            aria-pressed={choice === true}
            onClick={() => setChoice(true)}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-sm border px-3.5 font-body text-xs font-semibold transition-colors",
              choice === true
                ? "border-navy bg-navy text-white"
                : "border-line bg-white text-navy hover:bg-cloud",
            )}
          >
            <ThumbsUp className="size-3.5" aria-hidden="true" />
            Ya, membantu
          </button>
          <button
            type="button"
            aria-pressed={choice === false}
            onClick={() => setChoice(false)}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-sm border px-3.5 font-body text-xs font-semibold transition-colors",
              choice === false
                ? "border-navy bg-navy text-white"
                : "border-line bg-white text-navy hover:bg-cloud",
            )}
          >
            <ThumbsDown className="size-3.5" aria-hidden="true" />
            Perlu perbaikan
          </button>
        </div>
      </div>

      {choice !== null ? (
        <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
          <label htmlFor={`feedback-note-${targetId}`} className="sr-only">
            Catatan tambahan (opsional)
          </label>
          <textarea
            id={`feedback-note-${targetId}`}
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Catatan singkat (opsional): bagian mana yang kurang tepat atau paling berguna?"
            className="w-full rounded-sm border border-line bg-cloud/35 px-3 py-2 font-body text-sm text-navy placeholder:text-ink-muted focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
          />
          {error ? (
            <p role="alert" className="font-body text-xs text-danger">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-sm bg-action px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-50"
            >
              <Send className="size-3.5" aria-hidden="true" />
              {submitting ? "Mengirim…" : "Kirim masukan"}
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}

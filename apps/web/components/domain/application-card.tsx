"use client";

import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  GripVertical,
  MoveRight,
  StickyNote,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import {
  statusLabel,
  type ApplicationStatus,
} from "@/lib/applications/status";
import { daysBetween, parseISODate } from "@/lib/plan/view";
import { cn } from "@/lib/utils";

export type BoardCard = {
  id: string;
  postingId: string;
  title: string;
  company: string | null;
  deadline: string | null;
  notes?: string | null;
  workMode?: string | null;
  durationMonths?: number | null;
  location?: string | null;
  eligibilityOverall?: string | null;
  skillScore?: number | null;
  hasSkillCriteria?: boolean;
  status: ApplicationStatus;
  done: number;
  total: number;
};

export function deadlineNote(
  deadline: string | null,
  today: Date,
): {
  text: string;
  warn: boolean;
} {
  const due = parseISODate(deadline);
  if (!due) return { text: "Tanpa tenggat", warn: false };
  const days = daysBetween(today, due);
  if (days < 0) return { text: `Lewat ${Math.abs(days)} hari`, warn: true };
  if (days === 0) return { text: "Tenggat hari ini", warn: true };
  if (days <= 3) return { text: `${days} hari lagi`, warn: true };
  return { text: `${days} hari lagi`, warn: false };
}

export function ApplicationCard({
  card,
  moves,
  onMove,
  onDelete,
  compareMode = false,
  compareSelected = false,
  onToggleCompare,
  timeline = false,
  dragHandleProps,
}: {
  card: BoardCard;
  moves: ApplicationStatus[];
  onMove: (to: ApplicationStatus) => void;
  onDelete?: () => void;
  compareMode?: boolean;
  compareSelected?: boolean;
  onToggleCompare?: () => void;
  timeline?: boolean;
  dragHandleProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  const [open, setOpen] = useState(false);
  const today = useMemo(() => new Date(), []);
  const percent = card.total ? Math.round((card.done / card.total) * 100) : 0;
  const due = useMemo(
    () => deadlineNote(card.deadline, today),
    [card.deadline, today],
  );

  return (
    <article
      data-testid="board-card"
      data-status={card.status}
      className={cn(
        "flex flex-col gap-3 rounded-2xl border bg-white p-3.5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-float",
        compareSelected
          ? "border-action ring-2 ring-action/25"
          : "border-line hover:border-line-strong",
      )}
    >
      {compareMode && onToggleCompare ? (
        <button
          type="button"
          aria-pressed={compareSelected}
          aria-label={
            compareSelected
              ? `Batalkan pilihan ${card.title}`
              : `Pilih ${card.title} untuk dibandingkan`
          }
          onClick={onToggleCompare}
          className={cn(
            "inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-pill border px-3 font-body text-xs font-semibold transition-colors",
            compareSelected
              ? "border-navy bg-navy text-white"
              : "border-line bg-cloud/60 text-navy hover:border-action hover:bg-cloud",
          )}
        >
          {compareSelected ? (
            <Check className="size-3.5 shrink-0" aria-hidden="true" />
          ) : null}
          <span>{compareSelected ? "Dipilih" : "Pilih"}</span>
        </button>
      ) : null}
      <div className="flex items-start gap-1">
        {timeline ? (
          <button
            type="button"
            data-drag-handle="true"
            aria-label={`Seret kartu ${card.title}, status ${statusLabel(card.status)}`}
            className="-ml-1.5 inline-flex min-h-11 w-6 shrink-0 cursor-grab items-start justify-center rounded-sm pt-0.5 text-line-strong transition-colors hover:text-navy active:cursor-grabbing"
            {...dragHandleProps}
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="line-clamp-2 font-head text-sm font-semibold leading-snug text-navy">
            {card.title}
          </h3>
          <p className="truncate font-body text-xs text-ink-muted">
            {card.company ?? "Organisasi tidak disebutkan"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 font-body text-xs">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5",
            due.warn
              ? "bg-warn-bg font-semibold text-warn"
              : "bg-cloud text-ink-muted",
          )}
        >
          {due.warn ? (
            <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
          ) : (
            <Clock className="size-3 shrink-0" aria-hidden="true" />
          )}
          {due.text}
        </span>
        {!timeline ? (
          <span className="rounded-pill border border-line bg-white px-2.5 py-0.5 text-ink-muted">
            {statusLabel(card.status)}
          </span>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between font-body text-xs text-ink-muted">
          <span>
            {card.total === 0
              ? "Belum ada tugas"
              : `${card.done} dari ${card.total} tugas`}
          </span>
          <span className="font-mono font-medium text-navy">{percent}%</span>
        </div>
        <Progress value={percent} aria-label={`Progres ${card.title}`} />
      </div>

      {card.notes?.trim() ? (
        <p
          data-testid="board-card-notes"
          className="flex items-start gap-1.5 rounded-xl bg-cloud/70 px-2.5 py-1.5 font-body text-xs text-ink-muted"
          title={card.notes.trim()}
        >
          <StickyNote
            className="mt-0.5 size-3.5 shrink-0 text-action"
            aria-hidden="true"
          />
          <span className="line-clamp-1">{card.notes.trim()}</span>
        </p>
      ) : null}

      <div className="flex flex-col gap-1.5 pt-0.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
          disabled={moves.length === 0}
          className="w-full justify-center rounded-pill px-3 text-xs"
        >
          <MoveRight className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Pindahkan ke…</span>
        </Button>
        <div className="grid grid-cols-2 gap-1 border-t border-line/70 pt-1">
          <Link
            href={`/kelayakan/${card.postingId}`}
            className="inline-flex min-h-11 items-center justify-center rounded-pill font-body text-xs font-medium text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
          >
            Kelayakan
          </Link>
          <Link
            href={`/peta/${card.postingId}`}
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-pill font-body text-xs font-semibold text-action transition-colors hover:bg-cloud"
          >
            Peta
            <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Hapus lamaran ${card.title}`}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-pill font-body text-xs font-medium text-ink-muted transition-colors hover:bg-danger-bg hover:text-danger"
          >
            <Trash2 className="size-3.5 shrink-0" aria-hidden="true" />
            Hapus lamaran
          </button>
        ) : null}
      </div>

      <p className="sr-only" aria-live="polite">
        Status sekarang: {statusLabel(card.status)}
      </p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Pindahkan “{card.title}”</DialogTitle>
            <DialogDescription>
              Status hanya bisa maju satu langkah. Kamu juga bisa menarik
              lamaran sebelum hasil keluar.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {moves.map((move) => (
              <Button
                key={move}
                type="button"
                variant={move === "withdrawn" ? "outline" : "primary"}
                className="rounded-pill"
                onClick={() => {
                  setOpen(false);
                  onMove(move);
                }}
              >
                {move === "withdrawn" ? "Tarik lamaran" : statusLabel(move)}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </article>
  );
}

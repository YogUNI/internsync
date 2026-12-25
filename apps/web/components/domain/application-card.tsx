"use client";

import { ArrowRight, GripVertical, MoveRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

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
import { cn } from "@/lib/utils";

export type BoardCard = {
  id: string;
  postingId: string;
  title: string;
  company: string | null;
  deadline: string | null;
  status: ApplicationStatus;
  done: number;
  total: number;
};

export function deadlineNote(deadline: string | null, today: Date): {
  text: string;
  warn: boolean;
} {
  if (!deadline) return { text: "Tanpa tenggat", warn: false };
  const due = new Date(deadline);
  if (Number.isNaN(due.getTime())) return { text: "Tanpa tenggat", warn: false };
  const days = Math.round(
    (new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) /
      86_400_000,
  );
  if (days < 0) return { text: `Lewat ${Math.abs(days)} hari`, warn: true };
  if (days === 0) return { text: "Tenggat hari ini", warn: true };
  if (days <= 3) return { text: `${days} hari lagi`, warn: true };
  return { text: `${days} hari lagi`, warn: false };
}

export function ApplicationCard({
  card,
  moves,
  onMove,
  timeline = false,
  dragHandleProps,
}: {
  card: BoardCard;
  moves: ApplicationStatus[];
  onMove: (to: ApplicationStatus) => void;
  timeline?: boolean;
  dragHandleProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  const [open, setOpen] = useState(false);
  const percent = card.total ? Math.round((card.done / card.total) * 100) : 0;
  const due = deadlineNote(card.deadline, new Date());

  return (
    <article
      data-testid="board-card"
      data-status={card.status}
      className="flex flex-col gap-2.5 rounded-md border border-line bg-white p-3 shadow-card transition-colors hover:border-line-strong"
    >
      <div className="flex items-start gap-1">
        {timeline ? (
          <button
            type="button"
            data-drag-handle="true"
            aria-label={`Seret kartu ${card.title}, status ${statusLabel(card.status)}`}
            className="-ml-1 inline-flex min-h-11 w-6 shrink-0 cursor-grab items-start justify-center rounded-sm pt-0.5 text-line-strong transition-colors hover:text-navy active:cursor-grabbing"
            {...dragHandleProps}
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="truncate font-head text-sm font-semibold text-navy">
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
            "rounded-pill px-2 py-0.5",
            due.warn
              ? "bg-warn-bg font-semibold text-warn"
              : "bg-cloud text-ink-muted",
          )}
        >
          {due.text}
        </span>
        <span className="rounded-pill border border-line bg-white px-2 py-0.5 text-ink-muted">
          {statusLabel(card.status)}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between font-body text-xs text-ink-muted">
          <span>
            {card.total === 0
              ? "Belum ada tugas"
              : `${card.done} dari ${card.total} tugas`}
          </span>
          <span className="font-mono">{percent}%</span>
        </div>
        <Progress value={percent} aria-label={`Progres ${card.title}`} />
      </div>

      <div className="flex flex-col gap-1 pt-0.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
          disabled={moves.length === 0}
          className="w-full justify-center px-2.5 text-xs"
        >
          <MoveRight className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Pindahkan ke…</span>
        </Button>
        <Link
          href={`/peta/${card.postingId}`}
          className="inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-sm font-body text-xs font-semibold text-action transition-colors hover:bg-cloud"
        >
          Peta persiapan
          <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
        </Link>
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

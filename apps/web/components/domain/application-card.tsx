"use client";

import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Check,
  Clock,
  FileSearch,
  GripVertical,
  Mic,
  MoreHorizontal,
  MoveRight,
  RotateCcw,
  StickyNote,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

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
  BOARD_COLUMNS,
  nextStage,
  statusLabel,
  withdrawActionLabel,
  type ApplicationStatus,
} from "@/lib/applications/status";
import { daysBetween, parseISODate } from "@/lib/plan/view";
import { cn } from "@/lib/utils";

export type BoardCard = {
  id: string;
  postingId: string;
  extractionId?: string | null;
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

function eligibilityPill(
  overall: string | null | undefined,
): { label: string; className: string } | null {
  switch (overall) {
    case "layak":
      return { label: "Memenuhi", className: "bg-ok-bg text-ok" };
    case "perlu_upaya":
    case "perlu_dicek":
    case "perlu_verifikasi":
      return { label: "Perlu dicek", className: "bg-warn-bg text-warn" };
    case "belum_layak":
      return { label: "Belum memenuhi", className: "bg-danger-bg text-danger" };
    default:
      return null;
  }
}

function shortWorkMode(mode: string | null | undefined): string | null {
  switch ((mode ?? "").toLowerCase()) {
    case "remote":
      return "Remote";
    case "hybrid":
      return "Hybrid";
    case "onsite":
      return "Onsite";
    default:
      return null;
  }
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
  const [stageDialogOpen, setStageDialogOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const today = useMemo(() => new Date(), []);
  const percent = card.total ? Math.round((card.done / card.total) * 100) : 0;
  const due = useMemo(
    () => deadlineNote(card.deadline, today),
    [card.deadline, today],
  );
  const eligBadge = useMemo(
    () => eligibilityPill(card.eligibilityOverall),
    [card.eligibilityOverall],
  );
  const workModeBadge = useMemo(
    () => shortWorkMode(card.workMode),
    [card.workMode],
  );

  const naturalNext = nextStage(card.status);
  const canStepForward =
    naturalNext !== null && moves.includes(naturalNext);
  const activeStageMoves = moves.filter((m) => m !== "withdrawn");
  const canWithdraw = moves.includes("withdrawn");
  const currentIdx = BOARD_COLUMNS.indexOf(card.status);
  const forwardMoves = activeStageMoves.filter((m) => {
    const idx = BOARD_COLUMNS.indexOf(m);
    return currentIdx < 0 || idx > currentIdx;
  });
  const backwardMoves = activeStageMoves.filter((m) => {
    const idx = BOARD_COLUMNS.indexOf(m);
    return currentIdx >= 0 && idx >= 0 && idx < currentIdx;
  });

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleEsc(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [menuOpen]);

  return (
    <article
      data-testid="board-card"
      data-status={card.status}
      className={cn(
        "relative flex flex-col gap-3 rounded-2xl border bg-white p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-float",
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

      {/* Header: drag handle + title/company + compact overflow menu */}
      <div className="flex items-start gap-1.5">
        {timeline ? (
          <button
            type="button"
            data-drag-handle="true"
            aria-label={`Seret kartu ${card.title}, status ${statusLabel(card.status)}`}
            className="-ml-1.5 inline-flex min-h-11 w-6 shrink-0 cursor-grab items-start justify-center rounded-sm pt-1 text-line-strong transition-colors hover:text-navy active:cursor-grabbing"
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
            {card.location ? ` · ${card.location}` : ""}
          </p>
        </div>

        <div ref={menuRef} className="relative -mt-1 -mr-1.5 shrink-0">
          <button
            type="button"
            aria-label={`Opsi lain untuk ${card.title}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            className="inline-flex size-11 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              aria-label={`Menu opsi ${card.title}`}
              className="absolute top-full right-0 z-40 mt-1 w-56 overflow-hidden rounded-2xl border border-line-strong bg-white p-1.5 shadow-float"
            >
              {card.extractionId ? (
                <Link
                  role="menuitem"
                  href={`/hasil/${card.extractionId}`}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 font-body text-xs font-medium text-navy transition-colors hover:bg-cloud"
                >
                  <FileSearch className="size-4 shrink-0 text-action" aria-hidden="true" />
                  Lihat lembar bedah
                </Link>
              ) : null}

              <Link
                role="menuitem"
                href={`/latihan?posting=${card.postingId}`}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 font-body text-xs font-medium text-navy transition-colors hover:bg-cloud"
              >
                <Mic className="size-4 shrink-0 text-action" aria-hidden="true" />
                Latihan wawancara
              </Link>

              {moves.length > 0 ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setStageDialogOpen(true);
                  }}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left font-body text-xs font-medium text-navy transition-colors hover:bg-cloud"
                >
                  <MoveRight className="size-4 shrink-0 text-action" aria-hidden="true" />
                  Pindahkan tahap lain…
                </button>
              ) : null}

              {canWithdraw ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onMove("withdrawn");
                  }}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left font-body text-xs font-medium text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
                >
                  <Archive className="size-4 shrink-0" aria-hidden="true" />
                  {withdrawActionLabel(card.status)}
                </button>
              ) : null}

              {onDelete ? (
                <>
                  <div className="my-1 border-t border-line" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete();
                    }}
                    aria-label={`Hapus lamaran ${card.title}`}
                    className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left font-body text-xs font-semibold text-danger transition-colors hover:bg-danger-bg"
                  >
                    <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                    Hapus lamaran
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Metadata pills: deadline + eligibility + work mode (+ status when not in kanban columns) */}
      <div className="flex flex-wrap items-center gap-1.5 font-body text-xs">
        <span
          className={cn(
            "inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2.5 py-0.5",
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

        {eligBadge ? (
          <span
            className={cn(
              "inline-flex items-center whitespace-nowrap rounded-pill px-2.5 py-0.5 font-semibold",
              eligBadge.className,
            )}
          >
            {eligBadge.label}
          </span>
        ) : null}

        {workModeBadge ? (
          <span className="inline-flex items-center whitespace-nowrap rounded-pill border border-line bg-white px-2.5 py-0.5 text-ink-muted">
            {workModeBadge}
          </span>
        ) : null}

        {!timeline ? (
          <span className="inline-flex items-center whitespace-nowrap rounded-pill border border-navy/15 bg-navy/5 px-2.5 py-0.5 font-semibold text-navy">
            {statusLabel(card.status)}
          </span>
        ) : null}
      </div>

      {/* Task progress */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between font-body text-xs text-ink-muted">
          <span>
            {card.total === 0
              ? "Belum ada tugas"
              : `${card.done} dari ${card.total} tugas`}
          </span>
          <span className="font-mono font-medium tabular-nums text-navy">
            {percent}%
          </span>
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

      {/* Actions: 1-click stage progression + stage picker + equal Kelayakan & Peta links */}
      <div className="flex flex-col gap-2 pt-0.5">
        {canStepForward && naturalNext ? (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant={card.status === "withdrawn" ? "outline" : "primary"}
              size="sm"
              onClick={() => onMove(naturalNext)}
              className="min-h-11 flex-1 justify-center rounded-pill px-3 text-xs"
            >
              {card.status === "withdrawn" ? (
                <>
                  <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Pulihkan ke Tersimpan</span>
                </>
              ) : (
                <>
                  <span className="truncate">
                    Lanjut: {statusLabel(naturalNext)}
                  </span>
                  <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                </>
              )}
            </Button>

            {moves.length > 1 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Pindahkan ke tahap lain untuk ${card.title}`}
                title="Pilih tahap lain"
                onClick={() => setStageDialogOpen(true)}
                className="min-h-11 shrink-0 rounded-pill px-3 text-xs"
              >
                <MoveRight className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Tahap</span>
              </Button>
            ) : null}
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setStageDialogOpen(true)}
            disabled={moves.length === 0}
            className="min-h-11 w-full justify-center rounded-pill px-3 text-xs"
          >
            <MoveRight className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Pindahkan ke…</span>
          </Button>
        )}

        <div className="grid grid-cols-2 gap-1.5 border-t border-line/70 pt-2">
          <Link
            href={`/kelayakan/${card.postingId}`}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-cloud/45 px-2.5 font-body text-xs font-semibold text-navy transition-colors hover:border-action/50 hover:bg-cloud"
          >
            Kelayakan
          </Link>
          <Link
            href={`/peta/${card.postingId}`}
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-action/25 bg-cloud px-2.5 font-body text-xs font-semibold text-action transition-colors hover:bg-action hover:text-white"
          >
            Peta
            <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        Status sekarang: {statusLabel(card.status)}
      </p>

      <Dialog open={stageDialogOpen} onOpenChange={setStageDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-head text-navy">
              Ubah tahap “{card.title}”
            </DialogTitle>
            <DialogDescription>
              Tahap sekarang: <strong>{statusLabel(card.status)}</strong>. Kamu
              bisa langsung maju ke tahap yang sesuai atau mengoreksi ke tahap
              sebelumnya.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3">
            {forwardMoves.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <p className="font-mono text-xs text-ink-muted">
                  {card.status === "withdrawn"
                    ? "Pulihkan ke papan aktif"
                    : "Maju ke tahap berikutnya"}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {forwardMoves.map((move) => (
                    <Button
                      key={move}
                      type="button"
                      variant={move === naturalNext ? "primary" : "outline"}
                      className="min-h-11 rounded-pill text-xs"
                      onClick={() => {
                        setStageDialogOpen(false);
                        onMove(move);
                      }}
                    >
                      {statusLabel(move)}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}

            {backwardMoves.length > 0 ? (
              <div className="flex flex-col gap-1.5 border-t border-line pt-3">
                <p className="font-mono text-xs text-ink-muted">
                  Koreksi ke tahap sebelumnya
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {backwardMoves.map((move) => (
                    <Button
                      key={move}
                      type="button"
                      variant="outline"
                      className="min-h-11 rounded-pill text-xs"
                      onClick={() => {
                        setStageDialogOpen(false);
                        onMove(move);
                      }}
                    >
                      {statusLabel(move)}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}

            {canWithdraw ? (
              <div className="flex flex-col gap-1.5 border-t border-line pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11 w-full rounded-pill text-xs text-ink-muted hover:bg-cloud hover:text-navy"
                  onClick={() => {
                    setStageDialogOpen(false);
                    onMove("withdrawn");
                  }}
                >
                  <Archive className="size-3.5" aria-hidden="true" />
                  {withdrawActionLabel(card.status)}
                </Button>
                <p className="text-center font-body text-xs text-ink-muted">
                  Kartu dipindah ke bagian arsip di bawah dan tetap bisa
                  dipulihkan kapan saja.
                </p>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </article>
  );
}

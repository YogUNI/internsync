"use client";

import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  ApplicationCard,
  type BoardCard,
} from "@/components/domain/application-card";
import {
  allowedMoves,
  BOARD_COLUMNS,
  statusLabel,
  type ApplicationStatus,
} from "@/lib/applications/status";
import { cn } from "@/lib/utils";

const COLUMN_ACCENT: Record<ApplicationStatus, string> = {
  saved: "bg-line-strong",
  preparing: "bg-sky",
  ready: "bg-blue",
  applied: "bg-action",
  interview: "bg-warn",
  result: "bg-ok",
  withdrawn: "bg-line-strong",
};

function DraggableCard({
  card,
  onMove,
  onDelete,
  compareMode,
  compareSelected,
  onToggleCompare,
  onDragStart,
}: {
  card: BoardCard;
  onMove: (to: ApplicationStatus) => void;
  onDelete?: () => void;
  compareMode?: boolean;
  compareSelected?: boolean;
  onToggleCompare?: () => void;
  onDragStart: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: card.id,
    });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={cn(
        "touch-manipulation transition-opacity",
        isDragging && "opacity-45",
      )}
      data-app-id={card.id}
      onPointerDownCapture={() => onDragStart(card.id)}
    >
      <ApplicationCard
        card={card}
        moves={allowedMoves(card.status)}
        onMove={onMove}
        onDelete={onDelete}
        compareMode={compareMode}
        compareSelected={compareSelected}
        onToggleCompare={onToggleCompare}
        timeline
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

function Column({
  index,
  status,
  cards,
  onMove,
  onDelete,
  compareMode,
  compareIds,
  onToggleCompare,
  onDragStart,
}: {
  index: number;
  status: ApplicationStatus;
  cards: BoardCard[];
  onMove: (id: string, to: ApplicationStatus) => void;
  onDelete?: (card: BoardCard) => void;
  compareMode?: boolean;
  compareIds?: string[];
  onToggleCompare?: (id: string) => void;
  onDragStart: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const stageNum = `0${index + 1}`;

  return (
    <div
      ref={setNodeRef}
      data-testid="board-column"
      data-status={status}
      data-over={isOver ? "true" : "false"}
      className={cn(
        "flex min-h-72 w-[280px] shrink-0 snap-start flex-col overflow-hidden rounded-[22px] border bg-white/85 transition-all duration-200",
        isOver
          ? "border-action bg-cloud/90 ring-2 ring-action/20"
          : "border-line hover:border-line-strong/80",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("h-1.5 w-full", COLUMN_ACCENT[status])}
      />
      <div className="flex flex-1 flex-col gap-3 p-3.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="font-mono text-xs text-ink-muted">{stageNum}</span>
            <h2 className="truncate font-head text-sm font-bold text-navy">
              {statusLabel(status)}
            </h2>
          </div>
          <span
            className={cn(
              "inline-flex min-w-6 items-center justify-center rounded-pill px-2 py-0.5 font-mono text-xs font-semibold tabular-nums",
              cards.length > 0
                ? "bg-navy text-white"
                : "bg-cloud text-ink-muted",
            )}
          >
            {cards.length}
          </span>
        </div>

        <div className="flex flex-1 flex-col gap-3">
          {cards.map((card) => (
            <DraggableCard
              key={card.id}
              card={card}
              onMove={(to) => onMove(card.id, to)}
              onDelete={onDelete ? () => onDelete(card) : undefined}
              compareMode={compareMode}
              compareSelected={Boolean(compareIds?.includes(card.id))}
              onToggleCompare={
                onToggleCompare ? () => onToggleCompare(card.id) : undefined
              }
              onDragStart={onDragStart}
            />
          ))}
          {cards.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong/75 bg-white/60 px-4 py-10 text-center">
              <span
                aria-hidden="true"
                className={cn(
                  "mb-2 size-2 rounded-full opacity-65",
                  COLUMN_ACCENT[status],
                )}
              />
              <p className="font-body text-xs leading-relaxed text-ink-muted">
                Belum ada lamaran di tahap ini.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function KanbanBoard({
  cards,
  onMove,
  onDelete,
  compareMode = false,
  compareIds = [],
  onToggleCompare,
}: {
  cards: BoardCard[];
  onMove: (id: string, to: ApplicationStatus, from: ApplicationStatus) => void;
  onDelete?: (card: BoardCard) => void;
  compareMode?: boolean;
  compareIds?: string[];
  onToggleCompare?: (id: string) => void;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const activeCard = cards.find((card) => card.id === activeId) ?? null;

  const syncScrollState = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    setCanScrollLeft(rail.scrollLeft > 4);
    setCanScrollRight(rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4);
  }, []);

  useEffect(() => {
    syncScrollState();
    window.addEventListener("resize", syncScrollState);
    return () => window.removeEventListener("resize", syncScrollState);
  }, [syncScrollState, cards.length]);

  function scrollRail(direction: "left" | "right") {
    const rail = railRef.current;
    if (!rail) return;
    const delta = direction === "left" ? -300 : 300;
    if (typeof rail.scrollBy === "function") {
      rail.scrollBy({ left: delta, behavior: "smooth" });
    } else {
      rail.scrollLeft += delta;
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const to = event.over?.id as ApplicationStatus | undefined;
    const card = cards.find((item) => item.id === event.active.id);
    if (!to || !card) return;
    onMove(card.id, to, card.status);
  }

  return (
    <DndContext
      id="papan-lamaran-dnd"
      sensors={sensors}
      onDragStart={(event: DragStartEvent) =>
        setActiveId(String(event.active.id))
      }
      onDragCancel={() => setActiveId(null)}
      onDragEnd={handleDragEnd}
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <p className="font-body text-xs text-ink-muted">
            Geser ke kanan untuk melihat seluruh 6 tahap dari{" "}
            <span className="font-medium text-navy">Tersimpan</span> hingga{" "}
            <span className="font-medium text-navy">Hasil</span>.
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Geser papan ke kiri"
              disabled={!canScrollLeft}
              onClick={() => scrollRail("left")}
              className="inline-flex size-11 items-center justify-center rounded-pill border border-line bg-white text-navy transition-colors hover:border-line-strong hover:bg-cloud disabled:opacity-40"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Geser papan ke kanan"
              disabled={!canScrollRight}
              onClick={() => scrollRail("right")}
              className="inline-flex size-11 items-center justify-center rounded-pill border border-line bg-white text-navy transition-colors hover:border-line-strong hover:bg-cloud disabled:opacity-40"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          ref={railRef}
          onScroll={syncScrollState}
          className="flex snap-x snap-proximity gap-3.5 overflow-x-auto pb-3"
          data-testid="kanban-board"
        >
          {BOARD_COLUMNS.map((status, index) => (
            <Column
              key={status}
              index={index}
              status={status}
              cards={cards.filter((card) => card.status === status)}
              onMove={(id, to) => {
                const card = cards.find((item) => item.id === id);
                if (!card) return;
                onMove(id, to, card.status);
              }}
              onDelete={onDelete}
              compareMode={compareMode}
              compareIds={compareIds}
              onToggleCompare={onToggleCompare}
              onDragStart={setActiveId}
            />
          ))}
        </div>
      </div>

      <DragOverlay>
        {activeCard ? (
          <div className="w-[280px] rotate-[1.5deg] shadow-float">
            <ApplicationCard
              card={activeCard}
              moves={[]}
              onMove={() => undefined}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

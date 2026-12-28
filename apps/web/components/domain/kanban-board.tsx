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
import { useState } from "react";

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
        "flex min-h-64 flex-col overflow-hidden rounded-[22px] border bg-white/75 transition-all duration-200",
        isOver
          ? "border-action bg-cloud/90 ring-2 ring-action/20"
          : "border-line hover:border-line-strong/80",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("h-1.5 w-full", COLUMN_ACCENT[status])}
      />
      <div className="flex flex-1 flex-col gap-3 p-3">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="font-mono text-xs text-ink-muted">{stageNum}</span>
            <h2 className="truncate font-head text-xs font-bold tracking-wide text-navy">
              {statusLabel(status)}
            </h2>
          </div>
          <span
            className={cn(
              "inline-flex min-w-6 items-center justify-center rounded-pill px-2 py-0.5 font-mono text-xs font-semibold",
              cards.length > 0
                ? "bg-navy text-white"
                : "bg-cloud text-ink-muted",
            )}
          >
            {cards.length}
          </span>
        </div>

        <div className="flex flex-1 flex-col gap-2.5">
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
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong/75 bg-white/50 px-3 py-10 text-center">
              <span
                aria-hidden="true"
                className={cn("mb-2 size-2 rounded-full opacity-60", COLUMN_ACCENT[status])}
              />
              <p className="font-body text-xs leading-relaxed text-ink-muted">
                Belum ada lamaran di sini.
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
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const activeCard = cards.find((card) => card.id === activeId) ?? null;

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const to = event.over?.id as ApplicationStatus | undefined;
    const card = cards.find((item) => item.id === event.active.id);
    if (!to || !card) return;
    onMove(card.id, to, card.status);
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(event: DragStartEvent) =>
        setActiveId(String(event.active.id))
      }
      onDragCancel={() => setActiveId(null)}
      onDragEnd={handleDragEnd}
    >
      <div
        className="grid grid-cols-1 gap-3.5 pb-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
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
      <DragOverlay>
        {activeCard ? (
          <div className="w-64 rotate-[1.5deg] shadow-float">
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

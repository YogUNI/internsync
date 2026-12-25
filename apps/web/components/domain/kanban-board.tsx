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
  onDragStart,
}: {
  card: BoardCard;
  onMove: (to: ApplicationStatus) => void;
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
      className={cn("touch-manipulation", isDragging && "opacity-60")}
      data-app-id={card.id}
      onPointerDownCapture={() => onDragStart(card.id)}
    >
      <ApplicationCard
        card={card}
        moves={allowedMoves(card.status)}
        onMove={onMove}
        timeline
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

function Column({
  status,
  cards,
  onMove,
  onDragStart,
}: {
  status: ApplicationStatus;
  cards: BoardCard[];
  onMove: (id: string, to: ApplicationStatus) => void;
  onDragStart: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      data-testid="board-column"
      data-status={status}
      data-over={isOver ? "true" : "false"}
      className={cn(
        "flex min-h-56 flex-col overflow-hidden rounded-lg border border-line bg-white/65 transition-colors",
        isOver && "border-blue bg-sky/20",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("h-1 w-full", COLUMN_ACCENT[status])}
      />
      <div className="flex flex-1 flex-col gap-2.5 p-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="font-head text-xs font-semibold tracking-wide text-navy">
            {statusLabel(status)}
          </h2>
          <span className="rounded-pill bg-cloud px-2 py-0.5 font-mono text-xs font-semibold text-navy">
            {cards.length}
          </span>
        </div>

        <div className="flex flex-1 flex-col gap-2.5">
          {cards.map((card) => (
            <DraggableCard
              key={card.id}
              card={card}
              onMove={(to) => onMove(card.id, to)}
              onDragStart={onDragStart}
            />
          ))}
          {cards.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-line-strong/80 px-2 py-8 text-center">
              <p className="font-body text-xs text-ink-muted">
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
}: {
  cards: BoardCard[];
  onMove: (id: string, to: ApplicationStatus, from: ApplicationStatus) => void;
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
        className="grid grid-cols-1 gap-3 pb-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
        data-testid="kanban-board"
      >
        {BOARD_COLUMNS.map((status) => (
          <Column
            key={status}
            status={status}
            cards={cards.filter((card) => card.status === status)}
            onMove={(id, to) => {
              const card = cards.find((item) => item.id === id);
              if (!card) return;
              onMove(id, to, card.status);
            }}
            onDragStart={setActiveId}
          />
        ))}
      </div>
      <DragOverlay>
        {activeCard ? (
          <div className="w-64">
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

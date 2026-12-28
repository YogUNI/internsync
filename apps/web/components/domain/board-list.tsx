"use client";

import { motion, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";

import {
  ApplicationCard,
  type BoardCard,
} from "@/components/domain/application-card";
import {
  allowedMoves,
  APPLICATION_STATUSES,
  statusLabel,
  type ApplicationStatus,
} from "@/lib/applications/status";
import { cn } from "@/lib/utils";

export function BoardList({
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
  const [filter, setFilter] = useState<ApplicationStatus | "all">("all");
  const reduced = useReducedMotion();

  const statuses = useMemo(() => {
    const present = new Set(cards.map((card) => card.status));
    return APPLICATION_STATUSES.filter((status) => present.has(status));
  }, [cards]);

  const activeFilter =
    filter === "all" || statuses.includes(filter) ? filter : "all";

  const visible =
    activeFilter === "all"
      ? cards
      : cards.filter((card) => card.status === activeFilter);

  const springTransition = reduced
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 34 };

  const filterItems: { key: ApplicationStatus | "all"; label: string }[] = [
    { key: "all", label: `Semua (${cards.length})` },
    ...statuses.map((status) => ({
      key: status,
      label: `${statusLabel(status)} (${cards.filter((card) => card.status === status).length})`,
    })),
  ];

  return (
    <div className="flex flex-col gap-3.5" data-testid="board-list">
      <div
        className="flex gap-1.5 overflow-x-auto rounded-2xl border border-line bg-white/95 p-1.5 shadow-card"
        role="group"
        aria-label="Saring status"
      >
        {filterItems.map((item) => {
          const selected = activeFilter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              aria-pressed={selected}
              className={cn(
                "relative min-h-11 shrink-0 rounded-pill px-3.5 font-body text-xs font-semibold transition-colors",
                selected ? "text-white" : "text-ink-muted hover:text-navy",
              )}
            >
              {selected ? (
                <motion.span
                  layoutId="board-list-active-pill"
                  transition={springTransition}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-pill bg-navy shadow-card"
                />
              ) : null}
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong bg-white p-5 text-center font-body text-sm text-ink-muted">
          Belum ada lamaran di status ini.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((card) => (
            <li key={card.id}>
              <ApplicationCard
                card={card}
                moves={allowedMoves(card.status)}
                onMove={(to) => onMove(card.id, to, card.status)}
                onDelete={onDelete ? () => onDelete(card) : undefined}
                compareMode={compareMode}
                compareSelected={compareIds.includes(card.id)}
                onToggleCompare={
                  onToggleCompare ? () => onToggleCompare(card.id) : undefined
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

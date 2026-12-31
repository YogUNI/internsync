"use client";

import { motion, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";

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

export function BoardList({
  cards,
  onMove,
  onDelete,
  compareMode = false,
  compareIds = [],
  onToggleCompare,
  gridLayout = false,
}: {
  cards: BoardCard[];
  onMove: (id: string, to: ApplicationStatus, from: ApplicationStatus) => void;
  onDelete?: (card: BoardCard) => void;
  compareMode?: boolean;
  compareIds?: string[];
  onToggleCompare?: (id: string) => void;
  gridLayout?: boolean;
}) {
  const [filter, setFilter] = useState<ApplicationStatus | "all">("all");
  const [selectedHadCards, setSelectedHadCards] = useState(false);
  const reduced = useReducedMotion();

  const countsByStatus = useMemo(() => {
    const counts = new Map<ApplicationStatus, number>();
    for (const status of BOARD_COLUMNS) {
      counts.set(status, 0);
    }
    for (const card of cards) {
      counts.set(card.status, (counts.get(card.status) ?? 0) + 1);
    }
    return counts;
  }, [cards]);

  const currentCount =
    filter === "all" ? cards.length : (countsByStatus.get(filter) ?? 0);

  // If the user was filtering a populated stage and moved its last card away,
  // auto-reset cleanly back to "Semua" so they never stare at an unexpected blank list.
  const activeFilter: ApplicationStatus | "all" =
    filter !== "all" && selectedHadCards && currentCount === 0 ? "all" : filter;

  const visible =
    activeFilter === "all"
      ? cards
      : cards.filter((card) => card.status === activeFilter);

  const springTransition = reduced
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 34 };

  const filterItems: {
    key: ApplicationStatus | "all";
    label: string;
    count: number;
  }[] = [
    { key: "all", label: `Semua (${cards.length})`, count: cards.length },
    ...BOARD_COLUMNS.map((status) => {
      const count = countsByStatus.get(status) ?? 0;
      return {
        key: status,
        label: `${statusLabel(status)} (${count})`,
        count,
      };
    }),
  ];

  function handleSelectFilter(key: ApplicationStatus | "all", count: number) {
    setFilter(key);
    setSelectedHadCards(key !== "all" && count > 0);
  }

  return (
    <div className="flex flex-col gap-3.5" data-testid="board-list">
      <div
        className="scrollbar-none flex gap-1.5 overflow-x-auto rounded-2xl border border-line bg-white/95 p-1.5 pr-3 shadow-card"
        role="group"
        aria-label="Saring status"
      >
        {filterItems.map((item) => {
          const selected = activeFilter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleSelectFilter(item.key, item.count)}
              aria-pressed={selected}
              className={cn(
                "relative min-h-11 shrink-0 whitespace-nowrap rounded-pill px-3.5 font-body text-xs font-semibold transition-colors",
                selected
                  ? "text-white"
                  : item.count === 0
                    ? "text-ink-muted/75 hover:text-navy"
                    : "text-ink-muted hover:text-navy",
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
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line-strong bg-white p-6 text-center">
          <p className="font-body text-sm text-ink-muted">
            Belum ada lamaran di tahap{" "}
            <span className="font-semibold text-navy">
              {statusLabel(activeFilter)}
            </span>
            .
          </p>
          {activeFilter !== "all" ? (
            <button
              type="button"
              onClick={() => handleSelectFilter("all", cards.length)}
              className="inline-flex min-h-11 items-center rounded-pill border border-line px-4 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud"
            >
              Tampilkan semua tahap
            </button>
          ) : null}
        </div>
      ) : (
        <ul
          className={cn(
            gridLayout
              ? "grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
              : "flex flex-col gap-3",
          )}
        >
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

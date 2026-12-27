"use client";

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
}: {
  cards: BoardCard[];
  onMove: (id: string, to: ApplicationStatus, from: ApplicationStatus) => void;
}) {
  const [filter, setFilter] = useState<ApplicationStatus | "all">("all");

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

  return (
    <div className="flex flex-col gap-3" data-testid="board-list">
      <div
        className="flex gap-2 overflow-x-auto pb-1"
        role="group"
        aria-label="Saring status"
      >
        <button
          type="button"
          onClick={() => setFilter("all")}
          aria-pressed={activeFilter === "all"}
          className={cn(
            "min-h-11 shrink-0 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
            activeFilter === "all"
              ? "border-navy bg-navy text-white"
              : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-navy",
          )}
        >
          Semua ({cards.length})
        </button>
        {statuses.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter(status)}
            aria-pressed={activeFilter === status}
            className={cn(
              "min-h-11 shrink-0 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
              activeFilter === status
                ? "border-navy bg-navy text-white"
                : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-navy",
            )}
          >
            {statusLabel(status)} (
            {cards.filter((card) => card.status === status).length})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong bg-white p-4 font-body text-sm text-ink-muted">
          Belum ada lamaran di status ini.
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {visible.map((card) => (
            <li key={card.id}>
              <ApplicationCard
                card={card}
                moves={allowedMoves(card.status)}
                onMove={(to) => onMove(card.id, to, card.status)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

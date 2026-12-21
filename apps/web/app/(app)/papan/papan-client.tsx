"use client";

import Link from "next/link";
import { LayoutGrid, Plus } from "lucide-react";
import { useMemo, useState } from "react";

import {
  ApplicationCard,
  type BoardCard,
} from "@/components/domain/application-card";
import { BoardList } from "@/components/domain/board-list";
import { EmptyState } from "@/components/domain/empty-state";
import { KanbanBoard } from "@/components/domain/kanban-board";
import { useToast } from "@/components/ui/toast";
import {
  allowedMoves,
  canMove,
  statusLabel,
  type ApplicationStatus,
} from "@/lib/applications/status";
import { createClient } from "@/lib/supabase/client";

export function PapanClient({ initial }: { initial: BoardCard[] }) {
  const [cards, setCards] = useState(initial);
  const { show } = useToast();

  const active = useMemo(
    () => cards.filter((card) => card.status !== "withdrawn"),
    [cards],
  );
  const withdrawn = useMemo(
    () => cards.filter((card) => card.status === "withdrawn"),
    [cards],
  );

  async function move(id: string, to: ApplicationStatus, from: ApplicationStatus) {
    if (!canMove(from, to)) {
      show(
        to === "withdrawn"
          ? "Lamaran dengan hasil sudah tidak bisa ditarik."
          : `Status hanya bisa maju satu langkah (${statusLabel(from)} → ${statusLabel(
              to,
            )} tidak sah).`,
      );
      return;
    }

    const before = cards;
    setCards((current) =>
      current.map((card) => (card.id === id ? { ...card, status: to } : card)),
    );

    const supabase = createClient();
    const { error } = await supabase
      .from("applications")
      .update({ status: to })
      .eq("id", id);

    if (error) {
      setCards(before);
      show("Status belum berubah. Coba lagi, ya.");
      return;
    }
    show(`Dipindah ke ${statusLabel(to)}.`);
  }

  if (cards.length === 0) {
    return (
      <section className="flex flex-col gap-4">
        <Header />
        <EmptyState
          icon={LayoutGrid}
          title="Papanmu masih kosong"
          description="Tempel lowongan pertamamu; setelah dikonfirmasi, lamaran muncul di sini sebagai kartu."
          action={
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-md bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
            >
              Tempel lowongan
            </Link>
          }
        />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4 pb-10">
      <Header />

      <div className="hidden md:block">
        <KanbanBoard cards={active} onMove={(id, to, from) => void move(id, to, from)} />
      </div>
      <div className="md:hidden">
        <BoardList cards={active} onMove={(id, to, from) => void move(id, to, from)} />
      </div>

      {withdrawn.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h2 className="font-head text-lg text-navy">Ditarik</h2>
          <ul className="flex flex-col gap-2">
            {withdrawn.map((card) => (
              <li key={card.id}>
                <ApplicationCard
                  card={card}
                  moves={allowedMoves(card.status)}
                  onMove={(to) => void move(card.id, to, card.status)}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function Header() {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <p className="font-mono text-xs tracking-wide text-ink-muted">Papan</p>
        <h1 className="font-head text-3xl text-navy">Papan lamaran</h1>
        <p className="max-w-xl font-body text-sm text-ink-muted">
          Seret kartu ke kolom berikutnya, atau pakai tombol “Pindahkan ke…”. Status
          hanya bisa maju satu langkah; lamaran bisa ditarik sebelum hasil keluar.
        </p>
      </div>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-1 rounded-md bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
      >
        <Plus className="size-4" aria-hidden="true" />
        Tempel lowongan baru
      </Link>
    </header>
  );
}
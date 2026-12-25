"use client";

import { AlertTriangle, LayoutGrid, Plus, Search, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";

import {
  ApplicationCard,
  deadlineNote,
  type BoardCard,
} from "@/components/domain/application-card";
import { BoardList } from "@/components/domain/board-list";
import { KanbanBoard } from "@/components/domain/kanban-board";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
  allowedMoves,
  canMove,
  statusLabel,
  type ApplicationStatus,
} from "@/lib/applications/status";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function PapanClient({ initial }: { initial: BoardCard[] }) {
  const [cards, setCards] = useState(initial);
  const [query, setQuery] = useState("");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const { show } = useToast();

  const today = useMemo(() => new Date(), []);

  const active = useMemo(
    () => cards.filter((card) => card.status !== "withdrawn"),
    [cards],
  );
  const withdrawn = useMemo(
    () => cards.filter((card) => card.status === "withdrawn"),
    [cards],
  );

  const stats = useMemo(() => {
    const preparing = active.filter(
      (card) =>
        card.status === "saved" ||
        card.status === "preparing" ||
        card.status === "ready",
    ).length;
    const applied = active.filter(
      (card) =>
        card.status === "applied" ||
        card.status === "interview" ||
        card.status === "result",
    ).length;
    const urgent = active.filter(
      (card) => deadlineNote(card.deadline, today).warn,
    ).length;
    return { preparing, applied, urgent };
  }, [active, today]);

  const filteredActive = useMemo(() => {
    const cleaned = query.trim().toLowerCase();
    return active.filter((card) => {
      if (urgentOnly && !deadlineNote(card.deadline, today).warn) {
        return false;
      }
      if (!cleaned) return true;
      return (
        card.title.toLowerCase().includes(cleaned) ||
        (card.company ?? "").toLowerCase().includes(cleaned)
      );
    });
  }, [active, query, urgentOnly, today]);

  async function move(
    id: string,
    to: ApplicationStatus,
    from: ApplicationStatus,
  ) {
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
      <section className="flex flex-col gap-5 pb-12">
        <PapanHeader activeCount={0} stats={stats} />
        <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-lg border border-line bg-white p-8 text-center shadow-card">
          <Image
            src="/images/mascot/owl-think.jpg"
            alt="Maskot menunggu lamaran pertama untuk dipantau di papan"
            width={112}
            height={112}
            data-testid="papan-empty-mascot"
            className="size-28 rounded-lg border border-line object-cover"
          />
          <div className="flex flex-col gap-1.5">
            <h2 className="font-head text-xl text-navy">
              Papanmu masih kosong
            </h2>
            <p className="font-body text-sm leading-relaxed text-ink-muted">
              Tempel lowongan pertamamu di beranda. Setelah kamu konfirmasi
              hasil bedahnya, lamaran otomatis muncul di sini sebagai kartu.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
          >
            <Plus className="size-4" aria-hidden="true" />
            Tempel lowongan pertamamu
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5 pb-12">
      <PapanHeader activeCount={active.length} stats={stats} />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white p-3 shadow-card">
        <div className="relative min-w-60 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari posisi atau perusahaan…"
            aria-label="Cari lamaran"
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {stats.urgent > 0 ? (
            <button
              type="button"
              aria-pressed={urgentOnly}
              onClick={() => setUrgentOnly((current) => !current)}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                urgentOnly
                  ? "border-warn bg-warn-bg text-warn"
                  : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-navy",
              )}
            >
              <AlertTriangle className="size-3.5" aria-hidden="true" />
              Tenggat dekat ({stats.urgent})
            </button>
          ) : null}
          {query || urgentOnly ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery("");
                setUrgentOnly(false);
              }}
            >
              <X className="size-4" aria-hidden="true" />
              Reset
            </Button>
          ) : null}
        </div>
      </div>

      <div className="hidden md:block">
        <KanbanBoard
          cards={filteredActive}
          onMove={(id, to, from) => void move(id, to, from)}
        />
      </div>
      <div className="md:hidden">
        <BoardList
          cards={filteredActive}
          onMove={(id, to, from) => void move(id, to, from)}
        />
      </div>

      {withdrawn.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-lg border border-dashed border-line-strong bg-white/80 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-head text-base text-navy">Ditarik</h2>
            <span className="rounded-pill bg-cloud px-2.5 py-0.5 font-mono text-xs text-ink-muted">
              {withdrawn.length}
            </span>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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

function PapanHeader({
  activeCount,
  stats,
}: {
  activeCount: number;
  stats: { preparing: number; applied: number; urgent: number };
}) {
  return (
    <header className="relative overflow-hidden rounded-lg bg-navy p-5 text-white shadow-card sm:p-6">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-3 right-3 size-4 border-t-2 border-r-2 border-sky/50"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 left-3 size-4 border-b-2 border-l-2 border-sky/50"
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="inline-flex w-fit items-center gap-1.5 font-mono text-xs tracking-wide text-sky">
            <LayoutGrid className="size-3.5 shrink-0" aria-hidden="true" />
            Papan lamaran · 6 tahap
          </p>
          <h1 className="font-head text-2xl leading-tight text-white sm:text-3xl">
            Papan lamaran
          </h1>
          <p className="max-w-xl font-body text-sm leading-relaxed text-cloud">
            Seret kartu ke kolom berikutnya atau pakai tombol “Pindahkan ke…”.
            Status hanya maju satu langkah; lamaran bisa ditarik sebelum hasil
            keluar.
          </p>
          <div className="pt-1">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-sm bg-sky px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
            >
              <Plus className="size-4" aria-hidden="true" />
              Tempel lowongan baru
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-md border border-white/15 bg-navy-2 p-3.5 sm:min-w-72">
          <Image
            src="/images/mascot/owl-cta.jpg"
            alt="Maskot membantu memantau progres semua lamaran magangmu"
            width={72}
            height={72}
            className="size-16 shrink-0 rounded-sm border border-white/15 object-cover sm:size-[72px]"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-baseline gap-2">
              <span
                data-testid="papan-active-count"
                className="font-head text-2xl text-white"
              >
                {activeCount}
              </span>
              <span className="font-body text-xs text-cloud">
                lamaran aktif
              </span>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs text-sky">
              <span>{stats.preparing} disiapkan</span>
              <span>{stats.applied} dilamar</span>
            </div>
            {stats.urgent > 0 ? (
              <p className="font-mono text-xs text-cloud">
                {stats.urgent} tenggat ≤ 3 hari
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}

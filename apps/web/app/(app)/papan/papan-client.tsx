"use client";

import {
  AlertTriangle,
  ArrowUpDown,
  Columns3,
  Compass,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type MouseEvent } from "react";

import { Mascot } from "@/components/brand/mascot";
import {
  ApplicationCard,
  deadlineNote,
  type BoardCard,
} from "@/components/domain/application-card";
import { BoardList } from "@/components/domain/board-list";
import { CompareDialog } from "@/components/domain/compare-dialog";
import { KanbanBoard } from "@/components/domain/kanban-board";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
  MAX_COMPARE,
  MIN_COMPARE,
  toggleCompareSelection,
} from "@/lib/applications/compare";
import {
  allowedMoves,
  canMove,
  statusLabel,
  type ApplicationStatus,
} from "@/lib/applications/status";
import { parseISODate } from "@/lib/plan/view";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const EASE_EDITORIAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

type PipelineStats = {
  preparing: number;
  applied: number;
  interview: number;
  result: number;
  urgent: number;
};

type DesktopViewMode = "kanban" | "list";

export function PapanClient({ initial }: { initial: BoardCard[] }) {
  const router = useRouter();
  const [cards, setCards] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setCards(initial);
  }
  const [query, setQuery] = useState("");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [sortByDeadline, setSortByDeadline] = useState(false);
  const [desktopView, setDesktopView] = useState<DesktopViewMode>("kanban");
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BoardCard | null>(null);
  const [deleting, setDeleting] = useState(false);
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
  const compareCards = useMemo(
    () =>
      compareIds
        .map((id) => cards.find((card) => card.id === id))
        .filter((card): card is BoardCard => Boolean(card)),
    [cards, compareIds],
  );

  const stats = useMemo<PipelineStats>(() => {
    const preparing = active.filter(
      (card) =>
        card.status === "saved" ||
        card.status === "preparing" ||
        card.status === "ready",
    ).length;
    const applied = active.filter((card) => card.status === "applied").length;
    const interview = active.filter(
      (card) => card.status === "interview",
    ).length;
    const result = active.filter((card) => card.status === "result").length;
    const urgent = active.filter(
      (card) => deadlineNote(card.deadline, today).warn,
    ).length;
    return { preparing, applied, interview, result, urgent };
  }, [active, today]);

  const filteredActive = useMemo(() => {
    const cleaned = query.trim().toLowerCase();
    const list = active.filter((card) => {
      if (urgentOnly && !deadlineNote(card.deadline, today).warn) {
        return false;
      }
      if (!cleaned) return true;
      return (
        card.title.toLowerCase().includes(cleaned) ||
        (card.company ?? "").toLowerCase().includes(cleaned)
      );
    });

    if (!sortByDeadline) return list;

    return [...list].sort((a, b) => {
      const da = parseISODate(a.deadline)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const db = parseISODate(b.deadline)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return da - db;
    });
  }, [active, query, urgentOnly, sortByDeadline, today]);

  async function move(
    id: string,
    to: ApplicationStatus,
    from: ApplicationStatus,
    isUndo = false,
  ) {
    if (!canMove(from, to)) {
      show(
        to === "withdrawn"
          ? "Lamaran yang sudah ada hasilnya tidak perlu ditarik."
          : `Tahap ${statusLabel(from)} belum bisa dipindah ke ${statusLabel(to)}.`,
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

    const canUndoMove = !isUndo && canMove(to, from);
    router.refresh();
    show(`Dipindah ke ${statusLabel(to)}.`, {
      action: canUndoMove
        ? {
            label: "Urungkan",
            onClick: () => void move(id, from, to, true),
          }
        : undefined,
    });
  }

  function handleToggleCompare(id: string) {
    const result = toggleCompareSelection(compareIds, id, MAX_COMPARE);
    if (result.limitReached) {
      show(`Maksimal ${MAX_COMPARE} lamaran bisa dibandingkan sekaligus.`);
      return;
    }
    setCompareIds(result.next);
    if (compareOpen && result.next.length < MIN_COMPARE) {
      setCompareOpen(false);
    }
  }

  async function confirmDeleteApplication() {
    if (!deleteTarget || deleting) return;
    const target = deleteTarget;
    const beforeCards = cards;
    const beforeCompare = compareIds;

    setDeleting(true);
    setDeleteTarget(null);
    setCards((current) => current.filter((card) => card.id !== target.id));
    setCompareIds((current) => current.filter((id) => id !== target.id));

    const supabase = createClient();
    const { error } = await supabase
      .from("applications")
      .delete()
      .eq("id", target.id);

    setDeleting(false);
    if (error) {
      setCards(beforeCards);
      setCompareIds(beforeCompare);
      show("Lamaran belum terhapus. Coba lagi, ya.");
      return;
    }
    router.refresh();
    show(`Lamaran “${target.title}” dihapus dari papan.`);
  }

  if (cards.length === 0) {
    return (
      <section className="flex flex-col gap-6 pb-28 lg:pb-24">
        <PapanHeader activeCount={0} stats={stats} />
        <div className="mx-auto flex max-w-lg flex-col items-center gap-5 rounded-[28px] border border-line bg-white p-8 text-center shadow-card sm:p-10">
          <Mascot
            pose="curious"
            alt="Maskot INTERNSYNC menunggu lamaran pertama untuk dipantau di papan"
            size={140}
            priority
            data-testid="papan-empty-mascot"
            className="w-32"
          />
          <div className="flex flex-col gap-2">
            <h2 className="font-head text-2xl font-bold tracking-tight text-navy">
              Papanmu masih kosong
            </h2>
            <p className="font-body text-sm leading-relaxed text-ink-muted">
              Mulai dengan membedah lowongan magang yang kamu temukan atau cari
              langsung dari katalog Eksplor Magang. Setelah dikonfirmasi,
              kartunya otomatis muncul di sini.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Button asChild variant="primary" className="rounded-pill px-6">
              <Link href="/bedah">
                <Plus className="size-4" aria-hidden="true" />
                Bedah lowongan pertamamu
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-pill px-5">
              <Link href="/lowongan">
                <Compass className="size-4" aria-hidden="true" />
                Jelajahi Eksplor Magang
              </Link>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const hasActiveFilter = Boolean(query || urgentOnly || sortByDeadline);

  return (
    <section className="flex flex-col gap-5 pb-28 lg:pb-24">
      <PapanHeader activeCount={active.length} stats={stats} />

      {/* Search, filter, compare & desktop view switcher toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-line bg-white/95 p-2 shadow-card sm:rounded-pill sm:px-3 sm:py-2">
        <div className="relative min-w-52 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <Input
            id="papan-search"
            name="q"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari posisi atau perusahaan…"
            aria-label="Cari lamaran"
            className="rounded-pill border-transparent bg-cloud/55 pl-10 focus-visible:border-line-strong focus-visible:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={sortByDeadline}
            onClick={() => setSortByDeadline((current) => !current)}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
              sortByDeadline
                ? "border-navy bg-navy text-white hover:bg-navy-2"
                : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-navy",
            )}
          >
            <ArrowUpDown className="size-3.5" aria-hidden="true" />
            Tenggat terdekat
          </button>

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

          <button
            type="button"
            aria-pressed={compareMode}
            disabled={cards.length < MIN_COMPARE}
            title={
              cards.length < MIN_COMPARE
                ? "Butuh minimal 2 lamaran untuk membandingkan"
                : undefined
            }
            onClick={() => {
              if (compareMode) {
                setCompareMode(false);
                setCompareIds([]);
                setCompareOpen(false);
              } else {
                setCompareMode(true);
              }
            }}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
              compareMode
                ? "border-action bg-action text-white hover:bg-action-hover hover:text-white"
                : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-navy",
            )}
          >
            <Columns3 className="size-3.5 shrink-0" aria-hidden="true" />
            Bandingkan (maks {MAX_COMPARE})
          </button>

          {/* Desktop View Mode Toggle: Papan (Kanban) vs Daftar (List) */}
          <div
            role="group"
            aria-label="Mode tampilan papan"
            data-testid="papan-view-toggle"
            className="hidden items-center rounded-pill border border-line bg-cloud/55 p-0.5 md:inline-flex"
          >
            <button
              type="button"
              aria-pressed={desktopView === "kanban"}
              onClick={() => setDesktopView("kanban")}
              className={cn(
                "inline-flex min-h-10 items-center gap-1.5 rounded-pill px-3 font-body text-xs font-semibold transition-colors",
                desktopView === "kanban"
                  ? "bg-navy text-white"
                  : "text-ink-muted hover:text-navy",
              )}
            >
              <LayoutGrid className="size-3.5" aria-hidden="true" />
              Papan
            </button>
            <button
              type="button"
              aria-pressed={desktopView === "list"}
              onClick={() => setDesktopView("list")}
              className={cn(
                "inline-flex min-h-10 items-center gap-1.5 rounded-pill px-3 font-body text-xs font-semibold transition-colors",
                desktopView === "list"
                  ? "bg-navy text-white"
                  : "text-ink-muted hover:text-navy",
              )}
            >
              <List className="size-3.5" aria-hidden="true" />
              Daftar
            </button>
          </div>

          {hasActiveFilter ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-pill"
              onClick={() => {
                setQuery("");
                setUrgentOnly(false);
                setSortByDeadline(false);
              }}
            >
              <X className="size-4" aria-hidden="true" />
              Reset
            </Button>
          ) : null}
        </div>
      </div>

      {compareMode ? (
        <div
          data-testid="compare-bar"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-action/30 bg-white p-4 shadow-card"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="font-head text-sm font-semibold text-navy">
              Pilih {MIN_COMPARE} sampai {MAX_COMPARE} lamaran untuk
              dibandingkan ({compareCards.length}/{MAX_COMPARE} dipilih)
            </p>
            {compareCards.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {compareCards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleToggleCompare(card.id)}
                    aria-label={`Keluarkan ${card.title} dari pilihan perbandingan`}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-cloud px-3.5 font-body text-xs font-medium text-navy transition-colors hover:bg-line"
                  >
                    <span className="max-w-44 truncate">{card.title}</span>
                    <X
                      className="size-3.5 shrink-0 text-ink-muted"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            ) : (
              <p className="font-body text-xs text-ink-muted">
                Tekan tombol “Pilih” pada kartu lowongan di bawah.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="primary"
              className="rounded-pill"
              disabled={compareCards.length < MIN_COMPARE}
              onClick={() => setCompareOpen(true)}
            >
              <Columns3 className="size-4" aria-hidden="true" />
              Bandingkan sekarang ({compareCards.length})
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-pill"
              onClick={() => {
                setCompareMode(false);
                setCompareIds([]);
                setCompareOpen(false);
              }}
            >
              Selesai
            </Button>
          </div>
        </div>
      ) : null}

      {filteredActive.length === 0 && active.length > 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[24px] border border-dashed border-line-strong bg-white p-8 text-center">
          <p className="font-head text-base font-semibold text-navy">
            Tidak ada lamaran yang cocok
          </p>
          <p className="font-body text-sm text-ink-muted">
            Coba ubah kata kunci pencarian atau matikan saringan tenggat dekat.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-pill"
            onClick={() => {
              setQuery("");
              setUrgentOnly(false);
            }}
          >
            Tampilkan semua lamaran
          </Button>
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            {desktopView === "kanban" ? (
              <KanbanBoard
                cards={filteredActive}
                onMove={(id, to, from) => void move(id, to, from)}
                onDelete={(card) => setDeleteTarget(card)}
                compareMode={compareMode}
                compareIds={compareIds}
                onToggleCompare={handleToggleCompare}
              />
            ) : (
              <BoardList
                cards={filteredActive}
                onMove={(id, to, from) => void move(id, to, from)}
                onDelete={(card) => setDeleteTarget(card)}
                compareMode={compareMode}
                compareIds={compareIds}
                onToggleCompare={handleToggleCompare}
                gridLayout
              />
            )}
          </div>
          <div className="md:hidden">
            <BoardList
              cards={filteredActive}
              onMove={(id, to, from) => void move(id, to, from)}
              onDelete={(card) => setDeleteTarget(card)}
              compareMode={compareMode}
              compareIds={compareIds}
              onToggleCompare={handleToggleCompare}
            />
          </div>
        </>
      )}

      {withdrawn.length > 0 ? (
        <div className="flex flex-col gap-3.5 rounded-[24px] border border-dashed border-line-strong bg-white/85 p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="font-head text-base font-semibold text-navy">
                Diarsipkan & ditarik
              </h2>
              <span className="rounded-pill bg-cloud px-2.5 py-0.5 font-mono text-xs font-medium text-ink-muted">
                {withdrawn.length}
              </span>
            </div>
            <span className="font-body text-xs text-ink-muted">
              Bisa dipulihkan kembali ke Tersimpan kapan saja
            </span>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {withdrawn.map((card) => (
              <li key={card.id}>
                <ApplicationCard
                  card={card}
                  moves={allowedMoves(card.status)}
                  onMove={(to) => void move(card.id, to, card.status)}
                  onDelete={() => setDeleteTarget(card)}
                  compareMode={compareMode}
                  compareSelected={compareIds.includes(card.id)}
                  onToggleCompare={() => handleToggleCompare(card.id)}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <CompareDialog
        open={compareOpen}
        onOpenChange={setCompareOpen}
        cards={compareCards}
        onRemove={handleToggleCompare}
        onClear={() => {
          setCompareIds([]);
          setCompareOpen(false);
        }}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent
          data-testid="delete-application-dialog"
          className="sm:max-w-md"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-head text-navy">
              <Trash2 className="size-5 text-danger" aria-hidden="true" />
              Hapus lamaran “{deleteTarget?.title}”?
            </DialogTitle>
            <DialogDescription>
              Lamaran ini beserta seluruh tugas persiapan dan pengingat emailnya
              akan dihapus dari papanmu. Data lowongan yang pernah dibedah tetap
              aman.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-pill"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="rounded-pill"
              disabled={deleting}
              onClick={() => void confirmDeleteApplication()}
            >
              {deleting ? "Menghapus…" : "Ya, hapus lamaran"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function PapanHeader({
  activeCount,
  stats,
}: {
  activeCount: number;
  stats: PipelineStats;
}) {
  const reduced = useReducedMotion();
  const [pointerActive, setPointerActive] = useState(false);

  const mouseX = useMotionValue(680);
  const mouseY = useMotionValue(110);
  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 28 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 28 });
  const spotlight = useMotionTemplate`radial-gradient(460px circle at ${smoothX}px ${smoothY}px, color-mix(in srgb, var(--sky) 18%, transparent) 0%, transparent 72%)`;

  function handleMouseMove(event: MouseEvent<HTMLElement>) {
    if (reduced) return;
    const rect = event.currentTarget.getBoundingClientRect();
    mouseX.set(event.clientX - rect.left);
    mouseY.set(event.clientY - rect.top);
    if (!pointerActive) setPointerActive(true);
  }

  const totalAppliedOrBeyond = stats.applied + stats.interview + stats.result;
  const appliedPct =
    activeCount > 0
      ? Math.round((totalAppliedOrBeyond / activeCount) * 100)
      : 0;

  // Honest progress segments: only count applications that have actually been submitted or beyond.
  const segments =
    activeCount > 0
      ? [
          {
            key: "applied",
            pct: (stats.applied / activeCount) * 100,
            tone: "bg-sky",
          },
          {
            key: "interview",
            pct: (stats.interview / activeCount) * 100,
            tone: "bg-warn",
          },
          {
            key: "result",
            pct: (stats.result / activeCount) * 100,
            tone: "bg-ok",
          },
        ].filter((seg) => seg.pct > 0)
      : [];

  return (
    <motion.header
      initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduced ? { duration: 0 } : { duration: 0.45, ease: EASE_EDITORIAL }
      }
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setPointerActive(false)}
      className="relative overflow-hidden rounded-[24px] bg-navy p-5 text-white shadow-float sm:rounded-[28px] sm:p-7"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 56% 75% at 90% 45%, color-mix(in srgb, var(--sky) 17%, transparent) 0%, transparent 72%)",
        }}
      />
      {!reduced ? (
        <motion.div
          aria-hidden="true"
          style={{
            background: spotlight,
            opacity: pointerActive ? 1 : 0,
          }}
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        />
      ) : null}

      <div className="relative z-10 grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="inline-flex w-fit items-center gap-2 font-mono text-xs tracking-wide text-sky">
            <LayoutGrid className="size-3.5 shrink-0" aria-hidden="true" />
            Papan lamaran · 6 tahap
          </p>
          <h1 className="font-head text-2xl font-bold leading-[1.12] tracking-tight text-white sm:text-3xl">
            Papan lamaran
          </h1>
          <p className="max-w-xl font-body text-sm leading-relaxed text-cloud">
            <span className="hidden md:inline">
              Seret kartu ke kolom lain atau pakai tombol tahap di kartu. Kamu
              bisa langsung maju ke tahap yang sesuai atau mengoreksi kapan
              saja.
            </span>
            <span className="md:hidden">
              Ketuk tombol tahap pada kartu untuk memperbarui progres lamaranmu
              dengan cepat.
            </span>
          </p>
          <div className="pt-1">
            <Link
              href="/bedah"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-sky px-5 font-body text-sm font-semibold text-navy shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:bg-cloud active:translate-y-0"
            >
              <Plus className="size-4" aria-hidden="true" />
              Bedah lowongan baru
            </Link>
          </div>
        </div>

        {/* Honest pipeline telemetry card */}
        <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-navy-2/85 p-3.5 sm:min-w-80 sm:p-4">
          <Mascot
            pose="confident"
            alt="Maskot INTERNSYNC memantau progres papan lamaran"
            size={80}
            priority
            className="hidden w-16 shrink-0 sm:block sm:w-20"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span
                  data-testid="papan-active-count"
                  className="font-head text-2xl font-bold tabular-nums text-white sm:text-3xl"
                >
                  {activeCount}
                </span>
                <span className="font-body text-xs text-cloud">
                  lamaran aktif
                </span>
              </div>
              <span className="font-mono text-xs tabular-nums text-sky">
                {appliedPct}% dilamar
              </span>
            </div>

            <div
              aria-hidden="true"
              className="flex h-2 w-full overflow-hidden rounded-pill bg-white/12"
            >
              {segments.map((seg) => (
                <span
                  key={seg.key}
                  style={{ width: `${seg.pct}%` }}
                  className={cn("h-full transition-all duration-300", seg.tone)}
                />
              ))}
            </div>

            <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs text-sky">
              <span>{stats.preparing} disiapkan</span>
              <span>{totalAppliedOrBeyond} dilamar</span>
              {stats.interview > 0 ? <span>{stats.interview} wawancara</span> : null}
            </div>
            {stats.urgent > 0 ? (
              <p className="font-mono text-xs text-cloud">
                {stats.urgent} tenggat ≤ 3 hari
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </motion.header>
  );
}

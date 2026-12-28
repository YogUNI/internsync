"use client";

import {
  ArrowLeft,
  Calendar,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock,
  Download,
  FileText,
  LayoutGrid,
  Mic,
  Pencil,
  Plus,
  Route,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Mascot, type MascotPose } from "@/components/brand/mascot";

import { EmptyState } from "@/components/domain/empty-state";
import { RouteTimeline } from "@/components/domain/route-timeline";
import { TaskItem } from "@/components/domain/task-item";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import type { PlanTask } from "@/lib/api/client";
import { formatIndonesianDate } from "@/lib/api/fields";
import { countExportableEvents } from "@/lib/plan/ics";
import {
  countdownLabel,
  formatDue,
  isUrgent,
  progressOf,
  sourceLabel,
  timelineFor,
} from "@/lib/plan/view";
import { cn } from "@/lib/utils";

const MAX_NOTES_LENGTH = 2000;

type TaskFilter = "all" | "pending" | "done";

const STATUS_LABEL: Record<string, string> = {
  todo: "Belum",
  doing: "Sedang dikerjakan",
  done: "Selesai",
};

const JOB_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: "mandiri", label: "Magang mandiri" },
  { value: "wajib_kuliah", label: "Magang wajib kuliah / KP" },
  { value: "program_resmi", label: "Program resmi (MSIB / BUMN)" },
  { value: "tidak_jelas", label: "Belum ditentukan" },
];

export function PetaView({
  postingId,
  title,
  company,
  deadline,
  jobType = "tidak_jelas",
  tasks,
  today,
  adding,
  updatingSettings = false,
  notes = "",
  savingNotes = false,
  onToggle,
  onChangeDue,
  onEditTask,
  onDeleteTask,
  onUpdateDeadline,
  onChangeJobType,
  onAddTask,
  onOpenGuide,
  onSaveNotes,
  onExportIcs,
}: {
  postingId: string;
  title: string | null;
  company: string | null;
  deadline: string | null;
  jobType?: string;
  tasks: PlanTask[];
  today: Date;
  adding: boolean;
  updatingSettings?: boolean;
  notes?: string;
  savingNotes?: boolean;
  onToggle: (task: PlanTask, checked: boolean) => void;
  onChangeDue: (task: PlanTask, value: string) => void;
  onEditTask?: (task: PlanTask, nextTitle: string) => void;
  onDeleteTask?: (task: PlanTask) => void;
  onUpdateDeadline?: (nextDeadline: string) => void;
  onChangeJobType?: (nextJobType: string) => void;
  onAddTask: (title: string, due: string) => void;
  onOpenGuide: () => void;
  onSaveNotes?: (nextNotes: string) => Promise<boolean> | boolean | void;
  onExportIcs?: () => void;
}) {
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [newTitle, setNewTitle] = useState("");
  const [newDue, setNewDue] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [deadlineDraft, setDeadlineDraft] = useState(deadline ?? "");
  const [deadlineSynced, setDeadlineSynced] = useState(deadline ?? "");
  const [notesDraft, setNotesDraft] = useState(notes);
  const [notesSynced, setNotesSynced] = useState(notes);

  if ((deadline ?? "") !== deadlineSynced) {
    setDeadlineSynced(deadline ?? "");
    setDeadlineDraft(deadline ?? "");
  }

  if (notes !== notesSynced) {
    setNotesSynced(notes);
    setNotesDraft(notes);
  }

  const progress = useMemo(() => progressOf(tasks), [tasks]);
  const timeline = useMemo(
    () => timelineFor(tasks, deadline, today),
    [tasks, deadline, today],
  );
  const countdown = useMemo(
    () => countdownLabel(deadline, today),
    [deadline, today],
  );

  const pendingCount = progress.total - progress.done;
  const urgentCount = useMemo(
    () => tasks.filter((task) => isUrgent(task, today)).length,
    [tasks, today],
  );
  const exportableEvents = useMemo(
    () => countExportableEvents(deadline, tasks),
    [deadline, tasks],
  );
  const isNotesDirty = notesDraft.trim() !== notes.trim();

  const visibleTasks = useMemo(() => {
    if (filter === "done") return tasks.filter((task) => task.status === "done");
    if (filter === "pending") return tasks.filter((task) => task.status !== "done");
    return tasks;
  }, [filter, tasks]);

  const allDone = progress.total > 0 && progress.percent === 100;
  const mascotPose: MascotPose = allDone ? "excited" : "laptop";
  const mascotAlt = allDone
    ? "Maskot INTERNSYNC merayakan semua tugas persiapan selesai"
    : "Maskot INTERNSYNC menemani daftar persiapan lamaranmu";

  const formattedDeadline = deadline ? formatIndonesianDate(deadline) : null;

  function handleAddSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = newTitle.trim();
    if (!cleaned || adding) return;
    onAddTask(cleaned, newDue);
    setNewTitle("");
    setNewDue("");
  }

  const filterOptions: { key: TaskFilter; label: string; count: number }[] = [
    { key: "all", label: "Semua", count: progress.total },
    { key: "pending", label: "Belum selesai", count: pendingCount },
    { key: "done", label: "Selesai", count: progress.done },
  ];

  return (
    <section className="flex flex-col gap-5 pb-12" data-testid="peta">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/kelayakan/${postingId}`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-body text-sm font-medium text-ink-muted transition-colors hover:text-navy"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Kembali ke kelayakan
          </Link>
          <Link
            href="/papan"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 font-body text-sm font-medium text-action transition-colors hover:bg-white"
          >
            <LayoutGrid className="size-4" aria-hidden="true" />
            Lihat papan
          </Link>
        </div>

        <ol
          aria-label="Tahap persiapan lamaran"
          className="hidden items-center gap-2 font-body text-xs sm:flex"
        >
          <li className="inline-flex items-center gap-1.5 rounded-pill border border-ok/30 bg-ok-bg px-3 py-1.5 font-semibold text-ok">
            <Check className="size-3.5" aria-hidden="true" />
            Lembar bedah
          </li>
          <li className="text-ink-muted" aria-hidden="true">
            →
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-pill border border-ok/30 bg-ok-bg px-3 py-1.5 font-semibold text-ok">
            <Check className="size-3.5" aria-hidden="true" />
            Cek kelayakan
          </li>
          <li className="text-ink-muted" aria-hidden="true">
            →
          </li>
          <li
            aria-current="step"
            className="inline-flex items-center gap-1.5 rounded-pill bg-navy px-3 py-1.5 font-semibold text-white"
          >
            <span className="font-mono text-sky">3</span>
            Peta persiapan
          </li>
        </ol>

        <span className="rounded-pill bg-navy px-3 py-1 font-mono text-xs text-sky sm:hidden">
          Langkah 3 dari 3
        </span>
      </div>

      <header className="relative overflow-hidden rounded-[32px] bg-navy p-6 text-white shadow-card sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-sky/12 blur-3xl"
        />
        <div className="relative grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="inline-flex w-fit items-center gap-1.5 rounded-pill border border-white/15 bg-navy-2/80 px-3 py-1 font-mono text-xs tracking-wide text-sky">
              <Route className="size-3.5 shrink-0" aria-hidden="true" />
              Peta persiapan · dihitung mundur dari tenggat
            </p>
            <h1 className="font-head text-2xl font-bold leading-tight tracking-tight break-words text-white sm:text-3xl">
              {title ?? "Peta persiapanmu"}
            </h1>
            {company ? (
              <p className="font-body text-base font-medium text-cloud">
                {company}
              </p>
            ) : null}

            <div className="mt-1 flex flex-wrap gap-2">
              {formattedDeadline ? (
                <span className="inline-flex items-center gap-1.5 rounded-pill bg-sky px-3 py-1 font-body text-xs font-semibold text-navy">
                  <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
                  Tenggat {formattedDeadline}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-pill border border-white/15 bg-navy-2 px-3 py-1 font-body text-xs text-cloud">
                  <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
                  Tenggat tidak disebutkan. Tanggal tugas dibiarkan kosong.
                </span>
              )}
              {countdown ? (
                <span className="inline-flex items-center gap-1.5 rounded-pill border border-white/15 bg-navy-2 px-3 py-1 font-mono text-xs font-semibold text-sky">
                  <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                  {countdown}
                </span>
              ) : null}
            </div>
          </div>

          <div
            data-testid="plan-progress"
            className="flex items-center gap-4 rounded-md border border-white/15 bg-navy-2 p-3.5 sm:min-w-72"
          >
            <Mascot
              pose={mascotPose}
              alt={mascotAlt}
              size={84}
              priority
              data-testid="peta-mascot"
              className="w-16 shrink-0 sm:w-20"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-head text-lg text-white">
                  {progress.done} dari {progress.total} selesai
                </span>
                <span className="font-mono text-xs text-sky">
                  {progress.percent}%
                </span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-pill bg-navy"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-pill bg-sky transition-all duration-300"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5 font-mono text-xs text-cloud">
                <span>{pendingCount} tersisa</span>
                {urgentCount > 0 ? <span>{urgentCount} mendesak</span> : null}
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-head text-base font-bold text-navy">
              Jalur tenggat
            </h2>
            <p className="font-mono text-xs text-ink-muted">
              {timeline.length} tonggak dari hari ini
            </p>
          </div>
          {onExportIcs ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExportIcs}
              disabled={exportableEvents === 0}
              className="min-h-11 rounded-pill px-4"
            >
              <Download className="size-4" aria-hidden="true" />
              Tambahkan ke Kalender (.ics)
            </Button>
          ) : null}
        </div>
        {onExportIcs && exportableEvents === 0 ? (
          <p className="mb-4 font-body text-xs text-ink-muted">
            Isi tenggat atau tanggal tugas dulu untuk mengekspor jadwal ke
            kalender HP atau laptopmu.
          </p>
        ) : null}
        <div className="hidden md:block">
          <RouteTimeline items={timeline} orientation="horizontal" />
        </div>
        <div className="md:hidden">
          <RouteTimeline items={timeline} orientation="vertical" />
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
            <div className="mb-4 flex flex-col gap-3 border-b border-line pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-head text-base text-navy">
                  Daftar tugas persiapan
                </h2>
                <span className="font-mono text-xs text-ink-muted">
                  {progress.percent}% selesai
                </span>
              </div>
              <Progress
                value={progress.percent}
                aria-label="Progres peta persiapan"
              />
              <div
                role="group"
                aria-label="Saring tugas"
                className="flex flex-wrap gap-2 pt-1"
              >
                {filterOptions.map((option) => {
                  const selected = filter === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFilter(option.key)}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                        selected
                          ? "border-navy bg-navy text-white"
                          : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-navy",
                      )}
                    >
                      <span>{option.label}</span>
                      <span
                        className={cn(
                          "rounded-pill px-1.5 py-0.5 font-mono text-xs",
                          selected
                            ? "bg-navy-2 text-sky"
                            : "bg-cloud text-ink-muted",
                        )}
                      >
                        {option.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {tasks.length === 0 ? (
              <div className="py-6">
                <EmptyState
                  icon={CalendarPlus}
                  title="Belum ada tugas"
                  description="Tambahkan tugas sendiri di samping atau tempel panduan magang dari kampusmu."
                />
              </div>
            ) : visibleTasks.length === 0 ? (
              <div className="flex flex-col items-start gap-2 py-6">
                <p className="font-head text-sm text-navy">
                  Tidak ada tugas di kategori ini
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFilter("all")}
                >
                  Tampilkan semua tugas
                </Button>
              </div>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {visibleTasks.map((task) => {
                  const done = task.status === "done";
                  const showUrgent = isUrgent(task, today);
                  const isEditing = editingId === task.id;

                  return (
                    <li
                      key={task.id}
                      data-testid="plan-task"
                      className="flex flex-col gap-2 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <div className="min-w-0 flex-1 [&>div]:border-b-0 [&>div]:py-1">
                        {isEditing ? (
                          <form
                            onSubmit={(event) => {
                              event.preventDefault();
                              const cleaned = editingTitle.trim();
                              if (cleaned && onEditTask) {
                                onEditTask(task, cleaned);
                              }
                              setEditingId(null);
                            }}
                            className="flex flex-wrap items-center gap-2 py-1"
                          >
                            <label htmlFor={`edit-${task.id}`} className="sr-only">
                              Edit judul tugas
                            </label>
                            <Input
                              id={`edit-${task.id}`}
                              value={editingTitle}
                              onChange={(event) => setEditingTitle(event.target.value)}
                              className="min-h-11 flex-1"
                              autoFocus
                            />
                            <Button
                              type="submit"
                              size="sm"
                              disabled={!editingTitle.trim()}
                              aria-label="Simpan judul tugas"
                            >
                              <Check className="size-4" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setEditingId(null)}
                              aria-label="Batal edit tugas"
                            >
                              <X className="size-4" aria-hidden="true" />
                            </Button>
                          </form>
                        ) : (
                          <>
                            <TaskItem
                              title={task.title}
                              due={formatDue(task.due_date)}
                              urgent={showUrgent}
                              source={sourceLabel(task.source)}
                              checked={done}
                              onCheckedChange={(checked) => onToggle(task, checked)}
                            />
                            {task.description ? (
                              <p className="pl-14 font-body text-xs leading-relaxed text-ink-muted">
                                {task.description}
                              </p>
                            ) : null}
                          </>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2 pl-14 sm:pl-0">
                        <label
                          htmlFor={`due-${task.id}`}
                          className="sr-only"
                        >
                          Tanggal {task.title}
                        </label>
                        <Input
                          id={`due-${task.id}`}
                          type="date"
                          value={task.due_date ?? ""}
                          onChange={(event) =>
                            onChangeDue(task, event.target.value)
                          }
                          className="min-h-11 w-36 font-mono text-xs sm:w-40"
                          aria-label={`Tanggal ${task.title}`}
                        />
                        {onEditTask && !isEditing ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(task.id);
                              setEditingTitle(task.title);
                            }}
                            aria-label={`Ubah judul ${task.title}`}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm border border-line bg-white text-ink-muted transition-colors hover:border-line-strong hover:text-navy"
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </button>
                        ) : null}
                        {onDeleteTask ? (
                          <button
                            type="button"
                            onClick={() => onDeleteTask(task)}
                            aria-label={`Hapus tugas ${task.title}`}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm border border-line bg-white text-ink-muted transition-colors hover:border-danger hover:text-danger"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        ) : null}
                        {task.status === "doing" ? (
                          <span className="rounded-pill bg-cloud px-2 py-0.5 font-body text-xs text-ink-muted">
                            {STATUS_LABEL.doing}
                          </span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          {onUpdateDeadline || onChangeJobType ? (
            <div className="flex flex-col gap-4 rounded-[24px] border border-line bg-white p-5 shadow-card">
              <div className="flex items-center gap-2">
                <SlidersHorizontal
                  className="size-4 text-action"
                  aria-hidden="true"
                />
                <h2 className="font-head text-base font-bold text-navy">
                  Pengaturan peta
                </h2>
              </div>
              {onUpdateDeadline ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    onUpdateDeadline(deadlineDraft);
                  }}
                  className="flex flex-col gap-2"
                >
                  <label
                    htmlFor="plan-deadline"
                    className="font-body text-xs font-semibold text-navy"
                  >
                    Tenggat lamaran
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="plan-deadline"
                      type="date"
                      value={deadlineDraft}
                      onChange={(event) => setDeadlineDraft(event.target.value)}
                      disabled={updatingSettings}
                      className="min-h-11 flex-1 rounded-xl font-mono text-xs"
                    />
                    <Button
                      type="submit"
                      variant={
                        deadlineDraft !== (deadline ?? "")
                          ? "primary"
                          : "outline"
                      }
                      size="sm"
                      disabled={
                        updatingSettings || deadlineDraft === (deadline ?? "")
                      }
                      className="min-h-11 shrink-0 rounded-pill px-4"
                    >
                      Simpan
                    </Button>
                  </div>
                  <p className="font-body text-xs text-ink-muted">
                    Ubah tanggal lalu tekan Simpan untuk menghitung ulang jadwal
                    tugas otomatis.
                  </p>
                </form>
              ) : null}
              {onChangeJobType ? (
                <div className="flex flex-col gap-1.5 border-t border-line pt-3">
                  <label
                    htmlFor="plan-job-type"
                    className="font-body text-xs font-semibold text-navy"
                  >
                    Jalur magang
                  </label>
                  <select
                    id="plan-job-type"
                    value={jobType}
                    onChange={(event) => onChangeJobType(event.target.value)}
                    disabled={updatingSettings}
                    className="min-h-11 w-full rounded-xl border border-line bg-white px-3 font-body text-sm text-ink focus:border-action focus:outline-none"
                  >
                    {JOB_TYPE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <p className="font-body text-xs text-ink-muted">
                    Mengganti jalur langsung menyusun ulang daftar tugas bawaan.
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          <form
            onSubmit={handleAddSubmit}
            className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-card"
          >
            <h2 className="font-head text-base font-bold text-navy">
              Tambah tugas sendiri
            </h2>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-task"
                className="font-body text-xs font-semibold text-navy"
              >
                Judul tugas
              </label>
              <Input
                id="new-task"
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Contoh: minta tanda tangan dosen pembimbing"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-due"
                className="font-body text-xs font-semibold text-navy"
              >
                Tanggal (opsional)
              </label>
              <Input
                id="new-due"
                type="date"
                value={newDue}
                onChange={(event) => setNewDue(event.target.value)}
                className="font-mono text-sm"
              />
            </div>
            <Button
              type="submit"
              disabled={adding || !newTitle.trim()}
              className="w-full"
            >
              <Plus className="size-4" aria-hidden="true" />
              {adding ? "Menambahkan…" : "Tambah tugas"}
            </Button>
          </form>

          <div className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-card">
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-cloud text-action">
                <FileText className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-head text-base font-bold text-navy">
                  Punya panduan magang dari kampusmu?
                </h2>
                <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
                  Unggah PDF (dibaca 100% lokal di browsermu) atau tempel teks
                  panduan kampusmu. Kami baca langkahnya lalu kamu pilih mana
                  yang masuk ke peta.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full rounded-pill"
              onClick={onOpenGuide}
            >
              <FileText className="size-4" aria-hidden="true" />
              Unggah PDF / tempel panduan
            </Button>
          </div>

          {onSaveNotes ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (savingNotes || !isNotesDirty) return;
                void onSaveNotes(notesDraft);
              }}
              className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-card"
            >
              <div className="flex items-start gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-cloud text-action">
                  <StickyNote className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Catatan pribadi lamaran
                  </h2>
                  <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
                    Simpan tautan portal perusahaan, kontak HR, atau catatan
                    persiapanmu. Hanya kamu yang bisa melihatnya.
                  </p>
                </div>
              </div>
              <label htmlFor="application-notes" className="sr-only">
                Catatan pribadi lamaran
              </label>
              <textarea
                id="application-notes"
                rows={4}
                maxLength={MAX_NOTES_LENGTH}
                value={notesDraft}
                onChange={(event) => setNotesDraft(event.target.value)}
                disabled={savingNotes}
                placeholder="Contoh: Portal karir perusahaan, email HR, atau poin penting untuk wawancara…"
                className="min-h-24 w-full resize-y rounded-xl border border-line bg-white px-3 py-2.5 font-body text-sm text-ink placeholder:text-ink-muted focus:border-action focus:outline-none"
              />
              <div className="flex items-center justify-between font-mono text-xs text-ink-muted">
                <span>
                  {isNotesDirty
                    ? "Belum disimpan"
                    : notes.trim()
                      ? "Tersimpan"
                      : "Opsional"}
                </span>
                <span>
                  {notesDraft.length}/{MAX_NOTES_LENGTH}
                </span>
              </div>
              <Button
                type="submit"
                variant={isNotesDirty ? "primary" : "outline"}
                disabled={savingNotes || !isNotesDirty}
                className="min-h-11 w-full rounded-pill"
              >
                {savingNotes ? "Menyimpan…" : "Simpan catatan"}
              </Button>
            </form>
          ) : null}

          <div className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-card">
            <h2 className="font-head text-base font-bold text-navy">
              Pantau di papan lamaran
            </h2>
            <p className="font-body text-xs leading-relaxed text-ink-muted">
              Kalau semua berkas sudah siap, pindahkan kartu lowongan ini ke
              kolom Siap atau Dilamar di papan lamaranmu.
            </p>
            <Button asChild variant="primary" className="w-full rounded-pill">
              <Link href="/papan">
                Buka papan lamaran
                <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full rounded-pill">
              <Link href={`/latihan?posting=${postingId}`}>
                <Mic className="size-4 text-action" aria-hidden="true" />
                Latihan wawancara untuk posisi ini
              </Link>
            </Button>
            <p className="border-t border-line pt-3 font-body text-xs leading-relaxed text-ink-muted">
              Hasil ini alat bantu. Aturan resmi perusahaan dan kampusmu tetap
              yang berlaku.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}

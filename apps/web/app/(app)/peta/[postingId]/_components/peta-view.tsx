"use client";

import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  Calendar,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock,
  Download,
  FileText,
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
import { ApplicationStepper } from "@/components/domain/application-stepper";
import { EmptyState } from "@/components/domain/empty-state";
import { RouteTimeline } from "@/components/domain/route-timeline";
import { TaskItem } from "@/components/domain/task-item";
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
import { Progress } from "@/components/ui/progress";
import type { PlanTask } from "@/lib/api/client";
import { formatIndonesianDate } from "@/lib/api/fields";
import {
  statusLabel,
  type ApplicationStatus,
} from "@/lib/applications/status";
import { countExportableEvents } from "@/lib/plan/ics";
import {
  countdownLabel,
  formatDue,
  isUrgent,
  progressOf,
  timelineFor,
  visibleSourceBadge,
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

function jobTypeLabel(value: string): string {
  return (
    JOB_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value
  );
}

export function PetaView({
  postingId,
  extractionId,
  title,
  company,
  deadline,
  jobType = "tidak_jelas",
  appStatus = "preparing",
  updatingStatus = false,
  remindersEnabled = null,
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
  onChangeAppStatus,
  onAddTask,
  onOpenGuide,
  onSaveNotes,
  onExportIcs,
}: {
  postingId: string;
  extractionId?: string | null;
  title: string | null;
  company: string | null;
  deadline: string | null;
  jobType?: string;
  appStatus?: ApplicationStatus;
  updatingStatus?: boolean;
  remindersEnabled?: boolean | null;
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
  onChangeAppStatus?: (nextStatus: ApplicationStatus) => void;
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
  const [editingDueId, setEditingDueId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PlanTask | null>(null);
  const [pendingJobType, setPendingJobType] = useState<string | null>(null);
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

  const quickStageAction: { target: ApplicationStatus; label: string } | null =
    appStatus === "saved" || appStatus === "preparing"
      ? { target: "ready", label: "Tandai Siap Melamar" }
      : appStatus === "ready"
        ? { target: "applied", label: "Tandai Sudah Dilamar" }
        : null;

  const reminderEligibleStatus =
    appStatus === "saved" || appStatus === "preparing" || appStatus === "ready";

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
    { key: "pending", label: "Belum", count: pendingCount },
    { key: "done", label: "Selesai", count: progress.done },
  ];

  return (
    <section className="flex flex-col gap-5 pb-28 lg:pb-24" data-testid="peta">
      {/* Compact single-row top navigation + clickable 3-step stepper */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Link
            href="/papan"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-2.5 font-body text-sm font-medium text-ink-muted transition-colors hover:bg-white hover:text-navy"
          >
            <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
            <span>Papan</span>
          </Link>
        </div>

        <ApplicationStepper
          current="peta"
          postingId={postingId}
          extractionId={extractionId}
        />
      </div>

      {/* Hero summary */}
      <header className="relative overflow-hidden rounded-[28px] bg-navy p-5 text-white shadow-card sm:rounded-[32px] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-sky/12 blur-3xl"
        />
        <div className="relative grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="inline-flex w-fit items-center gap-1.5 rounded-pill border border-white/15 bg-navy-2/80 px-3 py-1 font-mono text-xs tracking-wide text-sky">
              <Route className="size-3.5 shrink-0" aria-hidden="true" />
              Peta persiapan · tahap {statusLabel(appStatus)}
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
                  Belum ada tenggat lamaran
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
            className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-navy-2 p-4 sm:min-w-72"
          >
            <div className="flex items-center gap-4">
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
                  <span className="font-head text-lg tabular-nums text-white">
                    {progress.done} dari {progress.total} selesai
                  </span>
                  <span className="font-mono text-xs tabular-nums text-sky">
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

            {allDone && quickStageAction && onChangeAppStatus ? (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => onChangeAppStatus(quickStageAction.target)}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-pill bg-sky px-4 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud disabled:opacity-60"
              >
                {quickStageAction.label}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Adaptive Deadline Timeline OR Compact Inline Deadline Setter */}
      {!deadline && timeline.length <= 1 ? (
        <div
          data-testid="inline-deadline-banner"
          className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-cloud text-action">
              <Calendar className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-head text-sm font-bold text-navy">
                Atur tenggat lamaran dulu
              </h2>
              <p className="mt-0.5 font-body text-xs leading-relaxed text-ink-muted">
                Setelah tanggal tenggat diisi, semua jadwal tugas otomatis
                dihitung mundur dan bisa disimpan ke kalender HP atau laptopmu.
              </p>
            </div>
          </div>

          {onUpdateDeadline ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!deadlineDraft.trim() || updatingSettings) return;
                onUpdateDeadline(deadlineDraft);
              }}
              className="flex flex-wrap items-center gap-2 sm:shrink-0"
            >
              <label htmlFor="inline-plan-deadline" className="sr-only">
                Atur tenggat lamaran
              </label>
              <Input
                id="inline-plan-deadline"
                type="date"
                value={deadlineDraft}
                onChange={(event) => setDeadlineDraft(event.target.value)}
                disabled={updatingSettings}
                className="min-h-11 w-44 rounded-xl font-mono text-xs"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={updatingSettings || !deadlineDraft.trim()}
                className="min-h-11 rounded-pill px-4"
              >
                Simpan tenggat
              </Button>
            </form>
          ) : null}
        </div>
      ) : (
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
                Simpan ke Kalender
              </Button>
            ) : null}
          </div>

          <div className="hidden md:block">
            <RouteTimeline items={timeline} orientation="horizontal" />
          </div>
          <div className="md:hidden">
            <RouteTimeline items={timeline} orientation="vertical" />
          </div>

          {deadline && remindersEnabled !== null && reminderEligibleStatus ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              {remindersEnabled ? (
                <p className="inline-flex items-center gap-1.5 font-body text-xs font-medium text-ok">
                  <Bell className="size-3.5 shrink-0" aria-hidden="true" />
                  Pengingat email H-7, H-3, dan H-1 sebelum tenggat aktif.
                </p>
              ) : (
                <p className="inline-flex items-center gap-1.5 font-body text-xs text-ink-muted">
                  <BellOff className="size-3.5 shrink-0" aria-hidden="true" />
                  Pengingat email belum aktif.{" "}
                  <Link
                    href="/akun#keamanan-privasi"
                    className="font-semibold text-action hover:underline"
                  >
                    Aktifkan di Akun
                  </Link>
                </p>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Balanced 2-Column Layout: Left = Tasks + Guide + Notes | Right = Add + Settings + Execute */}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
            <div className="mb-4 flex flex-col gap-3 border-b border-line pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-head text-base font-bold text-navy">
                  Daftar tugas persiapan
                </h2>
                <span className="font-mono text-xs tabular-nums text-ink-muted">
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
                className="flex items-center gap-1.5 pt-1"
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
                        "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 font-body text-xs font-semibold transition-colors",
                        selected
                          ? "border-navy bg-navy text-white"
                          : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-navy",
                      )}
                    >
                      <span>{option.label}</span>
                      <span
                        className={cn(
                          "rounded-pill px-1.5 py-0.5 font-mono text-xs tabular-nums",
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
                  const isEditingDue = editingDueId === task.id;
                  const badge = visibleSourceBadge(task.source);

                  return (
                    <li
                      key={task.id}
                      data-testid="plan-task"
                      className="flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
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
                              onChange={(event) =>
                                setEditingTitle(event.target.value)
                              }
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
                              source={badge}
                              checked={done}
                              onCheckedChange={(checked) =>
                                onToggle(task, checked)
                              }
                            />
                            {task.description ? (
                              <p className="pl-14 font-body text-xs leading-relaxed text-ink-muted">
                                {task.description}
                              </p>
                            ) : null}
                          </>
                        )}
                      </div>

                      {/* Clean compact controls: click-to-edit date chip + edit + safe delete */}
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-14 sm:pl-0">
                        {isEditingDue ? (
                          <div className="flex items-center gap-1.5">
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
                              onChange={(event) => {
                                onChangeDue(task, event.target.value);
                                setEditingDueId(null);
                              }}
                              onBlur={() => setEditingDueId(null)}
                              autoFocus
                              className="min-h-11 w-36 font-mono text-xs"
                              aria-label={`Tanggal ${task.title}`}
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditingDueId(task.id)}
                            aria-label={`Atur tanggal ${task.title}`}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-line bg-white px-3 font-mono text-xs text-ink-muted transition-colors hover:border-action/50 hover:bg-cloud hover:text-navy"
                          >
                            <Calendar
                              className="size-3.5 shrink-0 text-action"
                              aria-hidden="true"
                            />
                            <span>
                              {task.due_date
                                ? formatDue(task.due_date)
                                : "Atur tanggal"}
                            </span>
                          </button>
                        )}

                        {onEditTask && !isEditing ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(task.id);
                              setEditingTitle(task.title);
                            }}
                            aria-label={`Ubah judul ${task.title}`}
                            className="inline-flex size-11 items-center justify-center rounded-xl border border-line bg-white text-ink-muted transition-colors hover:border-line-strong hover:text-navy"
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </button>
                        ) : null}

                        {onDeleteTask ? (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(task)}
                            aria-label={`Hapus tugas ${task.title}`}
                            className="inline-flex size-11 items-center justify-center rounded-xl border border-line bg-white text-ink-muted transition-colors hover:border-danger hover:bg-danger-bg hover:text-danger"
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

          {/* Left column balance: Campus guide & Personal notes sit comfortably below tasks */}
          <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col justify-between gap-4 rounded-[24px] border border-line bg-white p-5 shadow-card">
              <div className="flex items-start gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-cloud text-action">
                  <FileText className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Panduan magang kampus
                  </h2>
                  <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
                    Unggah PDF (diproses langsung di perangkatmu) atau tempel
                    teks panduan magang kampusmu. Kami baca langkahnya lalu kamu
                    pilih mana yang masuk ke peta.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full rounded-pill"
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
                      Simpan tautan portal perusahaan, kontak HR, atau poin
                      pentingmu. Hanya kamu yang bisa melihatnya.
                    </p>
                  </div>
                </div>
                <label htmlFor="application-notes" className="sr-only">
                  Catatan pribadi lamaran
                </label>
                <textarea
                  id="application-notes"
                  rows={3}
                  maxLength={MAX_NOTES_LENGTH}
                  value={notesDraft}
                  onChange={(event) => setNotesDraft(event.target.value)}
                  disabled={savingNotes}
                  placeholder="Contoh: Portal karir, email HR, atau poin penting untuk wawancara…"
                  className="min-h-20 w-full resize-y rounded-xl border border-line bg-white px-3 py-2 font-body text-sm text-ink placeholder:text-ink-muted focus:border-action focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-ink-muted">
                    {isNotesDirty
                      ? "Belum disimpan"
                      : notes.trim()
                        ? "Tersimpan"
                        : "Opsional"}{" "}
                    · {notesDraft.length}/{MAX_NOTES_LENGTH}
                  </span>
                  <Button
                    type="submit"
                    size="sm"
                    variant={isNotesDirty ? "primary" : "outline"}
                    disabled={savingNotes || !isNotesDirty}
                    className="min-h-11 rounded-pill px-4"
                  >
                    {savingNotes ? "Menyimpan…" : "Simpan catatan"}
                  </Button>
                </div>
              </form>
            ) : null}
          </div>
        </div>

        {/* Right compact action column */}
        <aside className="flex flex-col gap-4">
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
                placeholder="Contoh: Minta tanda tangan dosen"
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
              className="min-h-11 w-full rounded-pill"
            >
              <Plus className="size-4" aria-hidden="true" />
              {adding ? "Menambahkan…" : "Tambah tugas"}
            </Button>
          </form>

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
                    onChange={(event) => {
                      const next = event.target.value;
                      if (next !== jobType) {
                        setPendingJobType(next);
                      }
                    }}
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
                    Menyesuaikan tugas bawaan (mis. surat pengantar untuk magang
                    wajib kuliah). Tugas yang sudah selesai tetap aman.
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-head text-base font-bold text-navy">
                Lanjut eksekusi
              </h2>
              <span className="rounded-pill bg-cloud px-2.5 py-0.5 font-mono text-xs font-semibold text-navy">
                {statusLabel(appStatus)}
              </span>
            </div>
            <p className="font-body text-xs leading-relaxed text-ink-muted">
              Kalau berkas sudah siap, perbarui tahap lamaranmu langsung di sini
              atau pantau di papan lamaran.
            </p>
            {quickStageAction && onChangeAppStatus ? (
              <Button
                type="button"
                variant="primary"
                disabled={updatingStatus}
                onClick={() => onChangeAppStatus(quickStageAction.target)}
                className="min-h-11 w-full rounded-pill"
              >
                {quickStageAction.label}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            ) : null}
            <Button
              asChild
              variant={quickStageAction && onChangeAppStatus ? "outline" : "primary"}
              className="min-h-11 w-full rounded-pill"
            >
              <Link href="/papan">
                Buka papan lamaran
                <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="min-h-11 w-full rounded-pill">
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

      {/* Confirmation dialog before deleting a task */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent
          data-testid="delete-task-dialog"
          className="sm:max-w-sm"
        >
          <DialogHeader>
            <DialogTitle className="pr-8 font-head text-navy">
              Hapus tugas ini?
            </DialogTitle>
            <DialogDescription>
              Tugas “{deleteTarget?.title}” akan dihapus dari peta persiapanmu.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-pill"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="rounded-pill"
              onClick={() => {
                if (deleteTarget && onDeleteTask) {
                  onDeleteTask(deleteTarget);
                }
                setDeleteTarget(null);
              }}
            >
              Ya, hapus tugas
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation dialog before changing job type & rebuilding template tasks */}
      <Dialog
        open={Boolean(pendingJobType)}
        onOpenChange={(open) => {
          if (!open) setPendingJobType(null);
        }}
      >
        <DialogContent
          data-testid="change-jobtype-dialog"
          className="sm:max-w-sm"
        >
          <DialogHeader>
            <DialogTitle className="pr-8 font-head text-navy">
              Ganti jalur ke {pendingJobType ? jobTypeLabel(pendingJobType) : ""}?
            </DialogTitle>
            <DialogDescription>
              Daftar tugas bawaan yang belum selesai akan disesuaikan dengan
              jalur baru. Tugas yang sudah selesai dan tugas buatanmu tetap
              aman.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-pill"
              onClick={() => setPendingJobType(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              className="rounded-pill"
              onClick={() => {
                if (pendingJobType && onChangeJobType) {
                  onChangeJobType(pendingJobType);
                }
                setPendingJobType(null);
              }}
            >
              Ya, ganti jalur
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

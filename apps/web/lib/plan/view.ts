/** Helpers for the preparation map screen (S4, docs/06 §7). */

import type { TimelineItem } from "@/components/domain/route-timeline";
import type { PlanTask } from "@/lib/api/client";

export const MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

export function parseISODate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "12 Nov" — short Indonesian date, "Tanpa tanggal" when missing. */
export function formatDue(value: string | null | undefined): string {
  const date = parseISODate(value);
  if (!date) return "Tanpa tanggal";
  return `${date.getDate()} ${MONTHS_ID[date.getMonth()]}`;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000);
}

export function isUrgent(task: PlanTask, today: Date): boolean {
  if (task.status === "done") return false;
  const due = parseISODate(task.due_date ?? null);
  if (!due) return false;
  return daysBetween(today, due) < 3;
}

export function progressOf(tasks: PlanTask[]): {
  done: number;
  total: number;
  percent: number;
} {
  const total = tasks.length;
  const done = tasks.filter((task) => task.status === "done").length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

export const SOURCE_LABEL: Record<string, string> = {
  template: "Dari templat",
  gap: "Dari syarat yang belum terpenuhi",
  guide: "Dari panduan yang kamu tempel",
  user: "Tugasmu",
};

export function sourceLabel(source: string): string {
  return SOURCE_LABEL[source] ?? source;
}

/** Student-friendly badge: hides internal "Dari templat" clutter on default tasks. */
export function visibleSourceBadge(source: string): string | null {
  switch (source) {
    case "template":
      return null;
    case "gap":
      return "Dari cek kelayakan";
    case "guide":
      return "Dari panduan kampus";
    case "user":
      return "Tugas pribadimu";
    default:
      return null;
  }
}

function labelFor(date: Date, tasks: PlanTask[]): string {
  const sameDay = tasks.filter((task) => {
    const due = parseISODate(task.due_date ?? null);
    return due !== null && daysBetween(date, due) === 0;
  });
  if (sameDay.length === 1) {
    return sameDay[0].title;
  }
  if (sameDay.length > 1) return `${sameDay.length} tugas`;
  return "Tugas";
}

/**
 * Route milestones: today → up to three upcoming task dates → the deadline.
 * Half-open or finished milestones before today stay out of the route.
 */
export function timelineFor(
  tasks: PlanTask[],
  deadline: string | null | undefined,
  today: Date,
): TimelineItem[] {
  const base = startOfDay(today);
  const items: TimelineItem[] = [
    { key: "today", label: "Hari ini", date: formatDue(isoOf(base)), state: "now" },
  ];

  const upcoming = Array.from(
    new Set(
      tasks
        .filter((task) => task.status !== "done")
        .map((task) => task.due_date ?? null)
        .filter((value): value is string => Boolean(value)),
    ),
  )
    .map((value) => parseISODate(value) as Date)
    .filter((date) => daysBetween(base, date) > 0)
    .sort((a, b) => a.getTime() - b.getTime())
    .slice(0, 3);

  for (const date of upcoming) {
    const iso = isoOf(date);
    items.push({
      key: `due-${iso}`,
      label: labelFor(date, tasks),
      date: formatDue(iso),
      state: "next",
    });
  }

  const deadlineDate = parseISODate(deadline ?? null);
  if (deadlineDate) {
    const iso = isoOf(deadlineDate);
    if (!items.some((item) => item.key === `due-${iso}`)) {
      items.push({
        key: "deadline",
        label: "Tenggat lamaran",
        date: formatDue(iso),
        state: "next",
      });
    }
  }
  return items;
}

export function isoOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function countdownLabel(
  deadline: string | null | undefined,
  today: Date,
): string | null {
  const target = parseISODate(deadline ?? null);
  if (!target) return null;
  const diff = daysBetween(today, target);
  if (diff > 0) return `H-${diff}`;
  if (diff === 0) return "Hari ini";
  return `Lewat ${Math.abs(diff)} hari`;
}
/**
 * Pure RFC 5545 (.ics) calendar generator for INTERNSYNC preparation plans.
 * Runs 100% locally in the browser with zero external dependencies.
 */

import type { PlanTask } from "@/lib/api/client";
import { parseISODate, sourceLabel } from "@/lib/plan/view";

export type PlanIcsInput = {
  postingId: string;
  title: string | null;
  company: string | null;
  deadline: string | null;
  tasks: PlanTask[];
  now?: Date;
};

export type PlanIcsResult = {
  filename: string;
  content: string;
  eventCount: number;
};

const MAX_ICS_LINE_OCTETS = 75;
const UTF8_ENCODER = new TextEncoder();

/** Escape text values per RFC 5545 section 3.3.11. */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/** Fold content lines exceeding 75 UTF-8 octets per RFC 5545 section 3.1. */
export function foldIcsLine(line: string): string {
  if (UTF8_ENCODER.encode(line).length <= MAX_ICS_LINE_OCTETS) {
    return line;
  }

  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;

  for (const char of line) {
    const charBytes = UTF8_ENCODER.encode(char).length;
    const limit = chunks.length === 0 ? MAX_ICS_LINE_OCTETS : MAX_ICS_LINE_OCTETS - 1;
    if (currentBytes + charBytes > limit && current.length > 0) {
      chunks.push(current);
      current = char;
      currentBytes = charBytes;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks.join("\r\n ");
}

function formatIcsDate(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

function nextDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
}

function formatUtcTimestamp(date: Date): string {
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function slugifyFilename(title: string | null, company: string | null): string {
  const parts = [title, company]
    .filter((item): item is string => Boolean(item && item.trim()))
    .join(" ");
  const slug = parts
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug ? `jadwal-${slug}.ics` : "jadwal-persiapan-internsync.ics";
}

function sanitizeUidToken(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned || "item";
}

function postingLabel(title: string | null, company: string | null): string {
  const cleanTitle = title?.trim() || "Lamaran magang";
  const cleanCompany = company?.trim();
  return cleanCompany ? `${cleanTitle} (${cleanCompany})` : cleanTitle;
}

function buildAllDayEvent({
  uid,
  dtStamp,
  date,
  summary,
  description,
  alarmDescription,
}: {
  uid: string;
  dtStamp: string;
  date: Date;
  summary: string;
  description: string;
  alarmDescription: string;
}): string[] {
  const start = formatIcsDate(date);
  const end = formatIcsDate(nextDay(date));

  return [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(alarmDescription)}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "END:VEVENT",
  ];
}

/** Count how many calendar events can be exported from this plan. */
export function countExportableEvents(
  deadline: string | null | undefined,
  tasks: PlanTask[],
): number {
  let count = parseISODate(deadline ?? null) ? 1 : 0;
  for (const task of tasks) {
    if (task.status === "done") continue;
    if (parseISODate(task.due_date ?? null)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Build an RFC 5545 calendar payload containing the application deadline and all
 * unfinished tasks with due dates. Returns `null` if there are zero dated events.
 */
export function buildPlanIcs(input: PlanIcsInput): PlanIcsResult | null {
  const now = input.now ?? new Date();
  const dtStamp = formatUtcTimestamp(now);
  const label = postingLabel(input.title, input.company);
  const safePostingId = sanitizeUidToken(input.postingId);

  const eventLines: string[] = [];
  let eventCount = 0;

  const deadlineDate = parseISODate(input.deadline);
  const pendingTasks = input.tasks.filter((task) => task.status !== "done");

  if (deadlineDate) {
    const descParts = [
      `Tenggat lamaran untuk ${label}.`,
      pendingTasks.length > 0
        ? `Masih ada ${pendingTasks.length} tugas persiapan yang belum selesai.`
        : "Semua tugas persiapan sudah ditandai selesai.",
      "Diekspor dari Peta Persiapan INTERNSYNC.",
    ];
    eventLines.push(
      ...buildAllDayEvent({
        uid: `internsync-${safePostingId}-deadline@internsync.id`,
        dtStamp,
        date: deadlineDate,
        summary: `Tenggat lamaran: ${label}`,
        description: descParts.join("\n"),
        alarmDescription: `Besok tenggat lamaran ${label}`,
      }),
    );
    eventCount += 1;
  }

  for (const task of pendingTasks) {
    const dueDate = parseISODate(task.due_date ?? null);
    if (!dueDate) continue;

    const descParts = [
      `Posisi: ${label}`,
      `Sumber tugas: ${sourceLabel(task.source)}`,
    ];
    if (task.description?.trim()) {
      descParts.push(`Catatan: ${task.description.trim()}`);
    }
    descParts.push("Diekspor dari Peta Persiapan INTERNSYNC.");

    eventLines.push(
      ...buildAllDayEvent({
        uid: `internsync-${safePostingId}-task-${sanitizeUidToken(task.id)}@internsync.id`,
        dtStamp,
        date: dueDate,
        summary: `${task.title} (${label})`,
        description: descParts.join("\n"),
        alarmDescription: `Besok jadwal tugas: ${task.title}`,
      }),
    );
    eventCount += 1;
  }

  if (eventCount === 0) {
    return null;
  }

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//INTERNSYNC//Peta Persiapan Magang//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(`INTERNSYNC: ${label}`)}`,
    ...eventLines,
    "END:VCALENDAR",
  ];

  const content = `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
  return {
    filename: slugifyFilename(input.title, input.company),
    content,
    eventCount,
  };
}

/** Trigger a browser download of the generated .ics file. */
export function downloadPlanIcs(
  input: PlanIcsInput,
): { filename: string; eventCount: number } | null {
  const built = buildPlanIcs(input);
  if (!built) return null;

  const blob = new Blob([built.content], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = built.filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { filename: built.filename, eventCount: built.eventCount };
}

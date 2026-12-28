/** Deterministic urgent-deadline filter for /beranda focus strip (UX-18). */

import type { RecentApplication } from "@/app/(app)/beranda/_components/beranda-summary";

const PRE_APPLY_STATUSES = new Set(["saved", "preparing", "ready"]);
const URGENT_WINDOW_DAYS = 3;

export type UrgentApplication = RecentApplication & {
  daysLeft: number;
};

function parseIsoDay(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(year, month, day);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function startOfLocalDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

/**
 * Returns pre-submission applications whose deadline falls within [0, 3] days
 * from `today`, sorted by closest deadline first.
 */
export function filterUrgentApplications(
  apps: readonly RecentApplication[],
  today: Date = new Date(),
): UrgentApplication[] {
  const base = startOfLocalDay(today).getTime();
  const msPerDay = 24 * 60 * 60 * 1000;
  const urgent: UrgentApplication[] = [];

  for (const app of apps) {
    if (!app.deadline || !PRE_APPLY_STATUSES.has(app.status)) continue;
    const due = parseIsoDay(app.deadline);
    if (!due) continue;
    const daysLeft = Math.round((due.getTime() - base) / msPerDay);
    if (daysLeft >= 0 && daysLeft <= URGENT_WINDOW_DAYS) {
      urgent.push({ ...app, daysLeft });
    }
  }

  return urgent.sort((a, b) => a.daysLeft - b.daysLeft);
}

export function urgentCountdownLabel(daysLeft: number): string {
  if (daysLeft <= 0) return "Hari ini";
  if (daysLeft === 1) return "Besok";
  return `${daysLeft} hari lagi`;
}

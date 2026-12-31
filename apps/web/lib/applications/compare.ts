/**
 * Pure deterministic helpers for comparing 2-3 applications side by side on /papan (MAT-21).
 */

import type { BoardCard } from "@/components/domain/application-card";
import { deadlineNote } from "@/components/domain/application-card";
import { formatIndonesianDate } from "@/lib/api/fields";
import { statusLabel } from "@/lib/applications/status";
import { formatNumber } from "@/lib/eligibility/view";

export const MIN_COMPARE = 2;
export const MAX_COMPARE = 3;

export type PostingCompareMeta = {
  workMode: string | null;
  durationMonths: number | null;
  location: string | null;
};

export type EligibilityCompareMeta = {
  eligibilityOverall: string | null;
  skillScore: number | null;
  hasSkillCriteria: boolean;
};

type RawField = {
  value?: unknown;
  status?: unknown;
};

function readRequirementField(
  requirements: unknown,
  key: string,
): RawField | null {
  if (!requirements || typeof requirements !== "object") return null;
  const entry = (requirements as Record<string, unknown>)[key];
  if (!entry || typeof entry !== "object") return null;
  return entry as RawField;
}

/** Extract work_mode, duration_months, and location safely from postings.requirements JSONB. */
export function extractPostingCompareMeta(
  requirements: unknown,
): PostingCompareMeta {
  const workField = readRequirementField(requirements, "work_mode");
  const workMode =
    workField &&
    workField.status !== "tidak_disebutkan" &&
    typeof workField.value === "string" &&
    workField.value.trim()
      ? workField.value.trim().toLowerCase()
      : null;

  const durationField = readRequirementField(requirements, "duration_months");
  let durationMonths: number | null = null;
  if (durationField && durationField.status !== "tidak_disebutkan") {
    const raw = durationField.value;
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
      durationMonths = raw;
    } else if (typeof raw === "string") {
      const parsed = Number(raw.replace(",", "."));
      if (Number.isFinite(parsed) && parsed > 0) {
        durationMonths = parsed;
      }
    }
  }

  const locationField = readRequirementField(requirements, "location");
  const location =
    locationField &&
    locationField.status !== "tidak_disebutkan" &&
    typeof locationField.value === "string" &&
    locationField.value.trim()
      ? locationField.value.trim()
      : null;

  return { workMode, durationMonths, location };
}

/** Extract deterministic eligibility summary safely from eligibility_runs.result JSONB. */
export function extractEligibilityCompareMeta(
  result: unknown,
): EligibilityCompareMeta {
  if (!result || typeof result !== "object") {
    return { eligibilityOverall: null, skillScore: null, hasSkillCriteria: false };
  }
  const obj = result as Record<string, unknown>;
  const eligibilityOverall =
    typeof obj.overall === "string" && obj.overall.trim()
      ? obj.overall.trim()
      : null;

  const breakdown = Array.isArray(obj.skill_breakdown) ? obj.skill_breakdown : [];
  const hasSkillCriteria = breakdown.length > 0;

  let skillScore: number | null = null;
  if (
    hasSkillCriteria &&
    typeof obj.skill_score === "number" &&
    Number.isFinite(obj.skill_score)
  ) {
    skillScore = Math.max(0, Math.min(1, obj.skill_score));
  }

  return { eligibilityOverall, skillScore, hasSkillCriteria };
}

/** Toggle card selection for comparison with deterministic max-3 cap. */
export function toggleCompareSelection(
  current: string[],
  id: string,
  max = MAX_COMPARE,
): { next: string[]; limitReached: boolean } {
  if (current.includes(id)) {
    return {
      next: current.filter((item) => item !== id),
      limitReached: false,
    };
  }
  if (current.length >= max) {
    return { next: current, limitReached: true };
  }
  return { next: [...current, id], limitReached: false };
}

export function formatWorkModeLabel(mode: string | null | undefined): string {
  switch ((mode ?? "").toLowerCase()) {
    case "remote":
      return "Remote (WFH)";
    case "hybrid":
      return "Hybrid";
    case "onsite":
      return "Onsite (WFO)";
    default:
      return "Tidak disebutkan";
  }
}

export function formatDurationLabel(
  months: number | null | undefined,
): string {
  if (typeof months !== "number" || !Number.isFinite(months) || months <= 0) {
    return "Tidak disebutkan";
  }
  const formatted = Number.isInteger(months)
    ? String(months)
    : formatNumber(String(months));
  return `${formatted} bulan`;
}

export function formatEligibilitySummary(
  overall: string | null | undefined,
): { label: string; tone: "ok" | "warn" | "danger" | "neutral" } {
  switch (overall) {
    case "layak":
      return { label: "Memenuhi", tone: "ok" };
    case "perlu_upaya":
      return { label: "Perlu upaya", tone: "warn" };
    case "belum_layak":
      return { label: "Belum memenuhi", tone: "danger" };
    case "perlu_dicek":
    case "perlu_verifikasi":
      return { label: "Perlu dicek", tone: "warn" };
    default:
      return { label: "Belum dicek", tone: "neutral" };
  }
}

export function formatSkillScoreSummary(card: BoardCard): {
  label: string;
  percent: number | null;
} {
  if (!card.eligibilityOverall) {
    return { label: "Belum dicek", percent: null };
  }
  if (!card.hasSkillCriteria || card.skillScore === null || card.skillScore === undefined) {
    return { label: "Tidak disebutkan", percent: null };
  }
  const percent = Math.round(card.skillScore * 100);
  return { label: `${percent}%`, percent };
}

export function formatDeadlineSummary(
  deadline: string | null,
  today: Date,
): { dateText: string; relativeText: string; warn: boolean } {
  if (!deadline) {
    return {
      dateText: "Tenggat belum disebutkan",
      relativeText: "",
      warn: false,
    };
  }
  const note = deadlineNote(deadline, today);
  return {
    dateText: formatIndonesianDate(deadline),
    relativeText: note.text,
    warn: note.warn,
  };
}

export function formatProgressSummary(card: BoardCard): {
  label: string;
  percent: number;
} {
  const percent = card.total > 0 ? Math.round((card.done / card.total) * 100) : 0;
  const label =
    card.total === 0
      ? "Belum ada tugas"
      : `${card.done}/${card.total} tugas (${percent}%)`;
  return { label, percent };
}

export function formatStageLabel(card: BoardCard): string {
  return statusLabel(card.status);
}

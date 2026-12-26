/** Helpers for the eligibility screen (S3, docs/06 §7). */

import type { StatusTone } from "@/components/domain/status-chip";
import type { EligibilityRun } from "@/lib/api/client";
import {
  actionText,
  criterionLabel,
  overallText,
  overallTitle,
  reasonText,
  viaText,
} from "@/lib/copy/eligibility";

export type CriterionView = {
  key: string;
  tone: StatusTone;
  title: string;
  reason: string;
  action: { label: string; href: string } | null;
  requirement: string;
  profileValue: string;
  status: EligibilityRun["criteria"][number]["status"];
};

export type SkillRow = {
  skill: string;
  weight: number;
  match: number;
  via: string;
  viaLabel: string;
};

export function toneForStatus(
  status: EligibilityRun["criteria"][number]["status"],
): StatusTone {
  switch (status) {
    case "pass":
      return "ok";
    case "fail":
      return "danger";
    case "not_applicable":
      return "neutral";
    default:
      return "warn";
  }
}

/** Where a follow-up action leads. Everything else becomes a plan task. */
export function actionHref(code: string, postingId: string): string {
  if (code === "complete_profile") return "/mulai";
  if (code === "choose_other_posting" || code === "consider_other_posting") {
    return "/";
  }
  return `/peta/${postingId}`;
}

export function criteriaView(
  run: EligibilityRun,
  postingId: string,
): CriterionView[] {
  return run.criteria.map((item) => {
    const action = actionText(item.action_code ?? null);
    const isDocument = item.criterion.startsWith("document:");
    return {
      key: item.criterion,
      tone: toneForStatus(item.status),
      title: criterionLabel(item.criterion),
      reason: reasonText(item.reason_code, {
        profile: formatNumber(item.profile_value),
        requirement: formatNumber(item.requirement),
      }),
      action: action
        ? { label: action, href: actionHref(item.action_code ?? "", postingId) }
        : null,
      // Document codes ("cv") are internal; the label already names the document.
      requirement: isDocument ? "" : formatNumber(item.requirement),
      profileValue: isDocument ? "" : formatNumber(item.profile_value),
      status: item.status,
    };
  });
}

/** Indonesian decimal comma for numbers that came from the posting or profile. */
export function formatNumber(text: string): string {
  return text.replace(/(\d)\.(\d)/g, "$1,$2");
}

export function skillRows(run: EligibilityRun): SkillRow[] {
  return run.skill_breakdown.map((item) => ({
    skill: item.skill,
    weight: item.weight,
    match: item.match,
    via: item.via,
    viaLabel: viaText(item.via),
  }));
}

export function banner(run: EligibilityRun): {
  tone: StatusTone;
  title: string;
  description: string;
} {
  const tone: StatusTone =
    run.overall === "layak"
      ? "ok"
      : run.overall === "belum_layak"
        ? "danger"
        : "warn";
  return {
    tone,
    title: overallTitle(run.overall),
    description: overallText(run.overall),
  };
}

/** True only when the user has not filled any evaluated profile field yet.
 *  Prevents locking out the entire ledger when only one optional field (e.g. IPK) is blank. */
export function profileIsEmpty(run: EligibilityRun): boolean {
  const evaluated = run.criteria.filter(
    (item) =>
      item.reason_code !== "requirement_not_stated" &&
      item.status !== "not_applicable",
  );
  if (evaluated.length === 0) return false;
  return evaluated.every((item) => item.reason_code === "profile_missing");
}

export function skillScorePercent(score: number): number {
  return Math.round(Math.max(0, Math.min(1, score)) * 100);
}

export function matchPercent(match: number): number {
  return Math.round(Math.max(0, Math.min(1, match)) * 100);
}
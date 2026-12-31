/** Helpers for the eligibility screen (S3, docs/06 §7, docs/22 Step 2). */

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

const STATIC_BLOCKER_CRITERIA = new Set([
  "min_semester",
  "accepted_majors",
  "min_gpa",
]);

export type CriterionView = {
  key: string;
  tone: StatusTone;
  title: string;
  reason: string;
  action: { label: string; href: string } | null;
  requirement: string;
  profileValue: string;
  status: EligibilityRun["criteria"][number]["status"];
  reasonCode: string;
  /** True when the job posting did not specify this requirement (neutral, excluded from penalty math). */
  isUnstated: boolean;
  /** True when a hard profile attribute (semester/major/GPA) failed and cannot be fixed by a task checklist. */
  isProfileBlocker: boolean;
};

export type SkillRow = {
  skill: string;
  weight: number;
  priorityLabel: "Skill utama" | "Skill pendukung";
  match: number;
  via: string;
  viaLabel: string;
};

export function toneForStatus(
  status: EligibilityRun["criteria"][number]["status"],
  reasonCode?: string,
): StatusTone {
  if (reasonCode === "requirement_not_stated") {
    return "neutral";
  }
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

/** Human-friendly label replacing raw numeric weights (0.50 / 0.20) for non-IT students. */
export function skillPriorityLabel(
  weight: number,
): "Skill utama" | "Skill pendukung" {
  return weight >= 0.4 ? "Skill utama" : "Skill pendukung";
}

/** Where a follow-up action leads. Unactionable profile blockers route to /lowongan, profile gaps to /akun. */
export function actionHref(code: string, postingId: string): string {
  if (code === "complete_profile") return "/akun#edit-profil";
  if (
    code === "wait_semester" ||
    code === "choose_other_posting" ||
    code === "consider_other_posting"
  ) {
    return "/lowongan";
  }
  return `/peta/${postingId}`;
}

export function criteriaView(
  run: EligibilityRun,
  postingId: string,
): CriterionView[] {
  return run.criteria.map((item) => {
    const isUnstated =
      item.status === "not_applicable" ||
      item.reason_code === "requirement_not_stated";
    const action = actionText(item.action_code ?? null);
    const isDocument = item.criterion.startsWith("document:");
    return {
      key: item.criterion,
      tone: toneForStatus(item.status, item.reason_code),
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
      reasonCode: item.reason_code,
      isUnstated,
      isProfileBlocker:
        item.status === "fail" && STATIC_BLOCKER_CRITERIA.has(item.criterion),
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
    priorityLabel: skillPriorityLabel(item.weight),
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

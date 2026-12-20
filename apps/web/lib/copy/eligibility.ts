/**
 * Salinan Indonesia untuk hasil kelayakan (docs/10 4.4).
 *
 * Sumber tunggal: `copy/eligibility.json` di akar repo, disalin ke
 * `eligibility.data.json` lewat `pnpm sync:copy`. Tes memastikan salinan ini
 * tidak menyimpang dari sumbernya.
 */

import data from "./eligibility.data.json";

type Section =
  | "overall"
  | "overall_title"
  | "criteria"
  | "documents"
  | "reasons"
  | "actions"
  | "via";

type CopyData = Record<Section, Record<string, string>>;

const copy = data as CopyData;

export const eligibilityCopy = copy;

function dash(value: string | undefined): string {
  return value && value.trim() ? value : "—";
}

export function overallText(overall: string): string {
  return copy.overall[overall] ?? "";
}

export function overallTitle(overall: string): string {
  return copy.overall_title[overall] ?? "";
}

export function reasonText(
  code: string,
  values: { profile?: string; requirement?: string } = {},
): string {
  const template = copy.reasons[code];
  if (!template) return "";
  return template
    .replaceAll("{p}", dash(values.profile))
    .replaceAll("{r}", dash(values.requirement));
}

export function actionText(code?: string | null): string | null {
  if (!code) return null;
  return copy.actions[code] ?? null;
}

export function viaText(via: string): string {
  return copy.via[via] ?? "";
}

export function criterionLabel(criterion: string): string {
  if (criterion.startsWith("document:")) {
    const doc = criterion.split(":", 2)[1] ?? "";
    return (
      copy.documents[doc] ??
      doc.replaceAll("_", " ").replace(/^./, (char) => char.toUpperCase())
    );
  }
  return (
    copy.criteria[criterion] ??
    criterion.replaceAll("_", " ").replace(/^./, (char) => char.toUpperCase())
  );
}

export function explain(value: {
  criterion: string;
  reason_code: string;
  requirement?: string;
  profile_value?: string;
  action_code?: string | null;
}): { criterion: string; reason: string; action: string | null } {
  return {
    criterion: criterionLabel(value.criterion),
    reason: reasonText(value.reason_code, {
      profile: value.profile_value,
      requirement: value.requirement,
    }),
    action: actionText(value.action_code),
  };
}
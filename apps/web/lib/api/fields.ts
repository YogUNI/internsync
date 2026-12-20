/** Field metadata and pure helpers for the review sheet (docs/06 S2). */

import type { Correction, FieldView, RequirementsResult } from "./client";
import type { StatusTone } from "@/components/domain/status-chip";

export const FIELD_ORDER = [
  "position",
  "company",
  "field_area",
  "location",
  "work_mode",
  "duration_months",
  "start_date",
  "deadline",
  "min_semester",
  "accepted_majors",
  "min_gpa",
  "required_documents",
  "required_skills",
  "preferred_skills",
  "program_type",
  "benefits",
  "contact",
] as const;

export type FieldName = (typeof FIELD_ORDER)[number];

export const FIELD_LABELS: Record<FieldName, string> = {
  position: "Posisi",
  company: "Perusahaan",
  field_area: "Bidang",
  location: "Lokasi",
  work_mode: "Cara kerja",
  duration_months: "Durasi (bulan)",
  start_date: "Mulai",
  deadline: "Batas akhir",
  min_semester: "Semester minimum",
  accepted_majors: "Jurusan",
  min_gpa: "IPK minimum",
  required_documents: "Dokumen wajib",
  required_skills: "Keterampilan wajib",
  preferred_skills: "Keterampilan diutamakan",
  program_type: "Jenis program",
  benefits: "Benefit",
  contact: "Kontak",
};

export const LIST_FIELDS = new Set<FieldName>([
  "accepted_majors",
  "required_documents",
  "required_skills",
  "preferred_skills",
  "benefits",
]);

export const NUMBER_FIELDS = new Set<FieldName>(["min_gpa", "duration_months"]);

export const DATE_FIELDS = new Set<FieldName>(["deadline", "start_date"]);

export const MAX_CORRECTIONS = 17;

export function fieldEntries(
  result: RequirementsResult,
): { name: FieldName; label: string; field: FieldView }[] {
  return FIELD_ORDER.map((name) => ({
    name,
    label: FIELD_LABELS[name],
    field: result[name] ?? { status: "tidak_disebutkan" },
  }));
}

export function statusMeta(status: FieldView["status"]): {
  tone: StatusTone;
  label: string;
} {
  switch (status) {
    case "ditemukan":
      return { tone: "ok", label: "Ditemukan" };
    case "ambigu":
      return { tone: "warn", label: "Perlu dicek" };
    default:
      return { tone: "neutral", label: "Tidak disebutkan" };
  }
}

export function displayValue(field: FieldView): string {
  const value = field.value;
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  if (Array.isArray(value)) {
    return value.length ? value.join(", ") : "—";
  }
  return String(value);
}

export function quoteOf(field: FieldView): string | undefined {
  const quote = field.evidence?.[0]?.quote;
  return quote && quote.trim() ? quote : undefined;
}

/** Turn a form string into the typed value the API expects. */
export function parseInput(name: FieldName, raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (LIST_FIELDS.has(name)) {
    return trimmed
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (NUMBER_FIELDS.has(name)) {
    const number = Number(trimmed.replace(",", "."));
    return Number.isFinite(number) ? number : null;
  }
  if (name === "min_semester") {
    if (trimmed.toLowerCase() === "akhir") return "akhir";
    const number = Number(trimmed);
    return Number.isFinite(number) ? number : null;
  }
  return trimmed;
}

export function inputValueOf(name: FieldName, field: FieldView): string {
  const value = field.value;
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.join(", ");
  if (name === "min_gpa" && typeof value === "number") {
    return String(value);
  }
  return String(value);
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * Corrections are the edited fields only; untouched fields keep their evidence.
 * An empty input becomes `null` (clears the field).
 */
export function buildCorrections(
  result: RequirementsResult,
  draft: Partial<Record<FieldName, unknown>>,
): Correction[] {
  const corrections: Correction[] = [];
  for (const name of FIELD_ORDER) {
    if (!(name in draft)) continue;
    const original = result[name]?.value ?? null;
    const next = draft[name] === "" ? null : (draft[name] ?? null);
    if (sameValue(original, next)) continue;
    corrections.push({ field: name, new_value: next });
  }
  return corrections;
}

export type HighlightSpan = { id: string; start: number; end: number };

/**
 * Evidence offsets come from the cleaned text, so they are only usable when the
 * caller still holds that exact text.
 */
export function buildHighlights(
  result: RequirementsResult,
  sourceText: string,
): HighlightSpan[] {
  if (!sourceText) return [];
  const spans: HighlightSpan[] = [];
  for (const name of FIELD_ORDER) {
    for (const evidence of result[name]?.evidence ?? []) {
      const quote = evidence.quote ?? "";
      if (!quote.trim()) continue;
      let start = evidence.start ?? -1;
      let end = evidence.end ?? -1;
      if (
        start < 0 ||
        end <= start ||
        end > sourceText.length ||
        sourceText.slice(start, end) !== quote
      ) {
        const found = sourceText.indexOf(quote);
        if (found < 0) continue;
        start = found;
        end = found + quote.length;
      }
      spans.push({ id: name, start, end });
    }
  }
  return spans;
}
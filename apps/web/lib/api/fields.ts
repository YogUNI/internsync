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

export type FieldGroupKey = "ringkasan" | "kelayakan" | "tambahan";

export type FieldGroup = {
  key: FieldGroupKey;
  title: string;
  subtitle: string;
  usedForEligibility?: boolean;
  fields: readonly FieldName[];
};

export const FIELD_GROUPS: readonly FieldGroup[] = [
  {
    key: "ringkasan",
    title: "Ringkasan posisi",
    subtitle: "Identitas peran, lokasi, jadwal, dan batas pendaftaran.",
    fields: [
      "position",
      "company",
      "field_area",
      "location",
      "work_mode",
      "duration_months",
      "start_date",
      "deadline",
      "program_type",
    ],
  },
  {
    key: "kelayakan",
    title: "Syarat kelayakan & dokumen",
    subtitle: "Bidang ini langsung dicocokkan dengan profilmu oleh mesin aturan.",
    usedForEligibility: true,
    fields: [
      "min_semester",
      "accepted_majors",
      "min_gpa",
      "required_documents",
      "required_skills",
      "preferred_skills",
    ],
  },
  {
    key: "tambahan",
    title: "Benefit & kontak",
    subtitle: "Informasi pendukung untuk pertimbangan dan pengiriman lamaran.",
    fields: ["benefits", "contact"],
  },
] as const;

export const ELIGIBILITY_FIELDS = new Set<FieldName>([
  "min_semester",
  "accepted_majors",
  "min_gpa",
  "required_documents",
  "required_skills",
  "preferred_skills",
]);

const ID_MONTHS = [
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

const DOCUMENT_LABELS: Record<string, string> = {
  cv: "CV",
  portofolio: "Portofolio",
  portfolio: "Portofolio",
  transkrip: "Transkrip nilai",
  khs: "KHS",
  surat_pengantar: "Surat pengantar",
  surat_lamaran: "Surat lamaran",
  motivation_letter: "Motivation letter",
  cover_letter: "Cover letter",
  ktm: "KTM",
  ktp: "KTP",
  skck: "SKCK",
  sertifikat: "Sertifikat",
};

const WORK_MODE_LABELS: Record<string, string> = {
  onsite: "WFO (di kantor)",
  wfo: "WFO (di kantor)",
  hybrid: "Hybrid",
  remote: "Remote (WFH)",
  wfh: "Remote (WFH)",
};

export const PROGRAM_TYPE_LABELS: Record<string, string> = {
  mandiri: "Magang mandiri",
  wajib_kuliah: "Magang wajib kuliah / KP",
  program_resmi: "Program resmi (MSIB / Magang BUMN)",
  tidak_jelas: "Belum jelas",
};

export type ValidJobType = "mandiri" | "wajib_kuliah" | "program_resmi" | "tidak_jelas";

const VALID_JOB_TYPES = new Set<string>([
  "mandiri",
  "wajib_kuliah",
  "program_resmi",
  "tidak_jelas",
]);

export function effectiveJobType(
  result: RequirementsResult,
  draft: Partial<Record<FieldName, unknown>> = {},
): ValidJobType {
  const raw =
    "program_type" in draft ? draft.program_type : result.program_type?.value;
  if (typeof raw === "string") {
    const normalized = raw.trim().toLowerCase();
    if (VALID_JOB_TYPES.has(normalized)) {
      return normalized as ValidJobType;
    }
  }
  return "tidak_jelas";
}

export function formatIndonesianDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return iso;
  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const month = ID_MONTHS[monthIndex];
  if (!month || !Number.isFinite(day)) return iso;
  return `${day} ${month} ${year}`;
}

export function formatDocumentItem(raw: string): string {
  const key = raw.trim().toLowerCase().replace(/\s+/g, "_");
  return DOCUMENT_LABELS[key] ?? raw.trim();
}

export function listItemsOf(name: FieldName, field: FieldView): string[] | null {
  if (!Array.isArray(field.value) || field.value.length === 0) return null;
  return field.value
    .map((item) => {
      const text = String(item).trim();
      if (!text) return "";
      return name === "required_documents" ? formatDocumentItem(text) : text;
    })
    .filter(Boolean);
}

/** Human-friendly Indonesian display value for S2 Lembar Bedah (docs/06 §11). */
export function formatFieldValue(name: FieldName, field: FieldView): string {
  const value = field.value;
  if (value === null || value === undefined || value === "") {
    return "Belum disebutkan";
  }
  if (Array.isArray(value)) {
    const items = listItemsOf(name, field);
    return items && items.length > 0 ? items.join(", ") : "Belum disebutkan";
  }
  if (DATE_FIELDS.has(name)) {
    return formatIndonesianDate(String(value));
  }
  if (name === "min_gpa") {
    const numeric = typeof value === "number" ? value : Number(String(value).replace(",", "."));
    if (Number.isFinite(numeric)) {
      return numeric.toFixed(2).replace(".", ",");
    }
  }
  if (name === "min_semester") {
    if (String(value).toLowerCase() === "akhir") return "Semester akhir";
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return `Minimal semester ${numeric}`;
  }
  if (name === "duration_months") {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return `${numeric} bulan`;
  }
  if (name === "work_mode") {
    const mapped = WORK_MODE_LABELS[String(value).trim().toLowerCase()];
    if (mapped) return mapped;
  }
  if (name === "program_type") {
    const mapped = PROGRAM_TYPE_LABELS[String(value).trim().toLowerCase()];
    if (mapped) return mapped;
  }
  return String(value);
}

export type FieldSummary = {
  total: number;
  found: number;
  ambiguous: number;
  missing: number;
  edited: number;
};

export function summarizeFields(
  result: RequirementsResult,
  draft: Partial<Record<FieldName, unknown>> = {},
): FieldSummary {
  let found = 0;
  let ambiguous = 0;
  let missing = 0;
  let edited = 0;

  for (const name of FIELD_ORDER) {
    const original = result[name] ?? { status: "tidak_disebutkan" as const };
    let status = original.status ?? "tidak_disebutkan";
    if (name in draft) {
      const next = draft[name] === "" ? null : (draft[name] ?? null);
      if (JSON.stringify(original.value ?? null) !== JSON.stringify(next)) {
        edited += 1;
      }
      status = next === null ? "tidak_disebutkan" : "ditemukan";
    }
    if (status === "ditemukan") found += 1;
    else if (status === "ambigu") ambiguous += 1;
    else missing += 1;
  }

  return {
    total: FIELD_ORDER.length,
    found,
    ambiguous,
    missing,
    edited,
  };
}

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
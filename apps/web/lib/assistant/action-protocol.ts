/**
 * Typed Zod Action Protocol for the INTERNSYNC Conversational Assistant (MAT-18, MAT-23).
 *
 * Enforces 3 safety levels before any client state or Supabase mutation occurs:
 * - read_navigate: instant read / route navigation
 * - write_undoable: non-destructive mutation with 1-click Undo snapshot
 * - sensitive_confirm: explicit confirmation required (withdrawn, delete, export)
 */

import { z } from "zod";

export const ASSISTANT_INTENTS = [
  "update_profile",
  "add_experience",
  "extract_posting",
  "check_eligibility",
  "list_urgent",
  "move_application",
  "toggle_task",
  "check_plan",
  "navigate",
  "start_practice",
  "search_opportunities",
  "customize_portfolio",
  "explain_feature",
  "undo_last_action",
  "career_consult",
  "out_of_scope",
] as const;

export const AssistantIntentSchema = z.enum(ASSISTANT_INTENTS);
export type AssistantIntent = z.infer<typeof AssistantIntentSchema>;

export const ActionSafetySchema = z.enum([
  "read_navigate",
  "write_undoable",
  "sensitive_confirm",
]);
export type ActionSafety = z.infer<typeof ActionSafetySchema>;

export const SlangReplacementSchema = z.object({
  source: z.string(),
  target: z.string(),
  kind: z.enum(["slang", "stretch", "typo", "morphology"]),
});
export type SlangReplacement = z.infer<typeof SlangReplacementSchema>;

export const ActionStepSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  targetRoute: z.string().nullable().optional(),
});
export type ActionStep = z.infer<typeof ActionStepSchema>;

export const AssistantSlotsSchema = z.record(z.string(), z.unknown());
export type AssistantSlots = z.infer<typeof AssistantSlotsSchema>;

export const SecondaryActionSchema = z.object({
  intent: AssistantIntentSchema,
  label: z.string().min(1),
  description: z.string().min(1),
  slots: AssistantSlotsSchema,
  safetyLevel: ActionSafetySchema,
  targetRoute: z.string().nullable().optional(),
});
export type SecondaryAction = z.infer<typeof SecondaryActionSchema>;

export const AssistantParseResultSchema = z.object({
  intent: AssistantIntentSchema,
  confidence: z.number().min(0).max(1),
  needsClarification: z.boolean(),
  clarificationOptions: z.array(AssistantIntentSchema),
  normalizedText: z.string(),
  slangReplacements: z.array(SlangReplacementSchema),
  slots: AssistantSlotsSchema,
  safetyLevel: ActionSafetySchema,
  actionPlan: z.array(ActionStepSchema),
  suggestedActions: z.array(SecondaryActionSchema).default([]),
  promptInjectionBlocked: z.boolean().default(false),
});
export type AssistantParseResult = z.infer<typeof AssistantParseResultSchema>;

export const INTENT_LABELS: Record<AssistantIntent, string> = {
  update_profile: "Perbarui profil",
  add_experience: "Tambah pengalaman",
  extract_posting: "Bedah lowongan",
  check_eligibility: "Cek kelayakan",
  list_urgent: "Cek tenggat dekat",
  move_application: "Pindahkan status lamaran",
  toggle_task: "Centang tugas peta",
  check_plan: "Lihat sisa tugas peta",
  navigate: "Buka halaman",
  start_practice: "Mulai Ruang Latihan",
  search_opportunities: "Cari lowongan magang",
  customize_portfolio: "Atur desain portofolio",
  explain_feature: "Penjelasan fitur & privasi",
  undo_last_action: "Urungkan aksi terakhir",
  career_consult: "Konsultasi magang & karir",
  out_of_scope: "Di luar lingkup INTERNSYNC",
};

export const DEFAULT_CONFIDENCE_THRESHOLD = 0.6;

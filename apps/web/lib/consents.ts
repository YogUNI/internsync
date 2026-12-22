export const POLICY_VERSION = "v1";

export const CONSENT_PURPOSES = [
  "reminders",
  "store_posting_text",
  "store_practice_transcript",
] as const;

export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

export type ConsentRow = {
  purpose: string;
  granted: boolean;
  created_at: string;
};

/** Rows must be newest-first; the first row per purpose wins. */
export function latestConsents(
  rows: ConsentRow[],
): Record<ConsentPurpose, boolean> {
  const result = Object.fromEntries(
    CONSENT_PURPOSES.map((purpose) => [purpose, false]),
  ) as Record<ConsentPurpose, boolean>;

  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.purpose)) continue;
    if (!CONSENT_PURPOSES.includes(row.purpose as ConsentPurpose)) continue;
    seen.add(row.purpose);
    result[row.purpose as ConsentPurpose] = row.granted;
  }

  return result;
}
/**
 * Raw posting text is sent to the API on confirm only when the user turned on
 * "Simpan teks lowongan" (docs/10 6.1). The API enforces the same rule with the
 * newest consent row, so this gate is defence in depth, not the only lock.
 */
export function sourceTextPayload(
  granted: boolean,
  text: string | null | undefined,
): string | null {
  if (!granted || !text) return null;
  return text;
}

export const SEMESTER_MIN = 1;
export const SEMESTER_MAX = 14;

/** Empty is allowed (onboarding can be skipped); otherwise 1–14. */
export function semesterError(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (!/^\d+$/.test(trimmed)) return "Semester harus angka 1–14.";
  const parsed = Number(trimmed);
  if (parsed < SEMESTER_MIN || parsed > SEMESTER_MAX) {
    return "Semester harus angka 1–14.";
  }
  return null;
}

export function normalizeSkills(values: string[], limit = 20): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of values) {
    const key = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(key);
    if (result.length >= limit) break;
  }

  return result;
}
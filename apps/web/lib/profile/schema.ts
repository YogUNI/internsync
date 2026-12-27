export const SEMESTER_MIN = 1;
export const SEMESTER_MAX = 14;
export const GPA_MIN = 0;
export const GPA_MAX = 4;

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

/** Empty is allowed (IPK opsional); otherwise 0,00–4,00 (dot or comma decimal). */
export function gpaError(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const normalized = trimmed.replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return "IPK harus angka 0,00–4,00 (maksimal 2 angka desimal).";
  }
  const parsed = Number(normalized);
  if (Number.isNaN(parsed) || parsed < GPA_MIN || parsed > GPA_MAX) {
    return "IPK harus di antara 0,00 sampai 4,00.";
  }
  return null;
}

export function parseGpa(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "" || gpaError(trimmed) !== null) return null;
  return Number(trimmed.replace(",", "."));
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

export const MAX_EXPERIENCES = 8;

export type ProfileExperience = {
  title: string;
  organization: string;
  period: string;
  highlight: string;
};

export function normalizeExperiences(
  values: Partial<ProfileExperience>[],
  limit = MAX_EXPERIENCES,
): ProfileExperience[] {
  const result: ProfileExperience[] = [];
  const seen = new Set<string>();

  for (const item of values) {
    const title = String(item.title ?? "").trim().slice(0, 120);
    const organization = String(item.organization ?? "").trim().slice(0, 120);
    const period = String(item.period ?? "").trim().slice(0, 60);
    const highlight = String(item.highlight ?? "").trim().slice(0, 240);
    if (!title && !organization) continue;
    const dedupKey = `${title.toLowerCase()}|${organization.toLowerCase()}|${period.toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    result.push({
      title: title || "Pengalaman",
      organization,
      period,
      highlight,
    });
    if (result.length >= limit) break;
  }

  return result;
}

export function parseExperiences(raw: unknown): ProfileExperience[] {
  if (!Array.isArray(raw)) return [];
  return normalizeExperiences(
    raw.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object"),
  );
}

export type ProfilePayload = {
  program_name: string | null;
  semester: number | null;
  final_year: boolean;
  gpa: number | null;
  interests: string[];
  skills: string[];
  documents_owned: string[];
  experiences: ProfileExperience[];
};

export function buildProfilePayload(input: {
  programName: string;
  semester: string;
  finalYear?: boolean;
  gpa?: string;
  interests?: string[];
  skills: string[];
  documents: string[];
  experiences?: ProfileExperience[];
}): ProfilePayload {
  return {
    program_name: input.programName.trim() || null,
    semester: input.semester.trim() === "" ? null : Number(input.semester),
    final_year: Boolean(input.finalYear),
    gpa: parseGpa(input.gpa ?? ""),
    interests: normalizeSkills(input.interests ?? [], 10),
    skills: normalizeSkills(input.skills),
    documents_owned: input.documents,
    experiences: normalizeExperiences(input.experiences ?? []),
  };
}

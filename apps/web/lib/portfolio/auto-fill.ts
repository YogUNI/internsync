/**
 * Deterministic 100% client-side Auto-Fill & UU PDP Privacy Sanitizer
 * for INTERNSYNC Auto-Portfolio Builder (ADR 0017 / Golden Rule #3).
 *
 * - Never sends profile or CV data to external AI providers.
 * - Keeps `is_published = false`, `show_gpa = false`, and `show_email = false`
 *   by default until the student explicitly opts in.
 */

import type { ParsedCvProfile } from "@/lib/profile/cv-parser";
import { normalizeExperiences, normalizeSkills, type ProfileExperience } from "@/lib/profile/schema";

import {
  parseCustomBlocks,
  resolveLayoutConfig,
  type PortfolioCustomBlock,
  type PortfolioLayoutConfig,
} from "./layout";
import {
  DEFAULT_PRIVACY_FLAGS,
  MAX_PORTFOLIO_EXPERIENCES,
  MAX_PORTFOLIO_PROJECTS,
  MAX_PORTFOLIO_SKILLS,
  safeCoverDataUrl,
  safePortfolioUrl,
  slugifyPortfolioHandle,
  validatePortfolioSlug,
  type PortfolioContacts,
  type PortfolioDraft,
  type PortfolioEducation,
  type PortfolioProject,
} from "./schema";
import { resolvePortfolioAccent, resolvePortfolioTemplate } from "./themes";

export type PortfolioProfileSource = {
  display_name?: string | null;
  university_name?: string | null;
  program_name?: string | null;
  semester?: number | null;
  final_year?: boolean | null;
  gpa?: number | null;
  interests?: string[] | null;
  skills?: string[] | null;
  experiences?: ProfileExperience[] | null;
};

export type AutoFillPortfolioInput = {
  profile?: PortfolioProfileSource | null;
  parsedCv?: ParsedCvProfile | null;
  userMeta?: {
    displayName?: string | null;
    email?: string | null;
  };
  existing?: PortfolioDraft | null;
  /**
   * - `merge`: fills empty fields and appends new skills/experiences/projects without overwriting edits.
   * - `replace`: refreshes auto-generated copy/education/skills/experiences while preserving slug,
   *   publish status, template choice, and privacy opt-in flags.
   */
  mode?: "merge" | "replace";
};

const PROJECT_CUE_RE =
  /\b(proyek|project|aplikasi|website|web|sistem|kampanye|campaign|desain|redesign|riset|research|analisis|dashboard|prototipe|prototype|bot|portofolio|produk|product|studi\s+kasus|case\s+study)\b/i;

function titleCaseLabel(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return "";
  return cleaned
    .split(/\s+/)
    .map((word) => {
      if (/^[A-Z0-9/+.#-]{2,}$/.test(word)) return word;
      if (/^(ui\/ux|sql|seo|sem|hr|pr|api|ci\/cd|ai|ml|nlp|dkv|aws|gcp|php|css|html|sap|erp|gis)$/i.test(word)) {
        return word.toUpperCase();
      }
      if (/^(dan|di|ke|dari|untuk|yang|pada)$/i.test(word)) {
        return word.toLowerCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function parseGpaNumber(raw: string | number | null | undefined): number | null {
  if (typeof raw === "number" && !Number.isNaN(raw) && raw >= 0 && raw <= 4) {
    return Number(raw.toFixed(2));
  }
  if (typeof raw === "string" && raw.trim()) {
    const parsed = Number(raw.trim().replace(",", "."));
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 4) {
      return Number(parsed.toFixed(2));
    }
  }
  return null;
}

function parseSemesterNumber(raw: string | number | null | undefined): number | null {
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 1 && raw <= 14) {
    return raw;
  }
  if (typeof raw === "string" && /^\d+$/.test(raw.trim())) {
    const n = Number(raw.trim());
    if (n >= 1 && n <= 14) return n;
  }
  return null;
}

function inferNameFromEmail(email?: string | null): string {
  if (!email || !email.includes("@")) return "";
  const local = email.split("@")[0].replace(/[._+-]+/g, " ").trim();
  if (!local || /^\d+$/.test(local)) return "";
  return titleCaseLabel(local).slice(0, 80);
}

function buildHeadline(
  programName: string | null,
  interests: string[],
  skills: string[],
): string {
  const focusItems = (interests.length > 0 ? interests : skills)
    .slice(0, 2)
    .map(titleCaseLabel)
    .filter(Boolean);

  if (programName && focusItems.length > 0) {
    return `Mahasiswa ${programName} · Fokus ${focusItems.join(" & ")}`.slice(0, 140);
  }
  if (programName) {
    return `Mahasiswa ${programName} siap berkontribusi dalam program magang`.slice(0, 140);
  }
  if (focusItems.length > 0) {
    return `Mahasiswa dengan fokus ${focusItems.join(" & ")}`.slice(0, 140);
  }
  return "Mahasiswa Indonesia yang sedang menyiapkan langkah magang";
}

function buildBio(params: {
  displayName: string;
  programName: string | null;
  semester: number | null;
  finalYear: boolean;
  interests: string[];
  skills: string[];
  experienceCount: number;
}): string {
  const parts: string[] = [];

  if (params.programName) {
    const stage = params.finalYear
      ? "tingkat akhir"
      : params.semester
        ? `semester ${params.semester}`
        : "aktif";
    parts.push(`Mahasiswa ${stage} Program Studi ${params.programName}.`);
  } else {
    parts.push("Mahasiswa aktif yang sedang mempersiapkan pengalaman magang profesional.");
  }

  const topFocus = (params.interests.length > 0 ? params.interests : params.skills)
    .slice(0, 3)
    .map(titleCaseLabel)
    .filter(Boolean);
  if (topFocus.length > 0) {
    parts.push(`Terbiasa mengerjakan proyek dan kolaborasi di bidang ${topFocus.join(", ")}.`);
  }

  if (params.experienceCount > 0) {
    parts.push(
      `Membawa ${params.experienceCount} pengalaman proyek atau organisasi yang terdokumentasi di bawah ini.`,
    );
  } else {
    parts.push("Terbuka untuk peluang magang yang memberi ruang belajar terukur dan dampak nyata.");
  }

  return parts.join(" ").slice(0, 480);
}

function deriveStarterProjects(
  experiences: ProfileExperience[],
  skills: string[],
): PortfolioProject[] {
  if (experiences.length === 0) return [];

  // Prioritize experiences that sound like projects/case studies, then fall back to top experiences.
  const prioritized = [...experiences].sort((a, b) => {
    const aScore = PROJECT_CUE_RE.test(`${a.title} ${a.highlight}`) ? 1 : 0;
    const bScore = PROJECT_CUE_RE.test(`${b.title} ${b.highlight}`) ? 1 : 0;
    return bScore - aScore;
  });

  const skillPool = skills.slice(0, 12);

  return prioritized.slice(0, 3).map((exp, idx) => {
    const haystack = `${exp.title} ${exp.organization} ${exp.highlight}`.toLowerCase();
    const matchedTags = skillPool
      .filter((skill) => haystack.includes(skill.toLowerCase()))
      .slice(0, 4)
      .map(titleCaseLabel);

    const fallbackTags =
      matchedTags.length > 0
        ? matchedTags
        : skillPool.slice(0, 2).map(titleCaseLabel);

    return {
      id: `auto-proj-${idx + 1}`,
      title: exp.title,
      role: exp.organization || "Kontributor Utama",
      period: exp.period,
      summary:
        exp.highlight ||
        `Terlibat aktif dalam pengerjaan ${exp.title}${exp.organization ? ` bersama ${exp.organization}` : ""}.`,
      impact: "",
      tags: fallbackTags,
      links: [],
      cover_data_url: null,
    };
  });
}

function mergeProjects(
  existing: PortfolioProject[],
  derived: PortfolioProject[],
): PortfolioProject[] {
  const seen = new Set(existing.map((p) => p.title.trim().toLowerCase()));
  const merged = [...existing];
  for (const item of derived) {
    const key = item.title.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
    if (merged.length >= MAX_PORTFOLIO_PROJECTS) break;
  }
  return merged;
}

/**
 * Auto-fills a structured `PortfolioDraft` deterministically from Supabase `profiles`
 * and/or a locally scanned `ParsedCvProfile`.
 */
export function buildPortfolioFromProfile(input: AutoFillPortfolioInput): PortfolioDraft {
  const mode = input.mode ?? "merge";
  const profile = input.profile ?? null;
  const cv = input.parsedCv ?? null;
  const existing = input.existing ?? null;

  const displayName =
    (profile?.display_name ?? "").trim() ||
    (input.userMeta?.displayName ?? "").trim() ||
    (existing?.display_name ?? "").trim() ||
    inferNameFromEmail(input.userMeta?.email) ||
    "Mahasiswa INTERNSYNC";

  const programName =
    (profile?.program_name ?? "").trim() || (cv?.programName ?? "").trim() || null;

  const universityName = (profile?.university_name ?? "").trim() || null;

  const semester =
    parseSemesterNumber(profile?.semester) ?? parseSemesterNumber(cv?.semester) ?? null;

  const finalYear = Boolean(profile?.final_year || cv?.finalYear);

  const gpa = parseGpaNumber(profile?.gpa) ?? parseGpaNumber(cv?.gpa);

  const mergedSkills = normalizeSkills(
    [
      ...(existing && mode === "merge" ? existing.skills : []),
      ...(profile?.skills ?? []),
      ...(cv?.skills ?? []),
    ],
    MAX_PORTFOLIO_SKILLS,
  );

  const mergedInterests = normalizeSkills(
    [...(profile?.interests ?? []), ...(cv?.interests ?? [])],
    10,
  );

  const mergedExperiences = normalizeExperiences(
    [
      ...(existing && mode === "merge" ? existing.experiences : []),
      ...(profile?.experiences ?? []),
      ...(cv?.experiences ?? []),
    ],
    MAX_PORTFOLIO_EXPERIENCES,
  );

  const starterProjects = deriveStarterProjects(mergedExperiences, mergedSkills);

  const projects =
    existing && mode === "merge"
      ? existing.projects.length > 0
        ? existing.projects.slice(0, MAX_PORTFOLIO_PROJECTS)
        : mergeProjects([], starterProjects)
      : starterProjects;

  const education: PortfolioEducation = {
    university_name: universityName,
    program_name: programName,
    semester,
    gpa,
    final_year: finalYear,
  };

  const generatedHeadline = buildHeadline(programName, mergedInterests, mergedSkills);
  const generatedBio = buildBio({
    displayName,
    programName,
    semester,
    finalYear,
    interests: mergedInterests,
    skills: mergedSkills,
    experienceCount: mergedExperiences.length,
  });

  const existingValidSlug =
    existing?.slug && validatePortfolioSlug(existing.slug).valid ? existing.slug : null;
  const slug = existingValidSlug ?? slugifyPortfolioHandle(displayName);

  const template = resolvePortfolioTemplate(existing?.template_id);
  const accent = resolvePortfolioAccent(template.id, existing?.accent_theme);

  const contacts: PortfolioContacts = existing?.public_contacts ?? {
    email: "",
    linkedin: "",
    github: "",
    behance: "",
    website: "",
    instagram: "",
  };

  // Preserve explicit user privacy opt-ins; never auto-enable show_gpa or show_email.
  const privacyFlags = existing?.privacy_flags
    ? { ...DEFAULT_PRIVACY_FLAGS, ...existing.privacy_flags }
    : { ...DEFAULT_PRIVACY_FLAGS };

  const customBlocks = parseCustomBlocks(existing?.custom_blocks ?? []);
  const layoutConfig = resolveLayoutConfig(
    template.id,
    existing?.layout_config,
    customBlocks,
  );

  return {
    slug,
    template_id: template.id,
    accent_theme: accent,
    is_published: existing?.is_published ?? false,
    display_name:
      mode === "merge" && existing?.display_name ? existing.display_name : displayName,
    headline:
      mode === "merge" && existing?.headline ? existing.headline : generatedHeadline,
    bio: mode === "merge" && existing?.bio ? existing.bio : generatedBio,
    location: existing?.location ?? null,
    availability_label: existing?.availability_label ?? "Terbuka untuk peluang magang",
    avatar_data_url: existing?.avatar_data_url ?? null,
    education,
    skills: mergedSkills,
    experiences: mergedExperiences,
    projects,
    public_contacts: contacts,
    privacy_flags: privacyFlags,
    layout_config: layoutConfig,
    custom_blocks: customBlocks,
  };
}

export type PublicPortfolioView = {
  slug: string;
  template_id: PortfolioDraft["template_id"];
  accent_theme: Exclude<PortfolioDraft["accent_theme"], "default">;
  display_name: string;
  headline: string;
  bio: string;
  location: string | null;
  availability_label: string | null;
  avatar_data_url: string | null;
  education: {
    university_name: string | null;
    program_name: string | null;
    semester: number | null;
    gpa: number | null;
    final_year: boolean;
  };
  skills: string[];
  experiences: PortfolioDraft["experiences"];
  projects: PortfolioProject[];
  contacts: {
    email: string | null;
    linkedin: string | null;
    github: string | null;
    behance: string | null;
    website: string | null;
    instagram: string | null;
  };
  layout_config: PortfolioLayoutConfig;
  custom_blocks: PortfolioCustomBlock[];
};

/**
 * Strips private fields according to UU PDP opt-in `privacy_flags` and sanitizes
 * all external URLs & cover images before public rendering (`/p/[slug]`).
 */
export function sanitizePublicPortfolio(draft: PortfolioDraft): PublicPortfolioView {
  const template = resolvePortfolioTemplate(draft.template_id);
  const accent = resolvePortfolioAccent(template.id, draft.accent_theme);
  const flags = { ...DEFAULT_PRIVACY_FLAGS, ...draft.privacy_flags };

  const safeEmail =
    flags.show_email && draft.public_contacts.email
      ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.public_contacts.email.trim())
        ? draft.public_contacts.email.trim()
        : null
      : null;

  const customBlocks = parseCustomBlocks(draft.custom_blocks);
  const layoutConfig = resolveLayoutConfig(template.id, draft.layout_config, customBlocks);

  return {
    slug: draft.slug,
    template_id: template.id,
    accent_theme: accent,
    display_name: draft.display_name.trim() || "Mahasiswa INTERNSYNC",
    headline: draft.headline.trim(),
    bio: draft.bio.trim(),
    location: draft.location?.trim() || null,
    availability_label: draft.availability_label?.trim() || null,
    avatar_data_url: safeCoverDataUrl(draft.avatar_data_url),
    education: {
      university_name: flags.show_university
        ? draft.education.university_name?.trim() || null
        : null,
      program_name: draft.education.program_name?.trim() || null,
      semester: flags.show_semester ? draft.education.semester ?? null : null,
      gpa: flags.show_gpa ? draft.education.gpa ?? null : null,
      final_year: flags.show_semester ? Boolean(draft.education.final_year) : false,
    },
    skills: draft.skills.slice(0, MAX_PORTFOLIO_SKILLS),
    experiences: draft.experiences.slice(0, MAX_PORTFOLIO_EXPERIENCES),
    projects: draft.projects.slice(0, MAX_PORTFOLIO_PROJECTS).map((project) => ({
      ...project,
      cover_data_url: safeCoverDataUrl(project.cover_data_url),
      links: project.links
        .map((link) => {
          const safeUrl = safePortfolioUrl(link.url);
          return safeUrl ? { label: link.label.trim() || "Tautan", url: safeUrl } : null;
        })
        .filter((item): item is { label: string; url: string } => item !== null),
    })),
    contacts: {
      email: safeEmail,
      linkedin: safePortfolioUrl(draft.public_contacts.linkedin),
      github: safePortfolioUrl(draft.public_contacts.github),
      behance: safePortfolioUrl(draft.public_contacts.behance),
      website: safePortfolioUrl(draft.public_contacts.website),
      instagram: safePortfolioUrl(draft.public_contacts.instagram),
    },
    layout_config: layoutConfig,
    custom_blocks: customBlocks,
  };
}

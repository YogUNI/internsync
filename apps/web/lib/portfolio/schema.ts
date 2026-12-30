/**
 * Validation schemas, slug rules, safe URL sanitizers, and row parsers for
 * INTERNSYNC Auto-Portfolio Builder (ADR 0017 / G3.1).
 */

import { z } from "zod";

import {
  PORTFOLIO_ACCENT_IDS,
  PORTFOLIO_TEMPLATE_IDS,
  resolvePortfolioAccent,
  resolvePortfolioTemplate,
  type PortfolioAccentId,
  type PortfolioTemplateId,
} from "./themes";

export const MAX_PORTFOLIO_PROJECTS = 6;
export const MAX_PORTFOLIO_EXPERIENCES = 8;
export const MAX_PORTFOLIO_SKILLS = 24;
export const MAX_PROJECT_LINKS = 3;
export const MAX_COVER_DATA_URL_BYTES = 450_000;

/**
 * Reserved route segments blocked from becoming `/p/[slug]` handles.
 * Mirrors the CHECK constraint in `supabase/migrations/20261230103000_portfolios.sql`.
 */
export const RESERVED_PORTFOLIO_SLUGS = new Set<string>([
  "admin",
  "api",
  "akun",
  "beranda",
  "bedah",
  "hasil",
  "kelayakan",
  "latihan",
  "lowongan",
  "masuk",
  "mulai",
  "p",
  "papan",
  "peta",
  "portofolio",
  "privasi",
  "profil",
  "settings",
  "support",
  "tentang",
]);

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$/;
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/i;
const BARE_HOST_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?$/i;

export type PortfolioPrivacyFlags = {
  show_gpa: boolean;
  show_email: boolean;
  show_university: boolean;
  show_semester: boolean;
};

/** UU PDP opt-in defaults: GPA and email stay hidden until student ticks them explicitly. */
export const DEFAULT_PRIVACY_FLAGS: PortfolioPrivacyFlags = {
  show_gpa: false,
  show_email: false,
  show_university: true,
  show_semester: true,
};

export const PortfolioPrivacyFlagsSchema = z.object({
  show_gpa: z.boolean().default(false),
  show_email: z.boolean().default(false),
  show_university: z.boolean().default(true),
  show_semester: z.boolean().default(true),
});

export const PortfolioEducationSchema = z.object({
  university_name: z.string().trim().max(120).nullable().optional(),
  program_name: z.string().trim().max(120).nullable().optional(),
  semester: z.number().int().min(1).max(14).nullable().optional(),
  gpa: z.number().min(0).max(4).nullable().optional(),
  final_year: z.boolean().optional().default(false),
});

export type PortfolioEducation = z.infer<typeof PortfolioEducationSchema>;

export const PortfolioExperienceItemSchema = z.object({
  title: z.string().trim().min(1).max(120),
  organization: z.string().trim().max(120).default(""),
  period: z.string().trim().max(60).default(""),
  highlight: z.string().trim().max(260).default(""),
});

export type PortfolioExperienceItem = z.infer<typeof PortfolioExperienceItemSchema>;

export const PortfolioProjectLinkSchema = z.object({
  label: z.string().trim().min(1).max(40),
  url: z.string().trim().max(300),
});

export type PortfolioProjectLink = z.infer<typeof PortfolioProjectLinkSchema>;

export const PortfolioProjectSchema = z.object({
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  role: z.string().trim().max(80).default(""),
  period: z.string().trim().max(60).default(""),
  summary: z.string().trim().max(360).default(""),
  impact: z.string().trim().max(200).default(""),
  tags: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  links: z.array(PortfolioProjectLinkSchema).max(MAX_PROJECT_LINKS).default([]),
  cover_data_url: z.string().max(MAX_COVER_DATA_URL_BYTES).nullable().optional(),
});

export type PortfolioProject = z.infer<typeof PortfolioProjectSchema>;

export const PortfolioContactsSchema = z.object({
  email: z.string().trim().max(120).optional().default(""),
  linkedin: z.string().trim().max(240).optional().default(""),
  github: z.string().trim().max(240).optional().default(""),
  behance: z.string().trim().max(240).optional().default(""),
  website: z.string().trim().max(240).optional().default(""),
  instagram: z.string().trim().max(240).optional().default(""),
});

export type PortfolioContacts = z.infer<typeof PortfolioContactsSchema>;

export const PortfolioDraftSchema = z.object({
  slug: z.string().trim().min(4).max(40),
  template_id: z.enum(PORTFOLIO_TEMPLATE_IDS).default("editorial-atelier"),
  accent_theme: z.enum(PORTFOLIO_ACCENT_IDS).default("default"),
  is_published: z.boolean().default(false),
  display_name: z.string().trim().max(80).default(""),
  headline: z.string().trim().max(140).default(""),
  bio: z.string().trim().max(480).default(""),
  location: z.string().trim().max(80).nullable().optional().default(null),
  availability_label: z.string().trim().max(80).nullable().optional().default(null),
  avatar_data_url: z.string().max(MAX_COVER_DATA_URL_BYTES).nullable().optional().default(null),
  education: PortfolioEducationSchema.default({ final_year: false }),
  skills: z.array(z.string().trim().min(1).max(48)).max(MAX_PORTFOLIO_SKILLS).default([]),
  experiences: z.array(PortfolioExperienceItemSchema).max(MAX_PORTFOLIO_EXPERIENCES).default([]),
  projects: z.array(PortfolioProjectSchema).max(MAX_PORTFOLIO_PROJECTS).default([]),
  public_contacts: PortfolioContactsSchema.default({
    email: "",
    linkedin: "",
    github: "",
    behance: "",
    website: "",
    instagram: "",
  }),
  privacy_flags: PortfolioPrivacyFlagsSchema.default(DEFAULT_PRIVACY_FLAGS),
});

export type PortfolioDraft = z.infer<typeof PortfolioDraftSchema>;

export type SlugValidationResult =
  | { valid: true; slug: string }
  | { valid: false; error: string };

/**
 * Normalizes a student's name or custom handle into a valid `/p/[slug]` string.
 */
export function slugifyPortfolioHandle(raw: string, fallbackSeed = "mahasiswa"): string {
  const cleaned = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

  let base = cleaned.slice(0, 36).replace(/-+$/g, "");
  if (base.length < 4) {
    const seed = fallbackSeed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 12);
    base = `${base || "karya"}-${seed || "id"}`.replace(/^-+|-+$/g, "").slice(0, 40);
  }
  if (base.length < 4) {
    base = "karya-id";
  }
  if (RESERVED_PORTFOLIO_SLUGS.has(base)) {
    base = `${base}-porto`.slice(0, 40);
  }
  return base;
}

export function validatePortfolioSlug(raw: string): SlugValidationResult {
  const slug = raw.trim().toLowerCase();
  if (!slug) {
    return { valid: false, error: "Isi alamat singkat portofoliomu lebih dulu." };
  }
  if (slug.length < 4 || slug.length > 40) {
    return {
      valid: false,
      error: "Alamat portofolio harus 4 sampai 40 karakter.",
    };
  }
  if (slug.includes("--") || !SLUG_PATTERN.test(slug)) {
    return {
      valid: false,
      error: "Gunakan huruf kecil, angka, dan tanda hubung tunggal (contoh: nadia-putri).",
    };
  }
  if (RESERVED_PORTFOLIO_SLUGS.has(slug)) {
    return {
      valid: false,
      error: "Alamat ini dipakai halaman sistem INTERNSYNC. Coba tambah nama belakang atau angka.",
    };
  }
  return { valid: true, slug };
}

/**
 * Validates external URLs for public portfolio links.
 * Blocks `javascript:`, `data:`, `vbscript:`, and invalid hosts.
 */
export function safePortfolioUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidate =
    !/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && BARE_HOST_RE.test(trimmed)
      ? `https://${trimmed}`
      : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes(".")) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function safeCoverDataUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_COVER_DATA_URL_BYTES) return null;
  if (!SAFE_DATA_IMAGE_RE.test(trimmed)) return null;
  return trimmed;
}

export type RawPortfolioRow = {
  slug?: unknown;
  template_id?: unknown;
  accent_theme?: unknown;
  is_published?: unknown;
  display_name?: unknown;
  headline?: unknown;
  bio?: unknown;
  location?: unknown;
  availability_label?: unknown;
  avatar_data_url?: unknown;
  education?: unknown;
  skills?: unknown;
  experiences?: unknown;
  projects?: unknown;
  public_contacts?: unknown;
  privacy_flags?: unknown;
};

/**
 * Safely parses a raw Supabase `portfolios` row into a validated `PortfolioDraft`.
 */
export function parsePortfolioRow(row: RawPortfolioRow): PortfolioDraft {
  const template = resolvePortfolioTemplate(
    typeof row.template_id === "string" ? row.template_id : null,
  );
  const accent = resolvePortfolioAccent(
    template.id,
    typeof row.accent_theme === "string" ? row.accent_theme : null,
  );
  const slugCandidate =
    typeof row.slug === "string" && validatePortfolioSlug(row.slug).valid
      ? row.slug.trim().toLowerCase()
      : slugifyPortfolioHandle(typeof row.display_name === "string" ? row.display_name : "mahasiswa");

  const educationParsed = PortfolioEducationSchema.safeParse(row.education ?? {});
  const privacyParsed = PortfolioPrivacyFlagsSchema.safeParse(row.privacy_flags ?? {});
  const contactsParsed = PortfolioContactsSchema.safeParse(row.public_contacts ?? {});

  const experiences = Array.isArray(row.experiences)
    ? row.experiences
        .map((item) => PortfolioExperienceItemSchema.safeParse(item))
        .filter((res) => res.success)
        .map((res) => res.data)
        .slice(0, MAX_PORTFOLIO_EXPERIENCES)
    : [];

  const projects = Array.isArray(row.projects)
    ? row.projects
        .map((item) => PortfolioProjectSchema.safeParse(item))
        .filter((res) => res.success)
        .map((res) => ({
          ...res.data,
          cover_data_url: safeCoverDataUrl(res.data.cover_data_url),
        }))
        .slice(0, MAX_PORTFOLIO_PROJECTS)
    : [];

  const skills = Array.isArray(row.skills)
    ? row.skills
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim().slice(0, 48))
        .slice(0, MAX_PORTFOLIO_SKILLS)
    : [];

  return {
    slug: slugCandidate,
    template_id: template.id as PortfolioTemplateId,
    accent_theme: accent as PortfolioAccentId,
    is_published: Boolean(row.is_published),
    display_name: typeof row.display_name === "string" ? row.display_name.trim().slice(0, 80) : "",
    headline: typeof row.headline === "string" ? row.headline.trim().slice(0, 140) : "",
    bio: typeof row.bio === "string" ? row.bio.trim().slice(0, 480) : "",
    location:
      typeof row.location === "string" && row.location.trim()
        ? row.location.trim().slice(0, 80)
        : null,
    availability_label:
      typeof row.availability_label === "string" && row.availability_label.trim()
        ? row.availability_label.trim().slice(0, 80)
        : null,
    avatar_data_url:
      typeof row.avatar_data_url === "string" ? safeCoverDataUrl(row.avatar_data_url) : null,
    education: educationParsed.success ? educationParsed.data : { final_year: false },
    skills,
    experiences,
    projects,
    public_contacts: contactsParsed.success
      ? contactsParsed.data
      : { email: "", linkedin: "", github: "", behance: "", website: "", instagram: "" },
    privacy_flags: privacyParsed.success ? privacyParsed.data : { ...DEFAULT_PRIVACY_FLAGS },
  };
}

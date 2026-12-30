/**
 * Constrained Modular Layout AST, Custom Blocks (5 kinds), Anti-Overwrite Design
 * Patch Engine, and 4G Media Budget Estimator for INTERNSYNC Auto-Portfolio Builder
 * (docs/17 / ADR 0017 / G3.4A).
 *
 * Security & privacy invariants:
 * - Zero raw HTML/CSS accepted or executed.
 * - Every URL sanitized via `safePortfolioUrl`; every image data URL sanitized via `safeCoverDataUrl`.
 * - Hard caps: max 6 custom blocks, max 12 images across custom blocks & achievements,
 *   and max 1.5 MB total decoded media per portfolio for fast 4G LCP on `/p/[slug]`.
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

export const MAX_COVER_DATA_URL_BYTES = 450_000;
export const MAX_AVATAR_BYTES = 80 * 1024;
export const MAX_PROJECT_COVER_BYTES = 160 * 1024;
export const MAX_BLOCK_PHOTO_BYTES = 120 * 1024;
export const MAX_PORTFOLIO_TOTAL_MEDIA_BYTES = 1_500_000;

export const MAX_CUSTOM_BLOCKS = 6;
export const MAX_TOTAL_BLOCK_IMAGES = 12;
export const MAX_IMAGES_PER_PHOTO_GRID = 3;
export const MAX_ACHIEVEMENTS_PER_BLOCK = 6;

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/i;
const BARE_HOST_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?$/i;
const SAFE_BLOCK_ID_RE = /^[a-z0-9][a-z0-9-]{1,47}$/;

export const PORTFOLIO_NAVBAR_STYLES = [
  "minimal",
  "floating-pill",
  "centered",
  "hidden",
] as const;
export type PortfolioNavbarStyle = (typeof PORTFOLIO_NAVBAR_STYLES)[number];

export const PORTFOLIO_HERO_STYLES = [
  "split-arch",
  "swiss-card",
  "cutout-showcase",
  "centered-spotlight",
] as const;
export type PortfolioHeroStyle = (typeof PORTFOLIO_HERO_STYLES)[number];

export const PORTFOLIO_FONT_PAIRS = [
  "editorial-serif",
  "modern-geometric",
  "warm-creative",
  "tech-mono",
] as const;
export type PortfolioFontPair = (typeof PORTFOLIO_FONT_PAIRS)[number];

export const PORTFOLIO_CORNER_STYLES = ["sharp", "balanced", "soft"] as const;
export type PortfolioCornerStyle = (typeof PORTFOLIO_CORNER_STYLES)[number];

export const PORTFOLIO_PROJECTS_STYLES = [
  "gallery-alternating",
  "browser-grid",
  "cutout-cards",
  "compact-list",
] as const;
export type PortfolioProjectsStyle = (typeof PORTFOLIO_PROJECTS_STYLES)[number];

export const PORTFOLIO_EXPERIENCE_STYLES = ["ledger", "timeline", "cards"] as const;
export type PortfolioExperienceStyle = (typeof PORTFOLIO_EXPERIENCE_STYLES)[number];

export const PORTFOLIO_SKILLS_STYLES = [
  "pills",
  "matrix-grid",
  "minimal-list",
] as const;
export type PortfolioSkillsStyle = (typeof PORTFOLIO_SKILLS_STYLES)[number];

export const PORTFOLIO_FOOTER_STYLES = [
  "inverted-curve",
  "card-cta",
  "minimal-line",
] as const;
export type PortfolioFooterStyle = (typeof PORTFOLIO_FOOTER_STYLES)[number];

export const BUILTIN_SECTION_IDS = ["projects", "experience", "skills"] as const;
export type BuiltinSectionId = (typeof BUILTIN_SECTION_IDS)[number];

export type PortfolioSectionRef = BuiltinSectionId | `block:${string}`;

export const PORTFOLIO_BLOCK_KINDS = [
  "photo-grid",
  "photo-split",
  "spotlight-banner",
  "quote-manifesto",
  "achievements",
] as const;
export type PortfolioBlockKind = (typeof PORTFOLIO_BLOCK_KINDS)[number];

export type StyleOptionMeta<T extends string> = {
  id: T;
  label: string;
  description: string;
};

export const NAVBAR_STYLE_OPTIONS: readonly StyleOptionMeta<PortfolioNavbarStyle>[] = [
  { id: "minimal", label: "Minimalis", description: "1 baris bersih, logo kiri & tautan rapi" },
  { id: "floating-pill", label: "Kapsul Melayang", description: "Bar melayang modern bergaya studio" },
  { id: "centered", label: "Simetris Tengah", description: "Nama terpusat bergaya publikasi mewah" },
  { id: "hidden", label: "Tanpa Navbar", description: "Fokus penuh ke hero & cocok gaya CV" },
];

export const HERO_STYLE_OPTIONS: readonly StyleOptionMeta<PortfolioHeroStyle>[] = [
  { id: "split-arch", label: "Split Lengkung", description: "Teks kiri + bingkai potret organik kanan" },
  { id: "swiss-card", label: "Kartu Swiss", description: "Kartu arsitektural + pita spesifikasi 4 sel" },
  { id: "cutout-showcase", label: "Potongan Cekung", description: "Panggung dramatis dengan sudut cutout SVG" },
  { id: "centered-spotlight", label: "Sorotan Tengah", description: "Judul besar & profil simetris di tengah" },
];

export const FONT_PAIR_OPTIONS: readonly StyleOptionMeta<PortfolioFontPair>[] = [
  {
    id: "editorial-serif",
    label: "Editorial Serif",
    description: "Instrument Serif + Public Sans (klasik hangat)",
  },
  {
    id: "modern-geometric",
    label: "Modern Geometris",
    description: "Sora + Public Sans (bersih & cepat dipindai)",
  },
  {
    id: "warm-creative",
    label: "Kreatif Hangat",
    description: "Fraunces + Plus Jakarta Sans (ekspresif humanis)",
  },
  {
    id: "tech-mono",
    label: "Teknis Mono",
    description: "Sora + IBM Plex Mono (presisi ala rekayasa)",
  },
];

export const CORNER_STYLE_OPTIONS: readonly StyleOptionMeta<PortfolioCornerStyle>[] = [
  { id: "sharp", label: "Tajam", description: "Sudut arsitektural tegas (4-6px)" },
  { id: "balanced", label: "Seimbang", description: "Sudut studio proporsional (14-18px)" },
  { id: "soft", label: "Lembut", description: "Sudut organik lapang (22-26px)" },
];

export const PROJECTS_STYLE_OPTIONS: readonly StyleOptionMeta<PortfolioProjectsStyle>[] = [
  { id: "gallery-alternating", label: "Galeri Bergantian", description: "Bingkai karya berselang kiri/kanan" },
  { id: "browser-grid", label: "Mockup Browser", description: "Sorotan utama #1 + grid 2 kolom" },
  { id: "cutout-cards", label: "Kartu Cutout", description: "Kartu sudut cekung dramatis bergantian" },
  { id: "compact-list", label: "Indeks Ringkas", description: "Daftar garis tipis super cepat dipindai HR" },
];

export const EXPERIENCE_STYLE_OPTIONS: readonly StyleOptionMeta<PortfolioExperienceStyle>[] = [
  { id: "ledger", label: "Daftar Editorial", description: "Baris pengalaman rapi bergaris tipis 1px" },
  { id: "timeline", label: "Linimasa Vertikal", description: "Rel kronologis dengan penanda aksen" },
  { id: "cards", label: "Kartu Ringkas", description: "Grid kartu pengalaman 2 kolom" },
];

export const SKILLS_STYLE_OPTIONS: readonly StyleOptionMeta<PortfolioSkillsStyle>[] = [
  { id: "pills", label: "Pil Rapi", description: "Lencana pil melengkung mudah dipindai" },
  { id: "matrix-grid", label: "Matriks 1px", description: "Kotak arsitektural tegas ala Swiss" },
  { id: "minimal-list", label: "Daftar Mono", description: "Baris terstruktur tanpa kotak berlebih" },
];

export const FOOTER_STYLE_OPTIONS: readonly StyleOptionMeta<PortfolioFooterStyle>[] = [
  { id: "inverted-curve", label: "Kurva Kontras", description: "Transisi kurva SVG masuk blok warna terbalik" },
  { id: "card-cta", label: "Kartu Kontak", description: "Kartu ajakan kolaborasi rapi & tegas" },
  { id: "minimal-line", label: "Garis Ringkas", description: "1 baris tipis hemat ruang & ramah cetak" },
];

export const CUSTOM_BLOCK_KIND_OPTIONS: readonly StyleOptionMeta<PortfolioBlockKind>[] = [
  { id: "photo-grid", label: "Galeri Foto (1-3)", description: "Grid foto karya, kegiatan, atau dokumentasi" },
  { id: "photo-split", label: "Cerita & Foto", description: "1 foto (kiri/kanan) berdampingan dengan narasi" },
  { id: "spotlight-banner", label: "Banner Sorotan", description: "1 foto lebar 16:9 dengan tajuk utama" },
  { id: "quote-manifesto", label: "Kutipan / Prinsip", description: "Pernyataan visi atau prinsip kerja besar" },
  { id: "achievements", label: "Sertifikat & Prestasi", description: "Daftar lomba, beasiswa, atau sertifikat + foto" },
];

export const BUILTIN_SECTION_LABELS: Record<BuiltinSectionId, string> = {
  projects: "Proyek & Karya",
  experience: "Pengalaman",
  skills: "Keterampilan",
};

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

/**
 * Estimates exact decoded byte length of a base64 image data URL.
 */
export function estimateDataUrlBytes(raw: string | null | undefined): number {
  if (!raw) return 0;
  const commaIdx = raw.indexOf(",");
  if (commaIdx < 0 || !raw.startsWith("data:image/")) return 0;
  const base64 = raw.slice(commaIdx + 1).replace(/\s+/g, "");
  if (!base64) return 0;
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export const PortfolioBlockImageSchema = z.object({
  id: z.string().trim().min(1).max(64),
  data_url: z.string().max(MAX_COVER_DATA_URL_BYTES),
  caption: z.string().trim().max(120).default(""),
  alt: z.string().trim().max(120).default("Foto dokumentasi portofolio"),
});

export type PortfolioBlockImage = z.infer<typeof PortfolioBlockImageSchema>;

export const PortfolioAchievementItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  issuer: z.string().trim().max(120).default(""),
  year: z.string().trim().max(24).default(""),
  credential_url: z.string().trim().max(300).optional().default(""),
  image_data_url: z.string().max(MAX_COVER_DATA_URL_BYTES).nullable().optional().default(null),
});

export type PortfolioAchievementItem = z.infer<typeof PortfolioAchievementItemSchema>;

export const PortfolioCustomBlockSchema = z.object({
  id: z.string().trim().min(2).max(48).regex(SAFE_BLOCK_ID_RE),
  kind: z.enum(PORTFOLIO_BLOCK_KINDS),
  eyebrow: z.string().trim().max(40).default(""),
  title: z.string().trim().max(120).default(""),
  body: z.string().trim().max(480).default(""),
  align: z.enum(["left", "right"]).default("left"),
  images: z.array(PortfolioBlockImageSchema).max(MAX_IMAGES_PER_PHOTO_GRID).default([]),
  achievements: z
    .array(PortfolioAchievementItemSchema)
    .max(MAX_ACHIEVEMENTS_PER_BLOCK)
    .optional()
    .default([]),
});

export type PortfolioCustomBlock = z.infer<typeof PortfolioCustomBlockSchema>;

const SectionRefSchema = z.custom<PortfolioSectionRef>(
  (val): val is PortfolioSectionRef => {
    if (typeof val !== "string") return false;
    if ((BUILTIN_SECTION_IDS as readonly string[]).includes(val)) return true;
    if (val.startsWith("block:")) {
      return SAFE_BLOCK_ID_RE.test(val.slice("block:".length));
    }
    return false;
  },
);

export const PortfolioLayoutConfigSchema = z.object({
  navbar_style: z.enum(PORTFOLIO_NAVBAR_STYLES),
  hero_style: z.enum(PORTFOLIO_HERO_STYLES),
  font_pair: z.enum(PORTFOLIO_FONT_PAIRS),
  corner_style: z.enum(PORTFOLIO_CORNER_STYLES),
  projects_style: z.enum(PORTFOLIO_PROJECTS_STYLES),
  experience_style: z.enum(PORTFOLIO_EXPERIENCE_STYLES),
  skills_style: z.enum(PORTFOLIO_SKILLS_STYLES),
  footer_style: z.enum(PORTFOLIO_FOOTER_STYLES),
  show_marquee: z.boolean(),
  section_order: z.array(SectionRefSchema),
  hidden_sections: z.array(z.enum(BUILTIN_SECTION_IDS)),
});

export type PortfolioLayoutConfig = z.infer<typeof PortfolioLayoutConfigSchema>;

export const PortfolioDesignPatchSchema = z.object({
  template_id: z.enum(PORTFOLIO_TEMPLATE_IDS).optional(),
  accent_theme: z.enum(PORTFOLIO_ACCENT_IDS).optional(),
  reset_layout_to_template: z.boolean().optional(),
  navbar_style: z.enum(PORTFOLIO_NAVBAR_STYLES).optional(),
  hero_style: z.enum(PORTFOLIO_HERO_STYLES).optional(),
  font_pair: z.enum(PORTFOLIO_FONT_PAIRS).optional(),
  corner_style: z.enum(PORTFOLIO_CORNER_STYLES).optional(),
  projects_style: z.enum(PORTFOLIO_PROJECTS_STYLES).optional(),
  experience_style: z.enum(PORTFOLIO_EXPERIENCE_STYLES).optional(),
  skills_style: z.enum(PORTFOLIO_SKILLS_STYLES).optional(),
  footer_style: z.enum(PORTFOLIO_FOOTER_STYLES).optional(),
  show_marquee: z.boolean().optional(),
  section_order: z.array(SectionRefSchema).optional(),
  hidden_sections: z.array(z.enum(BUILTIN_SECTION_IDS)).optional(),
  hide_section: z.enum(BUILTIN_SECTION_IDS).optional(),
  show_section: z.enum(BUILTIN_SECTION_IDS).optional(),
  move_section_to_top: SectionRefSchema.optional(),
  add_block_kind: z.enum(PORTFOLIO_BLOCK_KINDS).optional(),
  add_block_position: z.enum(["top", "bottom"]).optional(),
});

export type PortfolioDesignPatch = z.infer<typeof PortfolioDesignPatchSchema>;

/**
 * Backward-compatible default modular layout for each studio template (`docs/17` §3.3).
 */
export function getDefaultLayoutConfig(templateId: PortfolioTemplateId): PortfolioLayoutConfig {
  switch (templateId) {
    case "studio-grid":
      return {
        navbar_style: "minimal",
        hero_style: "swiss-card",
        font_pair: "modern-geometric",
        corner_style: "sharp",
        projects_style: "browser-grid",
        experience_style: "ledger",
        skills_style: "matrix-grid",
        footer_style: "card-cta",
        show_marquee: true,
        section_order: ["projects", "experience", "skills"],
        hidden_sections: [],
      };
    case "midnight-craft":
      return {
        navbar_style: "floating-pill",
        hero_style: "cutout-showcase",
        font_pair: "modern-geometric",
        corner_style: "soft",
        projects_style: "cutout-cards",
        experience_style: "timeline",
        skills_style: "pills",
        footer_style: "inverted-curve",
        show_marquee: true,
        section_order: ["projects", "experience", "skills"],
        hidden_sections: [],
      };
    case "editorial-atelier":
    default:
      return {
        navbar_style: "minimal",
        hero_style: "split-arch",
        font_pair: "editorial-serif",
        corner_style: "balanced",
        projects_style: "gallery-alternating",
        experience_style: "ledger",
        skills_style: "pills",
        footer_style: "inverted-curve",
        show_marquee: true,
        section_order: ["projects", "experience", "skills"],
        hidden_sections: [],
      };
  }
}

function isOneOf<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

const RawCustomBlockSchema = z.object({
  id: z.string().trim().min(2).max(48).regex(SAFE_BLOCK_ID_RE),
  kind: z.enum(PORTFOLIO_BLOCK_KINDS),
  eyebrow: z.string().trim().max(40).default(""),
  title: z.string().trim().max(120).default(""),
  body: z.string().trim().max(480).default(""),
  align: z.enum(["left", "right"]).default("left"),
  images: z.array(PortfolioBlockImageSchema).default([]),
  achievements: z.array(PortfolioAchievementItemSchema).optional().default([]),
});

/**
 * Sanitizes raw `custom_blocks` JSONB into strictly validated, XSS-free blocks
 * obeying per-kind image limits and the 12-image global portfolio block cap.
 */
export function parseCustomBlocks(raw: unknown): PortfolioCustomBlock[] {
  if (!Array.isArray(raw)) return [];

  const seenIds = new Set<string>();
  const blocks: PortfolioCustomBlock[] = [];
  let totalImagesUsed = 0;

  for (const candidate of raw) {
    if (blocks.length >= MAX_CUSTOM_BLOCKS) break;
    const parsed = RawCustomBlockSchema.safeParse(candidate);
    if (!parsed.success) continue;

    const item = parsed.data;
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);

    const maxImagesForKind =
      item.kind === "photo-grid"
        ? MAX_IMAGES_PER_PHOTO_GRID
        : item.kind === "photo-split" || item.kind === "spotlight-banner"
          ? 1
          : 0;

    const cleanImages: PortfolioBlockImage[] = [];
    if (maxImagesForKind > 0) {
      for (const img of item.images) {
        if (cleanImages.length >= maxImagesForKind) break;
        if (totalImagesUsed >= MAX_TOTAL_BLOCK_IMAGES) break;
        const safeUrl = safeCoverDataUrl(img.data_url);
        if (!safeUrl) continue;
        cleanImages.push({
          id: img.id,
          data_url: safeUrl,
          caption: img.caption.trim().slice(0, 120),
          alt: img.alt.trim().slice(0, 120) || "Foto dokumentasi portofolio",
        });
        totalImagesUsed += 1;
      }
    }

    const cleanAchievements: PortfolioAchievementItem[] = [];
    if (item.kind === "achievements") {
      for (const ach of item.achievements ?? []) {
        if (cleanAchievements.length >= MAX_ACHIEVEMENTS_PER_BLOCK) break;
        let safeImage: string | null = null;
        if (ach.image_data_url && totalImagesUsed < MAX_TOTAL_BLOCK_IMAGES) {
          const checked = safeCoverDataUrl(ach.image_data_url);
          if (checked) {
            safeImage = checked;
            totalImagesUsed += 1;
          }
        }
        const safeCred = safePortfolioUrl(ach.credential_url) ?? "";
        cleanAchievements.push({
          id: ach.id,
          title: ach.title.trim().slice(0, 120),
          issuer: ach.issuer.trim().slice(0, 120),
          year: ach.year.trim().slice(0, 24),
          credential_url: safeCred,
          image_data_url: safeImage,
        });
      }
    }

    blocks.push({
      id: item.id,
      kind: item.kind,
      eyebrow: item.eyebrow.trim().slice(0, 40),
      title: item.title.trim().slice(0, 120),
      body: item.body.trim().slice(0, 480),
      align: item.align,
      images: cleanImages,
      achievements: cleanAchievements,
    });
  }

  return blocks;
}

/**
 * Resolves a possibly partial or empty `{}` `layout_config` against the active
 * template's defaults while keeping `section_order` synchronized with `customBlocks`.
 */
export function resolveLayoutConfig(
  templateId: PortfolioTemplateId,
  rawLayout?: unknown,
  customBlocks: readonly PortfolioCustomBlock[] = [],
): PortfolioLayoutConfig {
  const defaults = getDefaultLayoutConfig(templateId);
  const rec =
    rawLayout && typeof rawLayout === "object" && !Array.isArray(rawLayout)
      ? (rawLayout as Record<string, unknown>)
      : {};

  const validBlockRefs = new Set<PortfolioSectionRef>(
    customBlocks.map((b) => `block:${b.id}` as PortfolioSectionRef),
  );
  const rawOrder = Array.isArray(rec.section_order) ? rec.section_order : defaults.section_order;

  const normalizedOrder: PortfolioSectionRef[] = [];
  const seenRefs = new Set<PortfolioSectionRef>();
  for (const entry of rawOrder) {
    if (typeof entry !== "string") continue;
    const ref = entry as PortfolioSectionRef;
    const isBuiltin = (BUILTIN_SECTION_IDS as readonly string[]).includes(ref);
    const isKnownBlock = validBlockRefs.has(ref);
    if (!isBuiltin && !isKnownBlock) continue;
    if (seenRefs.has(ref)) continue;
    seenRefs.add(ref);
    normalizedOrder.push(ref);
  }

  // Ensure every built-in section and existing custom block is represented cleanly.
  for (const builtin of BUILTIN_SECTION_IDS) {
    if (!seenRefs.has(builtin)) {
      seenRefs.add(builtin);
      normalizedOrder.push(builtin);
    }
  }
  for (const block of customBlocks) {
    const ref: PortfolioSectionRef = `block:${block.id}`;
    if (!seenRefs.has(ref)) {
      seenRefs.add(ref);
      normalizedOrder.push(ref);
    }
  }

  const rawHidden = Array.isArray(rec.hidden_sections) ? rec.hidden_sections : [];
  const hiddenSet = new Set<BuiltinSectionId>();
  for (const entry of rawHidden) {
    if (isOneOf(BUILTIN_SECTION_IDS, entry)) {
      hiddenSet.add(entry);
    }
  }

  return {
    navbar_style: isOneOf(PORTFOLIO_NAVBAR_STYLES, rec.navbar_style)
      ? rec.navbar_style
      : defaults.navbar_style,
    hero_style: isOneOf(PORTFOLIO_HERO_STYLES, rec.hero_style)
      ? rec.hero_style
      : defaults.hero_style,
    font_pair: isOneOf(PORTFOLIO_FONT_PAIRS, rec.font_pair)
      ? rec.font_pair
      : defaults.font_pair,
    corner_style: isOneOf(PORTFOLIO_CORNER_STYLES, rec.corner_style)
      ? rec.corner_style
      : defaults.corner_style,
    projects_style: isOneOf(PORTFOLIO_PROJECTS_STYLES, rec.projects_style)
      ? rec.projects_style
      : defaults.projects_style,
    experience_style: isOneOf(PORTFOLIO_EXPERIENCE_STYLES, rec.experience_style)
      ? rec.experience_style
      : defaults.experience_style,
    skills_style: isOneOf(PORTFOLIO_SKILLS_STYLES, rec.skills_style)
      ? rec.skills_style
      : defaults.skills_style,
    footer_style: isOneOf(PORTFOLIO_FOOTER_STYLES, rec.footer_style)
      ? rec.footer_style
      : defaults.footer_style,
    show_marquee:
      typeof rec.show_marquee === "boolean" ? rec.show_marquee : defaults.show_marquee,
    section_order: normalizedOrder,
    hidden_sections: [...hiddenSet],
  };
}

/**
 * Creates a clean, Indonesian starter custom block with a unique `blk-...` ID.
 */
export function createStarterCustomBlock(
  kind: PortfolioBlockKind,
  existingIds: readonly string[] = [],
): PortfolioCustomBlock {
  const used = new Set(existingIds);
  const prefix = `blk-${kind.replace(/[^a-z0-9]+/g, "-")}`;
  let idx = 1;
  while (used.has(`${prefix}-${idx}`)) {
    idx += 1;
  }
  const id = `${prefix}-${idx}`.slice(0, 48);

  switch (kind) {
    case "photo-grid":
      return {
        id,
        kind,
        eyebrow: "Dokumentasi",
        title: "Galeri karya & kegiatan",
        body: "Unggah 1 sampai 3 foto proyek, acara kampus, atau dokumentasi visual pilihanmu.",
        align: "left",
        images: [],
        achievements: [],
      };
    case "photo-split":
      return {
        id,
        kind,
        eyebrow: "Cerita singkat",
        title: "Proses di balik layar",
        body: "Ceritakan cara kerjamu, tantangan utama, atau kontribusi yang paling membanggakan.",
        align: "left",
        images: [],
        achievements: [],
      };
    case "spotlight-banner":
      return {
        id,
        kind,
        eyebrow: "Sorotan utama",
        title: "Momen atau karya unggulan",
        body: "Pasang foto lebar (16:9) untuk menonjolkan presentasi, pameran, atau proyek andalanmu.",
        align: "left",
        images: [],
        achievements: [],
      };
    case "quote-manifesto":
      return {
        id,
        kind,
        eyebrow: "Prinsip kerja",
        title: "Karya yang baik selalu berangkat dari empati dan bukti nyata.",
        body: "Ubah kutipan ini agar mencerminkan karakter dan nilai kerjamu sendiri.",
        align: "left",
        images: [],
        achievements: [],
      };
    case "achievements":
      return {
        id,
        kind,
        eyebrow: "Rekam prestasi",
        title: "Sertifikat, beasiswa & penghargaan",
        body: "",
        align: "left",
        images: [],
        achievements: [
          {
            id: `${id}-item-1`,
            title: "Contoh: Finalis Lomba Karya Tulis Nasional",
            issuer: "Nama penyelenggara",
            year: "2026",
            credential_url: "",
            image_data_url: null,
          },
        ],
      };
  }
}

export type PortfolioMediaDraftLike = {
  avatar_data_url?: string | null;
  projects: readonly { cover_data_url?: string | null }[];
  custom_blocks: readonly PortfolioCustomBlock[];
};

export type PortfolioMediaBudgetSummary = {
  totalBytes: number;
  maxBytes: number;
  remainingBytes: number;
  ratio: number;
  exceeded: boolean;
  totalImageCount: number;
  blockImageCount: number;
  maxBlockImages: number;
  breakdown: {
    avatarBytes: number;
    projectCoverBytes: number;
    customBlockBytes: number;
  };
};

/**
 * Deterministically computes total local media payload bytes across avatar,
 * project covers, custom photo blocks, and achievement certificate photos.
 */
export function estimatePortfolioMediaBytes(
  draft: PortfolioMediaDraftLike,
): PortfolioMediaBudgetSummary {
  const avatarBytes = estimateDataUrlBytes(draft.avatar_data_url);
  let totalImageCount = avatarBytes > 0 ? 1 : 0;

  let projectCoverBytes = 0;
  for (const project of draft.projects) {
    const bytes = estimateDataUrlBytes(project.cover_data_url);
    if (bytes > 0) {
      projectCoverBytes += bytes;
      totalImageCount += 1;
    }
  }

  let customBlockBytes = 0;
  let blockImageCount = 0;
  for (const block of draft.custom_blocks) {
    for (const img of block.images) {
      const bytes = estimateDataUrlBytes(img.data_url);
      if (bytes > 0) {
        customBlockBytes += bytes;
        blockImageCount += 1;
        totalImageCount += 1;
      }
    }
    for (const ach of block.achievements ?? []) {
      const bytes = estimateDataUrlBytes(ach.image_data_url);
      if (bytes > 0) {
        customBlockBytes += bytes;
        blockImageCount += 1;
        totalImageCount += 1;
      }
    }
  }

  const totalBytes = avatarBytes + projectCoverBytes + customBlockBytes;
  const maxBytes = MAX_PORTFOLIO_TOTAL_MEDIA_BYTES;
  const remainingBytes = Math.max(0, maxBytes - totalBytes);
  const ratio = Math.min(1, totalBytes / maxBytes);

  return {
    totalBytes,
    maxBytes,
    remainingBytes,
    ratio,
    exceeded: totalBytes > maxBytes,
    totalImageCount,
    blockImageCount,
    maxBlockImages: MAX_TOTAL_BLOCK_IMAGES,
    breakdown: {
      avatarBytes,
      projectCoverBytes,
      customBlockBytes,
    },
  };
}

/** Formats bytes into Indonesian decimal MB string (e.g. "0,42 MB"). */
export function formatMediaSizeMb(bytes: number): string {
  const mb = Math.max(0, bytes) / 1_000_000;
  return `${mb.toFixed(2).replace(".", ",")} MB`;
}

export type ModularPortfolioMutable = {
  template_id: PortfolioTemplateId;
  accent_theme: PortfolioAccentId;
  layout_config: PortfolioLayoutConfig;
  custom_blocks: PortfolioCustomBlock[];
};

export function addCustomBlock<T extends ModularPortfolioMutable>(
  draft: T,
  block: PortfolioCustomBlock,
  position: "top" | "bottom" = "bottom",
): T {
  if (draft.custom_blocks.length >= MAX_CUSTOM_BLOCKS) {
    return draft;
  }
  const existingIds = new Set(draft.custom_blocks.map((b) => b.id));
  if (existingIds.has(block.id)) {
    return draft;
  }

  const nextBlocks = [...draft.custom_blocks, block];
  const currentLayout = resolveLayoutConfig(
    draft.template_id,
    draft.layout_config,
    draft.custom_blocks,
  );
  const ref: PortfolioSectionRef = `block:${block.id}`;
  const nextOrder: PortfolioSectionRef[] =
    position === "top"
      ? [ref, ...currentLayout.section_order]
      : [...currentLayout.section_order, ref];

  return {
    ...draft,
    custom_blocks: nextBlocks,
    layout_config: resolveLayoutConfig(
      draft.template_id,
      { ...currentLayout, section_order: nextOrder },
      nextBlocks,
    ),
  };
}

export function removeCustomBlock<T extends ModularPortfolioMutable>(
  draft: T,
  blockId: string,
): T {
  const nextBlocks = draft.custom_blocks.filter((b) => b.id !== blockId);
  if (nextBlocks.length === draft.custom_blocks.length) {
    return draft;
  }
  const refToRemove: PortfolioSectionRef = `block:${blockId}`;
  const currentLayout = resolveLayoutConfig(
    draft.template_id,
    draft.layout_config,
    draft.custom_blocks,
  );
  const nextOrder = currentLayout.section_order.filter((ref) => ref !== refToRemove);

  return {
    ...draft,
    custom_blocks: nextBlocks,
    layout_config: resolveLayoutConfig(
      draft.template_id,
      { ...currentLayout, section_order: nextOrder },
      nextBlocks,
    ),
  };
}

export function reorderPortfolioSection<T extends ModularPortfolioMutable>(
  draft: T,
  ref: PortfolioSectionRef,
  direction: "up" | "down",
): T {
  const currentLayout = resolveLayoutConfig(
    draft.template_id,
    draft.layout_config,
    draft.custom_blocks,
  );
  const order = [...currentLayout.section_order];
  const index = order.indexOf(ref);
  if (index < 0) return draft;

  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= order.length) return draft;

  const [moved] = order.splice(index, 1);
  order.splice(targetIndex, 0, moved);

  return {
    ...draft,
    layout_config: {
      ...currentLayout,
      section_order: order,
    },
  };
}

export function toggleBuiltinSectionVisibility<T extends ModularPortfolioMutable>(
  draft: T,
  sectionId: BuiltinSectionId,
  visible?: boolean,
): T {
  const currentLayout = resolveLayoutConfig(
    draft.template_id,
    draft.layout_config,
    draft.custom_blocks,
  );
  const hiddenSet = new Set<BuiltinSectionId>(currentLayout.hidden_sections);
  const currentlyVisible = !hiddenSet.has(sectionId);
  const nextVisible = visible ?? !currentlyVisible;

  if (nextVisible) {
    hiddenSet.delete(sectionId);
  } else {
    hiddenSet.add(sectionId);
  }

  return {
    ...draft,
    layout_config: {
      ...currentLayout,
      hidden_sections: [...hiddenSet],
    },
  };
}

function findOptionLabel<T extends string>(
  options: readonly StyleOptionMeta<T>[],
  id: T,
): string {
  return options.find((item) => item.id === id)?.label ?? id;
}

/**
 * Pure, deterministic, anti-overwrite design patch engine (`docs/17` §3.3 #2).
 *
 * Priority rule:
 * 1. When `template_id` changes and `reset_layout_to_template === true`,
 *    apply the target template's style defaults FIRST (preserving section order & blocks).
 * 2. Apply EVERY explicit slot override (`font_pair`, `navbar_style`, `hero_style`,
 *    `corner_style`, `projects_style`, `experience_style`, `skills_style`,
 *    `footer_style`, `show_marquee`) ON TOP so multi-attribute instructions never clobber
 *    each other.
 * 3. Never touches `is_published`, `privacy_flags`, or PII fields.
 */
export function applyPortfolioDesignPatch<T extends ModularPortfolioMutable>(
  draft: T,
  rawPatch: PortfolioDesignPatch,
): { draft: T; appliedSummary: string[] } {
  const parsedResult = PortfolioDesignPatchSchema.safeParse(rawPatch);
  if (!parsedResult.success) {
    return { draft, appliedSummary: [] };
  }
  const patch = parsedResult.data;
  const summary: string[] = [];

  let nextTemplateId = draft.template_id;
  let nextAccent = draft.accent_theme;
  let nextBlocks = [...draft.custom_blocks];
  let nextLayout = resolveLayoutConfig(
    draft.template_id,
    draft.layout_config,
    draft.custom_blocks,
  );

  // 1. Template & accent switch (optional layout reset FIRST before explicit overrides)
  if (patch.template_id && patch.template_id !== draft.template_id) {
    const targetTemplate = resolvePortfolioTemplate(patch.template_id);
    nextTemplateId = targetTemplate.id;
    nextAccent = resolvePortfolioAccent(
      nextTemplateId,
      patch.accent_theme ?? "default",
    );
    summary.push(`Tema: ${targetTemplate.name}`);

    if (patch.reset_layout_to_template === true) {
      const defaults = getDefaultLayoutConfig(nextTemplateId);
      nextLayout = {
        ...defaults,
        section_order: nextLayout.section_order,
        hidden_sections: nextLayout.hidden_sections,
      };
    }
  } else if (patch.accent_theme) {
    const resolvedAccent = resolvePortfolioAccent(nextTemplateId, patch.accent_theme);
    if (resolvedAccent !== nextAccent) {
      nextAccent = resolvedAccent;
      const tmpl = resolvePortfolioTemplate(nextTemplateId);
      const accentMeta = tmpl.accents.find((a) => a.id === resolvedAccent);
      summary.push(`Palet: ${accentMeta?.label ?? resolvedAccent}`);
    }
  } else if (patch.template_id && patch.reset_layout_to_template === true) {
    const defaults = getDefaultLayoutConfig(nextTemplateId);
    nextLayout = {
      ...defaults,
      section_order: nextLayout.section_order,
      hidden_sections: nextLayout.hidden_sections,
    };
    summary.push("Tata letak dikembalikan ke bawaan tema");
  }

  // 2. Apply explicit style slot overrides ON TOP (anti-overwrite guarantee)
  if (patch.navbar_style && patch.navbar_style !== nextLayout.navbar_style) {
    nextLayout = { ...nextLayout, navbar_style: patch.navbar_style };
    summary.push(`Navbar: ${findOptionLabel(NAVBAR_STYLE_OPTIONS, patch.navbar_style)}`);
  }
  if (patch.hero_style && patch.hero_style !== nextLayout.hero_style) {
    nextLayout = { ...nextLayout, hero_style: patch.hero_style };
    summary.push(`Hero: ${findOptionLabel(HERO_STYLE_OPTIONS, patch.hero_style)}`);
  }
  if (patch.font_pair && patch.font_pair !== nextLayout.font_pair) {
    nextLayout = { ...nextLayout, font_pair: patch.font_pair };
    summary.push(`Font: ${findOptionLabel(FONT_PAIR_OPTIONS, patch.font_pair)}`);
  }
  if (patch.corner_style && patch.corner_style !== nextLayout.corner_style) {
    nextLayout = { ...nextLayout, corner_style: patch.corner_style };
    summary.push(`Sudut: ${findOptionLabel(CORNER_STYLE_OPTIONS, patch.corner_style)}`);
  }
  if (patch.projects_style && patch.projects_style !== nextLayout.projects_style) {
    nextLayout = { ...nextLayout, projects_style: patch.projects_style };
    summary.push(`Proyek: ${findOptionLabel(PROJECTS_STYLE_OPTIONS, patch.projects_style)}`);
  }
  if (patch.experience_style && patch.experience_style !== nextLayout.experience_style) {
    nextLayout = { ...nextLayout, experience_style: patch.experience_style };
    summary.push(
      `Pengalaman: ${findOptionLabel(EXPERIENCE_STYLE_OPTIONS, patch.experience_style)}`,
    );
  }
  if (patch.skills_style && patch.skills_style !== nextLayout.skills_style) {
    nextLayout = { ...nextLayout, skills_style: patch.skills_style };
    summary.push(`Keterampilan: ${findOptionLabel(SKILLS_STYLE_OPTIONS, patch.skills_style)}`);
  }
  if (patch.footer_style && patch.footer_style !== nextLayout.footer_style) {
    nextLayout = { ...nextLayout, footer_style: patch.footer_style };
    summary.push(`Footer: ${findOptionLabel(FOOTER_STYLE_OPTIONS, patch.footer_style)}`);
  }
  if (typeof patch.show_marquee === "boolean" && patch.show_marquee !== nextLayout.show_marquee) {
    nextLayout = { ...nextLayout, show_marquee: patch.show_marquee };
    summary.push(patch.show_marquee ? "Pita berjalan: aktif" : "Pita berjalan: disembunyikan");
  }

  // 3. Section visibility
  if (patch.hidden_sections) {
    nextLayout = { ...nextLayout, hidden_sections: [...new Set(patch.hidden_sections)] };
    summary.push("Visibilitas section diperbarui");
  }
  if (patch.hide_section && !nextLayout.hidden_sections.includes(patch.hide_section)) {
    nextLayout = {
      ...nextLayout,
      hidden_sections: [...nextLayout.hidden_sections, patch.hide_section],
    };
    summary.push(`Sembunyikan: ${BUILTIN_SECTION_LABELS[patch.hide_section]}`);
  }
  if (patch.show_section && nextLayout.hidden_sections.includes(patch.show_section)) {
    nextLayout = {
      ...nextLayout,
      hidden_sections: nextLayout.hidden_sections.filter((id) => id !== patch.show_section),
    };
    summary.push(`Tampilkan: ${BUILTIN_SECTION_LABELS[patch.show_section]}`);
  }

  // 4. Add starter custom block
  let addedBlockRef: PortfolioSectionRef | null = null;
  if (patch.add_block_kind && nextBlocks.length < MAX_CUSTOM_BLOCKS) {
    const starter = createStarterCustomBlock(
      patch.add_block_kind,
      nextBlocks.map((b) => b.id),
    );
    nextBlocks = [...nextBlocks, starter];
    addedBlockRef = `block:${starter.id}`;
    const pos = patch.add_block_position ?? "bottom";
    nextLayout = {
      ...nextLayout,
      section_order:
        pos === "top"
          ? [addedBlockRef, ...nextLayout.section_order]
          : [...nextLayout.section_order, addedBlockRef],
    };
    summary.push(`Tambah blok: ${findOptionLabel(CUSTOM_BLOCK_KIND_OPTIONS, patch.add_block_kind)}`);
  }

  // 5. Explicit section order or move-to-top
  if (patch.section_order) {
    nextLayout = { ...nextLayout, section_order: patch.section_order };
    summary.push("Urutan section diperbarui");
  }
  if (patch.move_section_to_top) {
    const target = patch.move_section_to_top;
    const existsInOrder = nextLayout.section_order.includes(target);
    if (existsInOrder && nextLayout.section_order[0] !== target) {
      nextLayout = {
        ...nextLayout,
        section_order: [target, ...nextLayout.section_order.filter((ref) => ref !== target)],
      };
      const label = (BUILTIN_SECTION_IDS as readonly string[]).includes(target)
        ? BUILTIN_SECTION_LABELS[target as BuiltinSectionId]
        : "Blok kustom";
      summary.push(`Pindah ke atas: ${label}`);
    }
  }

  const finalLayout = resolveLayoutConfig(nextTemplateId, nextLayout, nextBlocks);
  const nextDraft: T = {
    ...draft,
    template_id: nextTemplateId,
    accent_theme: nextAccent,
    layout_config: finalLayout,
    custom_blocks: nextBlocks,
  };

  return { draft: nextDraft, appliedSummary: summary };
}

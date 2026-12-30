/**
 * Studio-Grade Portfolio Template & Curated Palette Catalog (ADR 0017 / G3.1).
 *
 * All concrete colour values live exclusively in `design/portfolio-themes.css`
 * as `--pf-*` CSS custom properties so `apps/web` stays 100% compliant with
 * `check:tokens` while every portfolio template renders a distinct visual world.
 */

export const PORTFOLIO_TEMPLATE_IDS = [
  "editorial-atelier",
  "studio-grid",
  "midnight-craft",
] as const;

export type PortfolioTemplateId = (typeof PORTFOLIO_TEMPLATE_IDS)[number];

export const PORTFOLIO_ACCENT_IDS = [
  "default",
  "terracotta",
  "sage",
  "crimson",
  "cobalt",
  "vermilion",
  "teal",
  "champagne",
  "sky",
  "emerald",
] as const;

export type PortfolioAccentId = (typeof PORTFOLIO_ACCENT_IDS)[number];

export type PortfolioAccentPreset = {
  id: Exclude<PortfolioAccentId, "default">;
  label: string;
  mood: string;
};

export type PortfolioTemplateSpec = {
  id: PortfolioTemplateId;
  name: string;
  tagline: string;
  description: string;
  archetype: "editorial" | "swiss" | "dark-showcase";
  surfaceTone: "light" | "dark";
  typographyLabel: string;
  shapeSignature: string;
  bestFor: readonly string[];
  defaultAccent: Exclude<PortfolioAccentId, "default">;
  accents: readonly PortfolioAccentPreset[];
  /** Structural blueprint used by Studio Preview (G3.2), Public Page (G3.3), & PDF/PPTX. */
  layoutBlueprint: {
    heroStyle: "asymmetric-editorial" | "swiss-spec-header" | "obsidian-monolith";
    projectsStyle: "numbered-case-index" | "asymmetric-bento" | "spotlight-deck";
    experienceStyle: "editorial-ledger" | "spec-rows" | "timeline-rail";
  };
};

export const PORTFOLIO_TEMPLATES: readonly PortfolioTemplateSpec[] = [
  {
    id: "editorial-atelier",
    name: "Editorial Atelier",
    tagline: "Majalah desain hangat, serif kontras & ruang napas lega",
    description:
      "Komposisi asimetris bernuansa kertas hangat dengan judul serif bergaya publikasi studio, nomor indeks karya 01-06, dan garis tipis yang menonjolkan cerita setiap proyek.",
    archetype: "editorial",
    surfaceTone: "light",
    typographyLabel: "Instrument Serif + Public Sans + IBM Plex Mono",
    shapeSignature: "Garis tipis editorial, bingkai lengkung organik & indeks bernomor",
    bestFor: ["Desain & DKV", "Komunikasi & PR", "Pemasaran", "Bisnis", "Penulis"],
    defaultAccent: "terracotta",
    accents: [
      {
        id: "terracotta",
        label: "Ivory & Terracotta",
        mood: "Krem kertas hangat dengan aksen tanah liat tegas",
      },
      {
        id: "sage",
        label: "Stone & Forest Sage",
        mood: "Batu hangat dengan hijau hutan tenang bergaya Kinfolk",
      },
      {
        id: "crimson",
        label: "Parchment & Crimson",
        mood: "Kertas gading dengan merah editorial berkarakter",
      },
    ],
    layoutBlueprint: {
      heroStyle: "asymmetric-editorial",
      projectsStyle: "numbered-case-index",
      experienceStyle: "editorial-ledger",
    },
  },
  {
    id: "studio-grid",
    name: "Studio Grid",
    tagline: "Grid arsitektural Swiss presisi, cepat dipindai HR dalam 10 detik",
    description:
      "Struktur 12 kolom berbatas garis 1px tajam ala studio produk modern. Proyek utama mendapat sorotan penuh diikuti metrik dampak, daftar keterampilan terukur, dan lembar spesifikasi rapi.",
    archetype: "swiss",
    surfaceTone: "light",
    typographyLabel: "Sora + Public Sans + IBM Plex Mono",
    shapeSignature: "Grid arsitektural 1px, sudut bevel ringan & tabel spesifikasi",
    bestFor: ["Software & Web", "Data & Analitik", "UI/UX & Produk", "Keuangan", "Teknik"],
    defaultAccent: "cobalt",
    accents: [
      {
        id: "cobalt",
        label: "Daylight & Cobalt",
        mood: "Putih arsitektural bersih dengan biru kobalt tajam",
      },
      {
        id: "vermilion",
        label: "Swiss Paper & Vermilion",
        mood: "Kertas hangat Swiss dengan aksen merah-oranye sinyal",
      },
      {
        id: "teal",
        label: "Nordic Ice & Petrol",
        mood: "Permukaan dingin terang dengan biru-hijau petrol tenang",
      },
    ],
    layoutBlueprint: {
      heroStyle: "swiss-spec-header",
      projectsStyle: "asymmetric-bento",
      experienceStyle: "spec-rows",
    },
  },
  {
    id: "midnight-craft",
    name: "Midnight Craft",
    tagline: "Galeri gelap dramatis dengan aksen hangat kontras tinggi",
    description:
      "Kanvas obsidian matte bebas gradien neon berlebih, dipadukan bingkai cahaya tepi halus dan sorotan karya berkontras tinggi yang membuat tangkapan layar proyek langsung mencuri perhatian.",
    archetype: "dark-showcase",
    surfaceTone: "dark",
    typographyLabel: "Sora + Instrument Serif + IBM Plex Mono",
    shapeSignature: "Panel obsidian bertepi specular tipis & kartu sorotan kontras tinggi",
    bestFor: ["Frontend & Kreatif", "UI/UX & Motion", "Multimedia & 3D", "Game Dev", "Fotografi"],
    defaultAccent: "champagne",
    accents: [
      {
        id: "champagne",
        label: "Obsidian & Champagne",
        mood: "Arang gelap matte dengan emas sampanye hangat elegan",
      },
      {
        id: "sky",
        label: "Deep Navy & Luminous Sky",
        mood: "Biru malam pekat dengan aksen biru langit jernih",
      },
      {
        id: "emerald",
        label: "Carbon & Crisp Mint",
        mood: "Grafit gelap bersih dengan aksen hijau mint segar",
      },
    ],
    layoutBlueprint: {
      heroStyle: "obsidian-monolith",
      projectsStyle: "spotlight-deck",
      experienceStyle: "timeline-rail",
    },
  },
] as const;

const TEMPLATE_MAP = new Map<PortfolioTemplateId, PortfolioTemplateSpec>(
  PORTFOLIO_TEMPLATES.map((item) => [item.id, item]),
);

export function isPortfolioTemplateId(value: string): value is PortfolioTemplateId {
  return TEMPLATE_MAP.has(value as PortfolioTemplateId);
}

export function resolvePortfolioTemplate(value?: string | null): PortfolioTemplateSpec {
  if (value && isPortfolioTemplateId(value)) {
    return TEMPLATE_MAP.get(value)!;
  }
  return PORTFOLIO_TEMPLATES[0];
}

export function resolvePortfolioAccent(
  templateId: PortfolioTemplateId,
  accent?: string | null,
): Exclude<PortfolioAccentId, "default"> {
  const template = resolvePortfolioTemplate(templateId);
  if (!accent || accent === "default") {
    return template.defaultAccent;
  }
  const match = template.accents.find((item) => item.id === accent);
  return match ? match.id : template.defaultAccent;
}

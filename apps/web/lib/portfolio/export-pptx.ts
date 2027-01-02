/**
 * 100% Client-Side Lazy-Loaded PPTX Portfolio Slide Exporter (ADR 0018 / G3.5).
 *
 * - Dynamically imports `pptxgenjs` only when the user clicks "Unduh PPTX"
 *   (0 KB added to initial route bundles).
 * - Palette values are loaded from `design/portfolio-palettes.json` outside
 *   `apps/web` so `check:tokens` remains 100% pure.
 * - Full parity with `layout_config.section_order`, `hidden_sections`,
 *   projects, experiences, skills, and all 5 custom block kinds (including
 *   compressed local gallery & certificate photos).
 * - Strict character limits per slide slot prevent text clipping in PowerPoint,
 *   Google Slides, and Canva.
 */

import rawPalettes from "../../../../design/portfolio-palettes.json";

import {
  activePortfolioContacts,
  formatGpaId,
  initialsFromName,
} from "@/components/portfolio/portfolio-primitives";

import type { PublicPortfolioView } from "./auto-fill";
import {
  resolveLayoutConfig,
  type BuiltinSectionId,
  type PortfolioCustomBlock,
  type PortfolioFontPair,
} from "./layout";
import { resolvePortfolioAccent, resolvePortfolioTemplate } from "./themes";

export type PptxPalette = {
  bg: string;
  surface: string;
  surfaceElevated: string;
  ink: string;
  inkMuted: string;
  inkSoft: string;
  border: string;
  accent: string;
  accentSoft: string;
  accentInk: string;
  invertedBg: string;
  invertedInk: string;
  invertedMuted: string;
};

type PaletteCatalog = Record<string, Record<string, PptxPalette>>;
const PALETTES = rawPalettes as PaletteCatalog;

export type SlidePlanItem = {
  kind:
    | "cover"
    | "project"
    | "experience"
    | "skills"
    | "custom-block"
    | "closing";
  title: string;
  sectionRef?: string;
};

export type PortfolioSlideDeckPlan = {
  fileName: string;
  templateId: PublicPortfolioView["template_id"];
  accentTheme: PublicPortfolioView["accent_theme"];
  palette: PptxPalette;
  fonts: {
    display: string;
    body: string;
    mono: string;
  };
  slides: SlidePlanItem[];
};

const PPTX_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/**
 * PowerPoint desktop & LibreOffice often fail to render embedded WebP data URLs.
 * Convert `data:image/webp` locally to JPEG via offscreen `<canvas>` (B-07).
 */
export async function normalizeImageDataForPptx(
  dataUrl: string | null | undefined,
): Promise<string | null> {
  if (!dataUrl) return null;
  if (!dataUrl.startsWith("data:image/webp")) return dataUrl;
  if (typeof document === "undefined" || typeof Image === "undefined") {
    return dataUrl;
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("webp decode failed"));
      el.src = dataUrl;
    });
    const width = Math.max(1, img.naturalWidth || img.width);
    const height = Math.max(1, img.naturalHeight || img.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const jpeg = canvas.toDataURL("image/jpeg", 0.9);
    return jpeg.startsWith("data:image/jpeg;base64,") ? jpeg : dataUrl;
  } catch {
    return dataUrl;
  }
}

async function normalizePortfolioImagesForPptx(
  portfolio: PublicPortfolioView,
): Promise<PublicPortfolioView> {
  const avatar = await normalizeImageDataForPptx(portfolio.avatar_data_url);
  const projects = await Promise.all(
    portfolio.projects.map(async (proj) => ({
      ...proj,
      cover_data_url: await normalizeImageDataForPptx(proj.cover_data_url),
    })),
  );
  const custom_blocks = await Promise.all(
    (portfolio.custom_blocks ?? []).map(async (blk) => ({
      ...blk,
      images: await Promise.all(
        blk.images.map(async (img) => ({
          ...img,
          data_url: (await normalizeImageDataForPptx(img.data_url)) ?? img.data_url,
        })),
      ),
      achievements: await Promise.all(
        blk.achievements.map(async (item) => ({
          ...item,
          image_data_url: await normalizeImageDataForPptx(item.image_data_url),
        })),
      ),
    })),
  );
  return {
    ...portfolio,
    avatar_data_url: avatar,
    projects,
    custom_blocks,
  };
}

function clampText(raw: string | null | undefined, maxChars: number): string {
  if (!raw) return "";
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, Math.max(1, maxChars - 3)).trim()}...`;
}

export function resolvePptxPalette(
  templateId: PublicPortfolioView["template_id"],
  accentTheme: PublicPortfolioView["accent_theme"],
): PptxPalette {
  const tpl = resolvePortfolioTemplate(templateId);
  const accent = resolvePortfolioAccent(tpl.id, accentTheme);
  return (
    PALETTES[tpl.id]?.[accent] ??
    PALETTES[tpl.id]?.[tpl.defaultAccent] ??
    PALETTES["editorial-atelier"].terracotta
  );
}

function resolvePptxFonts(fontPair: PortfolioFontPair): {
  display: string;
  body: string;
  mono: string;
} {
  switch (fontPair) {
    case "editorial-serif":
    case "warm-creative":
      return { display: "Georgia", body: "Calibri", mono: "Consolas" };
    case "tech-mono":
      return { display: "Calibri", body: "Consolas", mono: "Consolas" };
    case "modern-geometric":
    default:
      return { display: "Calibri", body: "Calibri", mono: "Consolas" };
  }
}

export function buildPortfolioPptxFilename(
  portfolio: Pick<PublicPortfolioView, "slug">,
): string {
  const safeSlug = portfolio.slug.replace(/[^a-z0-9-]/gi, "").toLowerCase() || "mahasiswa";
  return `portofolio-${safeSlug}-internsync.pptx`;
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Pure deterministic slide deck blueprint respecting `section_order`,
 * `hidden_sections`, and all 5 custom block kinds.
 */
export function buildPortfolioSlideDeckPlan(
  portfolio: PublicPortfolioView,
): PortfolioSlideDeckPlan {
  const blocks = portfolio.custom_blocks ?? [];
  const layout = resolveLayoutConfig(
    portfolio.template_id,
    portfolio.layout_config,
    blocks,
  );
  const hiddenSet = new Set<BuiltinSectionId>(layout.hidden_sections);
  const blockMap = new Map<string, PortfolioCustomBlock>(blocks.map((b) => [b.id, b]));

  const slides: SlidePlanItem[] = [
    { kind: "cover", title: portfolio.display_name || "Portofolio Mahasiswa", sectionRef: "hero" },
  ];

  for (const ref of layout.section_order) {
    if (ref === "projects" && !hiddenSet.has("projects")) {
      for (const proj of portfolio.projects) {
        slides.push({
          kind: "project",
          title: proj.title || "Proyek Pilihan",
          sectionRef: "projects",
        });
      }
      continue;
    }

    if (ref === "experience" && !hiddenSet.has("experience") && portfolio.experiences.length > 0) {
      const pages = chunkArray(portfolio.experiences, 4);
      pages.forEach((_, idx) => {
        slides.push({
          kind: "experience",
          title: pages.length > 1 ? `Rekam Pengalaman (${idx + 1}/${pages.length})` : "Rekam Pengalaman",
          sectionRef: "experience",
        });
      });
      continue;
    }

    if (ref === "skills" && !hiddenSet.has("skills")) {
      const edu = portfolio.education;
      const hasEdu = Boolean(edu.program_name || edu.university_name || edu.semester || edu.gpa !== null);
      if (portfolio.skills.length > 0 || hasEdu) {
        slides.push({
          kind: "skills",
          title: "Keterampilan & Pendidikan",
          sectionRef: "skills",
        });
      }
      continue;
    }

    if (ref.startsWith("block:")) {
      const blk = blockMap.get(ref.slice("block:".length));
      if (!blk) continue;
      if (blk.kind === "achievements") {
        const pages = chunkArray(blk.achievements ?? [], 4);
        const total = Math.max(1, pages.length);
        for (let i = 0; i < total; i += 1) {
          slides.push({
            kind: "custom-block",
            title:
              total > 1
                ? `${blk.title || "Sertifikat & Prestasi"} (${i + 1}/${total})`
                : blk.title || "Sertifikat & Prestasi",
            sectionRef: ref,
          });
        }
      } else {
        slides.push({
          kind: "custom-block",
          title: blk.title || blk.eyebrow || "Bagian Tambahan",
          sectionRef: ref,
        });
      }
    }
  }

  slides.push({ kind: "closing", title: "Kontak & Kolaborasi", sectionRef: "footer" });

  return {
    fileName: buildPortfolioPptxFilename(portfolio),
    templateId: portfolio.template_id,
    accentTheme: portfolio.accent_theme,
    palette: resolvePptxPalette(portfolio.template_id, portfolio.accent_theme),
    fonts: resolvePptxFonts(layout.font_pair),
    slides,
  };
}

/**
 * Generates a real OpenXML `.pptx` presentation locally using lazy-loaded `pptxgenjs`.
 * Returns raw ZIP bytes (`Uint8Array`) for browser download or automated validation.
 */
export async function generatePortfolioPptxBuffer(
  rawPortfolio: PublicPortfolioView,
): Promise<{ bytes: Uint8Array; plan: PortfolioSlideDeckPlan }> {
  const portfolio = await normalizePortfolioImagesForPptx(rawPortfolio);
  const plan = buildPortfolioSlideDeckPlan(portfolio);
  const { palette, fonts } = plan;

  const mod = await import("pptxgenjs");
  const PptxGenJS = mod.default ?? (mod as unknown as typeof mod.default);
  const pres = new PptxGenJS();
  pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 inches (16:9)
  pres.author = portfolio.display_name || "Mahasiswa INTERNSYNC";
  pres.company = "INTERNSYNC";
  pres.subject = `Portofolio Magang - ${portfolio.display_name}`;
  pres.title = `${portfolio.display_name} | Portofolio INTERNSYNC`;

  const blocks = portfolio.custom_blocks ?? [];
  const layout = resolveLayoutConfig(
    portfolio.template_id,
    portfolio.layout_config,
    blocks,
  );
  const hiddenSet = new Set<BuiltinSectionId>(layout.hidden_sections);
  const blockMap = new Map<string, PortfolioCustomBlock>(blocks.map((b) => [b.id, b]));
  const edu = portfolio.education;
  const contacts = activePortfolioContacts(portfolio.contacts);
  const templateMeta = resolvePortfolioTemplate(portfolio.template_id);

  let slideIdx = 0;
  const addSlideFooter = (
    slide: ReturnType<typeof pres.addSlide>,
    dark = false,
  ) => {
    slideIdx += 1;
    slide.addText(`/p/${portfolio.slug}  ·  INTERNSYNC Auto-Portfolio`, {
      x: 0.7,
      y: 7.05,
      w: 8.5,
      h: 0.28,
      fontFace: fonts.mono,
      fontSize: 9,
      color: dark ? palette.invertedMuted : palette.inkSoft,
    });
    slide.addText(String(slideIdx).padStart(2, "0"), {
      x: 11.8,
      y: 7.05,
      w: 0.85,
      h: 0.28,
      align: "right",
      fontFace: fonts.mono,
      fontSize: 9,
      bold: true,
      color: dark ? palette.accent : palette.inkSoft,
    });
  };

  // =========================================================================
  // SLIDE 1: COVER / HERO SLIDE
  // =========================================================================
  {
    const slide = pres.addSlide();
    slide.background = { color: palette.bg };

    // Top accent hairline
    slide.addShape("rect", {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.08,
      fill: { color: palette.accent },
      line: { color: palette.accent, pt: 0 },
    });

    if (portfolio.availability_label) {
      slide.addShape("roundRect", {
        x: 0.7,
        y: 0.55,
        w: 3.6,
        h: 0.36,
        rectRadius: 0.18,
        fill: { color: palette.accentSoft },
        line: { color: palette.border, pt: 0.75 },
      });
      slide.addText(clampText(portfolio.availability_label, 42), {
        x: 0.85,
        y: 0.57,
        w: 3.3,
        h: 0.32,
        fontFace: fonts.body,
        fontSize: 10,
        bold: true,
        color: palette.accent,
        valign: "middle",
      });
    }

    slide.addText(clampText(portfolio.display_name || "Mahasiswa INTERNSYNC", 55), {
      x: 0.7,
      y: 1.25,
      w: 7.6,
      h: 1.4,
      fontFace: fonts.display,
      fontSize: 40,
      bold: true,
      color: palette.ink,
      valign: "top",
    });

    if (portfolio.headline) {
      slide.addText(clampText(portfolio.headline, 120), {
        x: 0.7,
        y: 2.75,
        w: 7.4,
        h: 0.75,
        fontFace: fonts.body,
        fontSize: 16,
        bold: true,
        color: palette.accent,
        valign: "top",
      });
    }

    if (portfolio.bio) {
      slide.addText(clampText(portfolio.bio, 320), {
        x: 0.7,
        y: 3.6,
        w: 7.4,
        h: 1.65,
        fontFace: fonts.body,
        fontSize: 12,
        color: palette.inkMuted,
        valign: "top",
      });
    }

    // Academic summary bar at bottom-left
    const metaParts = [
      edu.program_name,
      edu.university_name,
      edu.final_year
        ? "Tingkat akhir"
        : edu.semester
          ? `Semester ${edu.semester}`
          : null,
      edu.gpa !== null ? `IPK ${formatGpaId(edu.gpa)}` : null,
      portfolio.location,
    ].filter(Boolean);

    if (metaParts.length > 0) {
      slide.addShape("roundRect", {
        x: 0.7,
        y: 5.65,
        w: 7.4,
        h: 0.75,
        rectRadius: 0.08,
        fill: { color: palette.surface },
        line: { color: palette.border, pt: 0.75 },
      });
      slide.addText(clampText(metaParts.join("  ·  "), 120), {
        x: 0.9,
        y: 5.72,
        w: 7.0,
        h: 0.6,
        fontFace: fonts.mono,
        fontSize: 10.5,
        color: palette.ink,
        valign: "middle",
      });
    }

    // Right portrait or studio monogram crest
    slide.addShape("roundRect", {
      x: 8.65,
      y: 0.85,
      w: 3.95,
      h: 5.55,
      rectRadius: 0.14,
      fill: { color: palette.surface },
      line: { color: palette.border, pt: 1 },
    });

    if (portfolio.avatar_data_url) {
      slide.addImage({
        data: portfolio.avatar_data_url,
        x: 8.8,
        y: 1.0,
        w: 3.65,
        h: 4.55,
        sizing: { type: "cover", w: 3.65, h: 4.55 },
      });
      slide.addText(clampText(edu.program_name || templateMeta.name, 38), {
        x: 8.8,
        y: 5.72,
        w: 3.65,
        h: 0.45,
        align: "center",
        fontFace: fonts.mono,
        fontSize: 10,
        bold: true,
        color: palette.accent,
        valign: "middle",
      });
    } else {
      slide.addText(initialsFromName(portfolio.display_name), {
        x: 8.8,
        y: 2.35,
        w: 3.65,
        h: 1.5,
        align: "center",
        fontFace: fonts.display,
        fontSize: 64,
        bold: true,
        color: palette.accent,
        valign: "middle",
      });
      slide.addText(`/p/${portfolio.slug}`, {
        x: 8.8,
        y: 4.0,
        w: 3.65,
        h: 0.4,
        align: "center",
        fontFace: fonts.mono,
        fontSize: 11,
        color: palette.inkMuted,
      });
      slide.addText(
        `${portfolio.projects.length} Karya  ·  ${portfolio.experiences.length} Pengalaman`,
        {
          x: 8.8,
          y: 5.55,
          w: 3.65,
          h: 0.45,
          align: "center",
          fontFace: fonts.mono,
          fontSize: 10,
          color: palette.inkSoft,
        },
      );
    }

    addSlideFooter(slide);
  }

  // =========================================================================
  // ORDERED CONTENT SLIDES (FOLLOWS section_order & hidden_sections)
  // =========================================================================
  let sectionCounter = 0;

  for (const ref of layout.section_order) {
    // --- PROJECTS ---
    if (ref === "projects" && !hiddenSet.has("projects")) {
      if (portfolio.projects.length === 0) continue;
      sectionCounter += 1;
      const secNum = String(sectionCounter).padStart(2, "0");

      portfolio.projects.forEach((project, idx) => {
        const slide = pres.addSlide();
        slide.background = { color: palette.bg };

        slide.addText(`${secNum} / KARYA ${String(idx + 1).padStart(2, "0")}`, {
          x: 0.7,
          y: 0.5,
          w: 6.0,
          h: 0.3,
          fontFace: fonts.mono,
          fontSize: 10,
          bold: true,
          color: palette.accent,
        });

        slide.addText(clampText(project.title, 75), {
          x: 0.7,
          y: 0.88,
          w: 6.2,
          h: 1.05,
          fontFace: fonts.display,
          fontSize: 26,
          bold: true,
          color: palette.ink,
          valign: "top",
        });

        const roleLine = [project.role, project.period].filter(Boolean).join("  ·  ");
        if (roleLine) {
          slide.addText(clampText(roleLine, 80), {
            x: 0.7,
            y: 1.98,
            w: 6.2,
            h: 0.35,
            fontFace: fonts.mono,
            fontSize: 10.5,
            color: palette.inkSoft,
          });
        }

        if (project.summary) {
          slide.addText(clampText(project.summary, 320), {
            x: 0.7,
            y: 2.45,
            w: 6.2,
            h: 1.75,
            fontFace: fonts.body,
            fontSize: 12.5,
            color: palette.inkMuted,
            valign: "top",
          });
        }

        if (project.impact) {
          slide.addShape("roundRect", {
            x: 0.7,
            y: 4.35,
            w: 6.2,
            h: 0.9,
            rectRadius: 0.08,
            fill: { color: palette.accentSoft },
            line: { color: palette.border, pt: 0.75 },
          });
          slide.addText(`DAMPAK TERUKUR\n${clampText(project.impact, 150)}`, {
            x: 0.9,
            y: 4.42,
            w: 5.8,
            h: 0.75,
            fontFace: fonts.body,
            fontSize: 11,
            bold: true,
            color: palette.ink,
            valign: "middle",
          });
        }

        if (project.tags.length > 0) {
          slide.addText(project.tags.slice(0, 6).join("   ·   "), {
            x: 0.7,
            y: 5.48,
            w: 6.2,
            h: 0.4,
            fontFace: fonts.mono,
            fontSize: 10,
            color: palette.inkSoft,
          });
        }

        if (project.links.length > 0) {
          project.links.slice(0, 2).forEach((link, lIdx) => {
            slide.addText(`${clampText(link.label, 24)} ->`, {
              x: 0.7 + lIdx * 2.4,
              y: 6.02,
              w: 2.2,
              h: 0.42,
              fontFace: fonts.body,
              fontSize: 11,
              bold: true,
              color: palette.accent,
              hyperlink: { url: link.url, tooltip: link.url },
            });
          });
        }

        // Right visual stage
        slide.addShape("roundRect", {
          x: 7.25,
          y: 0.85,
          w: 5.38,
          h: 5.6,
          rectRadius: 0.12,
          fill: { color: palette.surface },
          line: { color: palette.border, pt: 1 },
        });

        if (project.cover_data_url) {
          slide.addImage({
            data: project.cover_data_url,
            x: 7.45,
            y: 1.05,
            w: 4.98,
            h: 5.2,
            sizing: { type: "contain", w: 4.98, h: 5.2 },
          });
        } else {
          slide.addText(`FIG.${String(idx + 1).padStart(2, "0")}`, {
            x: 7.55,
            y: 1.15,
            w: 4.8,
            h: 0.35,
            fontFace: fonts.mono,
            fontSize: 10,
            color: palette.inkSoft,
          });
          slide.addText(String(idx + 1).padStart(2, "0"), {
            x: 7.55,
            y: 2.1,
            w: 4.8,
            h: 1.3,
            fontFace: fonts.display,
            fontSize: 56,
            bold: true,
            color: palette.accent,
          });
          slide.addText(clampText(project.title, 70), {
            x: 7.55,
            y: 3.5,
            w: 4.8,
            h: 1.4,
            fontFace: fonts.display,
            fontSize: 20,
            color: palette.ink,
          });
        }

        addSlideFooter(slide);
      });
      continue;
    }

    // --- EXPERIENCE ---
    if (ref === "experience" && !hiddenSet.has("experience") && portfolio.experiences.length > 0) {
      sectionCounter += 1;
      const secNum = String(sectionCounter).padStart(2, "0");
      const pages = chunkArray(portfolio.experiences, 4);

      pages.forEach((pageItems, pIdx) => {
        const slide = pres.addSlide();
        slide.background = { color: palette.bg };

        slide.addText(`${secNum} / PERJALANAN`, {
          x: 0.7,
          y: 0.5,
          w: 6.0,
          h: 0.3,
          fontFace: fonts.mono,
          fontSize: 10,
          bold: true,
          color: palette.accent,
        });
        slide.addText(
          pages.length > 1
            ? `Rekam Pengalaman (${pIdx + 1}/${pages.length})`
            : "Rekam Pengalaman",
          {
            x: 0.7,
            y: 0.85,
            w: 10.0,
            h: 0.65,
            fontFace: fonts.display,
            fontSize: 28,
            bold: true,
            color: palette.ink,
          },
        );

        pageItems.forEach((exp, idx) => {
          const y = 1.7 + idx * 1.25;
          slide.addShape("roundRect", {
            x: 0.7,
            y,
            w: 11.93,
            h: 1.08,
            rectRadius: 0.08,
            fill: { color: palette.surfaceElevated },
            line: { color: palette.border, pt: 0.75 },
          });
          slide.addShape("rect", {
            x: 0.7,
            y,
            w: 0.1,
            h: 1.08,
            fill: { color: palette.accent },
            line: { color: palette.accent, pt: 0 },
          });
          slide.addText(clampText(exp.period || "Aktif", 28), {
            x: 0.98,
            y: y + 0.16,
            w: 2.35,
            h: 0.35,
            fontFace: fonts.mono,
            fontSize: 10,
            color: palette.inkSoft,
          });
          const titleLine = exp.organization
            ? `${clampText(exp.title, 65)}  ·  ${clampText(exp.organization, 45)}`
            : clampText(exp.title, 85);
          slide.addText(titleLine, {
            x: 3.45,
            y: y + 0.12,
            w: 8.95,
            h: 0.34,
            fontFace: fonts.body,
            fontSize: 13,
            bold: true,
            color: palette.ink,
          });
          if (exp.highlight) {
            slide.addText(clampText(exp.highlight, 175), {
              x: 3.45,
              y: y + 0.48,
              w: 8.95,
              h: 0.5,
              fontFace: fonts.body,
              fontSize: 10.5,
              color: palette.inkMuted,
              valign: "top",
            });
          }
        });

        addSlideFooter(slide);
      });
      continue;
    }

    // --- SKILLS & EDUCATION ---
    if (ref === "skills" && !hiddenSet.has("skills")) {
      const hasEdu = Boolean(
        edu.program_name || edu.university_name || edu.semester || edu.gpa !== null,
      );
      if (portfolio.skills.length === 0 && !hasEdu) continue;

      sectionCounter += 1;
      const secNum = String(sectionCounter).padStart(2, "0");
      const slide = pres.addSlide();
      slide.background = { color: palette.bg };

      slide.addText(`${secNum} / KAPABILITAS`, {
        x: 0.7,
        y: 0.5,
        w: 6.0,
        h: 0.3,
        fontFace: fonts.mono,
        fontSize: 10,
        bold: true,
        color: palette.accent,
      });
      slide.addText("Keterampilan & Pendidikan", {
        x: 0.7,
        y: 0.85,
        w: 10.0,
        h: 0.65,
        fontFace: fonts.display,
        fontSize: 28,
        bold: true,
        color: palette.ink,
      });

      // Left: Skills grid (up to 18 displayed cleanly in 3x6 cells)
      const shownSkills = portfolio.skills.slice(0, 18);
      if (shownSkills.length > 0) {
        shownSkills.forEach((skill, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          const x = 0.7 + col * 2.55;
          const y = 1.75 + row * 0.78;
          slide.addShape("roundRect", {
            x,
            y,
            w: 2.38,
            h: 0.62,
            rectRadius: 0.08,
            fill: { color: palette.surfaceElevated },
            line: { color: palette.border, pt: 0.75 },
          });
          slide.addText(clampText(skill, 26), {
            x: x + 0.14,
            y: y + 0.05,
            w: 2.1,
            h: 0.52,
            fontFace: fonts.body,
            fontSize: 11,
            bold: true,
            color: palette.ink,
            valign: "middle",
          });
        });
      } else {
        slide.addText("Belum ada daftar keterampilan.", {
          x: 0.7,
          y: 1.85,
          w: 7.4,
          h: 0.5,
          fontFace: fonts.body,
          fontSize: 12,
          color: palette.inkMuted,
        });
      }

      // Right: Education Dossier Card
      if (hasEdu) {
        slide.addShape("roundRect", {
          x: 8.6,
          y: 1.75,
          w: 4.03,
          h: 4.4,
          rectRadius: 0.12,
          fill: { color: palette.surface },
          line: { color: palette.border, pt: 1 },
        });
        slide.addText("PENDIDIKAN", {
          x: 8.9,
          y: 2.05,
          w: 3.4,
          h: 0.3,
          fontFace: fonts.mono,
          fontSize: 10,
          bold: true,
          color: palette.accent,
        });
        if (edu.program_name) {
          slide.addText(clampText(edu.program_name, 70), {
            x: 8.9,
            y: 2.45,
            w: 3.4,
            h: 0.85,
            fontFace: fonts.display,
            fontSize: 18,
            bold: true,
            color: palette.ink,
          });
        }
        if (edu.university_name) {
          slide.addText(clampText(edu.university_name, 80), {
            x: 8.9,
            y: 3.4,
            w: 3.4,
            h: 0.7,
            fontFace: fonts.body,
            fontSize: 12,
            color: palette.inkMuted,
          });
        }
        const stageText = [
          edu.final_year
            ? "Mahasiswa tingkat akhir"
            : edu.semester
              ? `Semester ${edu.semester}`
              : null,
          edu.gpa !== null ? `IPK ${formatGpaId(edu.gpa)} / 4,00` : null,
        ]
          .filter(Boolean)
          .join("\n");
        if (stageText) {
          slide.addText(stageText, {
            x: 8.9,
            y: 4.5,
            w: 3.4,
            h: 1.1,
            fontFace: fonts.mono,
            fontSize: 11,
            bold: true,
            color: palette.ink,
          });
        }
      }

      addSlideFooter(slide);
      continue;
    }

    // --- CUSTOM BLOCKS (5 KINDS) ---
    if (ref.startsWith("block:")) {
      const blk = blockMap.get(ref.slice("block:".length));
      if (!blk) continue;

      sectionCounter += 1;
      const secNum = String(sectionCounter).padStart(2, "0");

      if (blk.kind === "quote-manifesto") {
        const slide = pres.addSlide();
        slide.background = { color: palette.surface };

        slide.addText(`${secNum} / ${(blk.eyebrow || "PRINSIP KERJA").toUpperCase()}`, {
          x: 1.1,
          y: 1.35,
          w: 11.1,
          h: 0.35,
          fontFace: fonts.mono,
          fontSize: 11,
          bold: true,
          color: palette.accent,
        });
        slide.addText(`"${clampText(blk.title || "Karya yang jelas berangkat dari empati dan bukti nyata.", 160)}"`, {
          x: 1.1,
          y: 1.95,
          w: 11.1,
          h: 2.8,
          fontFace: fonts.display,
          fontSize: 32,
          italic: true,
          color: palette.ink,
          valign: "middle",
        });
        if (blk.body) {
          slide.addText(clampText(blk.body, 280), {
            x: 1.1,
            y: 4.95,
            w: 10.5,
            h: 1.1,
            fontFace: fonts.body,
            fontSize: 13,
            color: palette.inkMuted,
          });
        }
        addSlideFooter(slide);
        continue;
      }

      if (blk.kind === "spotlight-banner") {
        const slide = pres.addSlide();
        slide.background = { color: palette.bg };

        const img = blk.images[0];
        if (img) {
          slide.addImage({
            data: img.data_url,
            x: 0.7,
            y: 0.55,
            w: 11.93,
            h: 4.25,
            sizing: { type: "cover", w: 11.93, h: 4.25 },
          });
        } else {
          slide.addShape("roundRect", {
            x: 0.7,
            y: 0.55,
            w: 11.93,
            h: 4.25,
            rectRadius: 0.12,
            fill: { color: palette.surface },
            line: { color: palette.border, pt: 1 },
          });
        }

        slide.addShape("roundRect", {
          x: 0.7,
          y: 4.95,
          w: 11.93,
          h: 1.85,
          rectRadius: 0.1,
          fill: { color: palette.surfaceElevated },
          line: { color: palette.border, pt: 0.75 },
        });
        slide.addText(`${secNum} / ${(blk.eyebrow || "SOROTAN").toUpperCase()}`, {
          x: 0.95,
          y: 5.08,
          w: 8.0,
          h: 0.28,
          fontFace: fonts.mono,
          fontSize: 10,
          bold: true,
          color: palette.accent,
        });
        slide.addText(clampText(blk.title || "Sorotan Karya", 90), {
          x: 0.95,
          y: 5.38,
          w: 11.4,
          h: 0.5,
          fontFace: fonts.display,
          fontSize: 22,
          bold: true,
          color: palette.ink,
        });
        if (blk.body) {
          slide.addText(clampText(blk.body, 220), {
            x: 0.95,
            y: 5.9,
            w: 11.4,
            h: 0.75,
            fontFace: fonts.body,
            fontSize: 11.5,
            color: palette.inkMuted,
          });
        }
        addSlideFooter(slide);
        continue;
      }

      if (blk.kind === "photo-split") {
        const slide = pres.addSlide();
        slide.background = { color: palette.bg };

        const photoOnRight = blk.align === "right";
        const photoX = photoOnRight ? 6.85 : 0.7;
        const textX = photoOnRight ? 0.7 : 6.85;

        slide.addShape("roundRect", {
          x: photoX,
          y: 0.85,
          w: 5.78,
          h: 5.55,
          rectRadius: 0.12,
          fill: { color: palette.surface },
          line: { color: palette.border, pt: 1 },
        });
        const img = blk.images[0];
        if (img) {
          slide.addImage({
            data: img.data_url,
            x: photoX + 0.18,
            y: 1.03,
            w: 5.42,
            h: img.caption ? 4.65 : 5.2,
            sizing: { type: "cover", w: 5.42, h: img.caption ? 4.65 : 5.2 },
          });
          if (img.caption) {
            slide.addText(clampText(img.caption, 85), {
              x: photoX + 0.2,
              y: 5.82,
              w: 5.38,
              h: 0.42,
              fontFace: fonts.mono,
              fontSize: 10,
              color: palette.inkMuted,
              valign: "middle",
            });
          }
        }

        slide.addText(`${secNum} / ${(blk.eyebrow || "CERITA").toUpperCase()}`, {
          x: textX,
          y: 1.2,
          w: 5.78,
          h: 0.3,
          fontFace: fonts.mono,
          fontSize: 10,
          bold: true,
          color: palette.accent,
        });
        slide.addText(clampText(blk.title || "Proses & Cerita", 80), {
          x: textX,
          y: 1.65,
          w: 5.78,
          h: 1.2,
          fontFace: fonts.display,
          fontSize: 28,
          bold: true,
          color: palette.ink,
        });
        if (blk.body) {
          slide.addText(clampText(blk.body, 380), {
            x: textX,
            y: 3.0,
            w: 5.78,
            h: 3.2,
            fontFace: fonts.body,
            fontSize: 13,
            color: palette.inkMuted,
            valign: "top",
          });
        }
        addSlideFooter(slide);
        continue;
      }

      if (blk.kind === "achievements") {
        const items = blk.achievements ?? [];
        const pages = items.length > 0 ? chunkArray(items, 4) : [[]];

        pages.forEach((pageItems, pIdx) => {
          const slide = pres.addSlide();
          slide.background = { color: palette.bg };

          slide.addText(`${secNum} / ${(blk.eyebrow || "PRESTASI & SERTIFIKAT").toUpperCase()}`, {
            x: 0.7,
            y: 0.5,
            w: 8.0,
            h: 0.3,
            fontFace: fonts.mono,
            fontSize: 10,
            bold: true,
            color: palette.accent,
          });
          slide.addText(
            pages.length > 1
              ? `${clampText(blk.title || "Sertifikat & Penghargaan", 55)} (${pIdx + 1}/${pages.length})`
              : clampText(blk.title || "Sertifikat & Penghargaan", 65),
            {
              x: 0.7,
              y: 0.85,
              w: 11.5,
              h: 0.65,
              fontFace: fonts.display,
              fontSize: 28,
              bold: true,
              color: palette.ink,
            },
          );

          pageItems.forEach((item, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const x = 0.7 + col * 6.1;
            const y = 1.75 + row * 2.55;

            slide.addShape("roundRect", {
              x,
              y,
              w: 5.83,
              h: 2.3,
              rectRadius: 0.1,
              fill: { color: palette.surfaceElevated },
              line: { color: palette.border, pt: 0.85 },
            });

            const textOffset = item.image_data_url ? 2.15 : 0.25;
            if (item.image_data_url) {
              slide.addImage({
                data: item.image_data_url,
                x: x + 0.2,
                y: y + 0.22,
                w: 1.75,
                h: 1.85,
                sizing: { type: "cover", w: 1.75, h: 1.85 },
              });
            }

            const issuerLine = [item.issuer || "Penghargaan", item.year].filter(Boolean).join("  ·  ");
            slide.addText(clampText(issuerLine, 48), {
              x: x + textOffset,
              y: y + 0.22,
              w: 5.83 - textOffset - 0.2,
              h: 0.3,
              fontFace: fonts.mono,
              fontSize: 9.5,
              bold: true,
              color: palette.accent,
            });
            slide.addText(clampText(item.title, 85), {
              x: x + textOffset,
              y: y + 0.58,
              w: 5.83 - textOffset - 0.2,
              h: 1.0,
              fontFace: fonts.body,
              fontSize: 13,
              bold: true,
              color: palette.ink,
              valign: "top",
            });
            if (item.credential_url) {
              slide.addText("Lihat bukti sertifikat ->", {
                x: x + textOffset,
                y: y + 1.72,
                w: 5.83 - textOffset - 0.2,
                h: 0.35,
                fontFace: fonts.body,
                fontSize: 10,
                bold: true,
                color: palette.accent,
                hyperlink: { url: item.credential_url, tooltip: item.credential_url },
              });
            }
          });

          addSlideFooter(slide);
        });
        continue;
      }

      // Default custom block: "photo-grid" (1-3 captioned photos)
      const slide = pres.addSlide();
      slide.background = { color: palette.bg };

      slide.addText(`${secNum} / ${(blk.eyebrow || "GALERI FOTO").toUpperCase()}`, {
        x: 0.7,
        y: 0.5,
        w: 8.0,
        h: 0.3,
        fontFace: fonts.mono,
        fontSize: 10,
        bold: true,
        color: palette.accent,
      });
      slide.addText(clampText(blk.title || "Galeri Dokumentasi", 70), {
        x: 0.7,
        y: 0.85,
        w: 11.8,
        h: 0.6,
        fontFace: fonts.display,
        fontSize: 28,
        bold: true,
        color: palette.ink,
      });
      if (blk.body) {
        slide.addText(clampText(blk.body, 180), {
          x: 0.7,
          y: 1.48,
          w: 11.8,
          h: 0.48,
          fontFace: fonts.body,
          fontSize: 11.5,
          color: palette.inkMuted,
        });
      }

      const imgs = blk.images.slice(0, 3);
      if (imgs.length > 0) {
        const gap = 0.28;
        const totalW = 11.93;
        const cardW = (totalW - gap * (imgs.length - 1)) / imgs.length;
        imgs.forEach((img, idx) => {
          const x = 0.7 + idx * (cardW + gap);
          slide.addShape("roundRect", {
            x,
            y: 2.15,
            w: cardW,
            h: 4.5,
            rectRadius: 0.1,
            fill: { color: palette.surfaceElevated },
            line: { color: palette.border, pt: 0.85 },
          });
          slide.addImage({
            data: img.data_url,
            x: x + 0.12,
            y: 2.27,
            w: cardW - 0.24,
            h: 3.65,
            sizing: { type: "cover", w: cardW - 0.24, h: 3.65 },
          });
          if (img.caption) {
            slide.addText(clampText(img.caption, 70), {
              x: x + 0.15,
              y: 6.02,
              w: cardW - 0.3,
              h: 0.5,
              fontFace: fonts.body,
              fontSize: 10,
              color: palette.inkMuted,
              valign: "middle",
            });
          }
        });
      }
      addSlideFooter(slide);
    }
  }

  // =========================================================================
  // FINAL SLIDE: CLOSING / CONTACT
  // =========================================================================
  {
    const slide = pres.addSlide();
    slide.background = { color: palette.invertedBg };

    slide.addText("MARI TERHUBUNG", {
      x: 0.9,
      y: 1.45,
      w: 8.0,
      h: 0.35,
      fontFace: fonts.mono,
      fontSize: 11,
      bold: true,
      color: palette.accent,
    });
    slide.addText("Siap berkontribusi untuk tim magangmu.", {
      x: 0.9,
      y: 1.95,
      w: 11.2,
      h: 1.4,
      fontFace: fonts.display,
      fontSize: 40,
      bold: true,
      color: palette.invertedInk,
    });
    slide.addText(clampText(portfolio.display_name, 65), {
      x: 0.9,
      y: 3.55,
      w: 10.0,
      h: 0.5,
      fontFace: fonts.body,
      fontSize: 16,
      color: palette.invertedMuted,
    });

    if (contacts.length > 0) {
      contacts.slice(0, 4).forEach((item, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const x = 0.9 + col * 5.6;
        const y = 4.45 + row * 0.85;
        slide.addShape("roundRect", {
          x,
          y,
          w: 5.2,
          h: 0.65,
          rectRadius: 0.32,
          fill: { color: idx === 0 ? palette.accent : palette.surfaceElevated },
          line: { color: palette.border, pt: 0.75 },
        });
        slide.addText(clampText(`${item.label}  ->`, 44), {
          x: x + 0.25,
          y: y + 0.08,
          w: 4.7,
          h: 0.48,
          fontFace: fonts.body,
          fontSize: 12,
          bold: true,
          color: idx === 0 ? palette.accentInk : palette.ink,
          valign: "middle",
          hyperlink: { url: item.href, tooltip: item.href },
        });
      });
    }

    addSlideFooter(slide, true);
  }

  const output = await pres.write({ outputType: "uint8array" });
  const bytes =
    output instanceof Uint8Array
      ? output
      : output instanceof ArrayBuffer
        ? new Uint8Array(output)
        : new Uint8Array(Buffer.from(output as string, "binary"));

  return { bytes, plan };
}

/**
 * Generates and downloads the editable `.pptx` slide deck locally in the browser.
 */
export async function downloadPortfolioPptx(
  portfolio: PublicPortfolioView,
): Promise<{ fileName: string; slideCount: number }> {
  const { bytes, plan } = await generatePortfolioPptxBuffer(portfolio);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: PPTX_MIME });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = plan.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return { fileName: plan.fileName, slideCount: plan.slides.length };
}

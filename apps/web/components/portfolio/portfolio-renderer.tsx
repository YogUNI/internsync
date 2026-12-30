import {
  BUILTIN_SECTION_LABELS,
  resolveLayoutConfig,
  type BuiltinSectionId,
  type PortfolioCustomBlock,
  type PublicPortfolioView,
} from "@/lib/portfolio";
import { cn } from "@/lib/utils";

import { SkillMarqueeRibbon } from "./portfolio-primitives";
import { PortfolioCustomBlockView } from "./sections/portfolio-custom-block";
import { PortfolioExperience } from "./sections/portfolio-experience";
import { PortfolioFooter } from "./sections/portfolio-footer";
import { PortfolioHero } from "./sections/portfolio-hero";
import { PortfolioNavbar, type PortfolioNavItem } from "./sections/portfolio-navbar";
import { PortfolioProjects } from "./sections/portfolio-projects";
import { PortfolioSkills } from "./sections/portfolio-skills";

export type PortfolioRendererProps = {
  portfolio: PublicPortfolioView;
  /** Forces compact single-column layout when previewing Mobile frame inside desktop editor. */
  compact?: boolean;
  showInternsyncBadge?: boolean;
};

/**
 * Unified Single-Source-of-Truth Modular Portfolio Renderer (docs/17 / G3.4B).
 *
 * Powers Studio Split Preview (`/portofolio`), Fullscreen Preview Modal,
 * Public Portfolio Web (`/p/[slug]`), and 1-Click Vector PDF (`@media print`)
 * identically across all 3 templates × 9 palettes × 4 font pairings × 3 corner
 * styles × modular Navbar/Hero/Projects/Experience/Skills/Footer & 5 Custom Blocks.
 */
export function PortfolioRenderer({
  portfolio,
  compact = false,
  showInternsyncBadge = true,
}: PortfolioRendererProps) {
  const blocks = portfolio.custom_blocks ?? [];
  const layout = resolveLayoutConfig(portfolio.template_id, portfolio.layout_config, blocks);
  const hiddenSet = new Set<BuiltinSectionId>(layout.hidden_sections);
  const blockMap = new Map<string, PortfolioCustomBlock>(blocks.map((b) => [b.id, b]));

  const visibleOrderedRefs = layout.section_order.filter((ref) => {
    if (ref.startsWith("block:")) {
      return blockMap.has(ref.slice("block:".length));
    }
    return !hiddenSet.has(ref as BuiltinSectionId);
  });

  // Build dynamic navbar items pointing strictly to visible sections (zero dead links)
  const navItems: PortfolioNavItem[] = [];
  for (const ref of visibleOrderedRefs) {
    if (ref === "projects") {
      navItems.push({ href: "#pf-projects", label: "Karya" });
    } else if (ref === "experience") {
      navItems.push({ href: "#pf-experience", label: "Pengalaman" });
    } else if (ref === "skills") {
      navItems.push({ href: "#pf-skills", label: "Keahlian" });
    }
  }
  navItems.push({ href: "#pf-contact", label: "Kontak" });

  // Hero primary CTA jumps to the first visible section (or #pf-contact if all hidden)
  const firstVisible = visibleOrderedRefs[0] ?? null;
  let primarySectionHref = "#pf-contact";
  let primarySectionLabel = "Lihat Kontak";
  if (firstVisible === "projects") {
    primarySectionHref = "#pf-projects";
    primarySectionLabel = `Jelajahi Karya (${portfolio.projects.length})`;
  } else if (firstVisible === "experience") {
    primarySectionHref = "#pf-experience";
    primarySectionLabel = `Lihat ${BUILTIN_SECTION_LABELS.experience}`;
  } else if (firstVisible === "skills") {
    primarySectionHref = "#pf-skills";
    primarySectionLabel = `Lihat ${BUILTIN_SECTION_LABELS.skills}`;
  } else if (firstVisible && firstVisible.startsWith("block:")) {
    const blk = blockMap.get(firstVisible.slice("block:".length));
    if (blk) {
      primarySectionHref = `#pf-block-${blk.id}`;
      primarySectionLabel = blk.title ? blk.title.slice(0, 26) : "Lihat Sorotan";
    }
  }

  const marqueeVariant =
    portfolio.template_id === "studio-grid"
      ? "swiss"
      : portfolio.template_id === "midnight-craft"
        ? "midnight"
        : "editorial";

  const marqueeItems =
    portfolio.skills.length > 0
      ? portfolio.skills
      : [
          portfolio.education.program_name || "Portofolio Mahasiswa",
          "Studi Kasus Nyata",
          "Siap Magang",
        ];

  const isMidnight = portfolio.template_id === "midnight-craft";
  const footerNumber = String(visibleOrderedRefs.length + 1).padStart(2, "0");

  return (
    <article
      className="pf-canvas min-h-full w-full overflow-x-clip"
      data-pf-template={portfolio.template_id}
      data-pf-accent={portfolio.accent_theme}
      data-pf-font={layout.font_pair}
      data-pf-corner={layout.corner_style}
    >
      {/* Top Spotlight Header Region (Navbar + Hero) */}
      <div
        className={cn(
          "pf-hero-spotlight",
          isMidnight && "pf-architect-grid border-b border-[var(--pf-border)]",
          portfolio.template_id === "studio-grid" && "border-b border-[var(--pf-border)]",
        )}
      >
        <PortfolioNavbar
          portfolio={portfolio}
          style={layout.navbar_style}
          navItems={navItems}
          compact={compact}
        />

        <PortfolioHero
          portfolio={portfolio}
          style={layout.hero_style}
          primarySectionHref={primarySectionHref}
          primarySectionLabel={primarySectionLabel}
          compact={compact}
        />
      </div>

      {/* Optional Kinetic Skill Marquee Ribbon */}
      {layout.show_marquee ? (
        <SkillMarqueeRibbon items={marqueeItems} variant={marqueeVariant} />
      ) : null}

      {/* Ordered Modular Content Sections + Custom Blocks */}
      {visibleOrderedRefs.length > 0 ? (
        <div
          className={cn(
            "mx-auto flex max-w-5xl flex-col gap-12",
            compact ? "px-5 py-8" : "px-6 py-12 sm:px-10 sm:py-16",
          )}
        >
          {visibleOrderedRefs.map((ref, idx) => {
            const sectionNumber = String(idx + 1).padStart(2, "0");

            if (ref === "projects") {
              return (
                <PortfolioProjects
                  key="projects"
                  portfolio={portfolio}
                  style={layout.projects_style}
                  sectionNumber={sectionNumber}
                  compact={compact}
                />
              );
            }

            if (ref === "experience") {
              return (
                <PortfolioExperience
                  key="experience"
                  portfolio={portfolio}
                  style={layout.experience_style}
                  sectionNumber={sectionNumber}
                  compact={compact}
                />
              );
            }

            if (ref === "skills") {
              return (
                <PortfolioSkills
                  key="skills"
                  portfolio={portfolio}
                  style={layout.skills_style}
                  sectionNumber={sectionNumber}
                  compact={compact}
                />
              );
            }

            if (ref.startsWith("block:")) {
              const block = blockMap.get(ref.slice("block:".length));
              if (!block) return null;
              return (
                <PortfolioCustomBlockView
                  key={ref}
                  block={block}
                  fontPair={layout.font_pair}
                  sectionNumber={sectionNumber}
                  compact={compact}
                />
              );
            }

            return null;
          })}
        </div>
      ) : null}

      {/* Modular Footer */}
      <PortfolioFooter
        portfolio={portfolio}
        style={layout.footer_style}
        sectionNumber={footerNumber}
        compact={compact}
        showInternsyncBadge={showInternsyncBadge}
      />
    </article>
  );
}

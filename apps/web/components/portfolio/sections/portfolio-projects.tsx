import { ArrowUpRight } from "lucide-react";

import type { PortfolioProjectsStyle, PublicPortfolioView } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

import {
  BrowserMockupStage,
  EditorialProjectArtwork,
  InvertedCutoutFrame,
  MidnightOrbitalArtwork,
} from "../portfolio-primitives";

type PortfolioProjectsProps = {
  portfolio: PublicPortfolioView;
  style: PortfolioProjectsStyle;
  sectionNumber: string;
  compact?: boolean;
};

/**
 * Modular Portfolio Projects Section (4 studio variants):
 * - `gallery-alternating`: Staggered museum mat-board case studies (FIG.01..06)
 * - `browser-grid`: Flagship Browser Window Mockup (#1) + 2-col Swiss grid (#2..#6)
 * - `cutout-cards`: Alternating Inverted-Corner Cutout Stage + specular narrative cards
 * - `compact-list`: Ultra-scannable 1px hairline index for HR / non-IT CV-style review
 */
export function PortfolioProjects({
  portfolio,
  style,
  sectionNumber,
  compact = false,
}: PortfolioProjectsProps) {
  const projects = portfolio.projects;
  const isSerifFont =
    portfolio.layout_config.font_pair === "editorial-serif" ||
    portfolio.layout_config.font_pair === "warm-creative";

  return (
    <section id="pf-projects" data-pf-section="projects" aria-label="Karya dan proyek pilihan">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--pf-border-strong)] pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
            {sectionNumber} / Indeks Karya
          </p>
          <h2
            className={cn(
              "mt-1 leading-tight text-[var(--pf-ink)]",
              compact ? "text-2xl" : "text-3xl sm:text-4xl",
              !isSerifFont && "font-bold tracking-tight",
            )}
            style={{ fontFamily: "var(--pf-font-display)" }}
          >
            {isSerifFont ? (
              <>
                Karya <span className="italic text-[var(--pf-accent)]">Pilihan</span>
              </>
            ) : (
              "Proyek & Bukti Karya"
            )}
          </h2>
        </div>
        <span className="font-mono text-xs text-[var(--pf-ink-soft)]">
          {String(projects.length).padStart(2, "0")} studi kasus
        </span>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-[var(--pf-radius-card)] border border-dashed border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-6 text-sm text-[var(--pf-ink-muted)]">
          Belum ada proyek ditambahkan. Buka tab <strong className="text-[var(--pf-ink)]">Proyek</strong> di panel editor untuk menampilkan studi kasus dan tangkapan layar karyamu.
        </div>
      ) : style === "compact-list" ? (
        <ol className="divide-y divide-[var(--pf-border)] overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]">
          {projects.map((project, idx) => (
            <li key={project.id} className="pf-avoid-break p-4 sm:p-5">
              <div
                className={cn(
                  "grid items-start gap-4",
                  compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-12",
                )}
              >
                <div className={cn("flex items-center gap-3", compact ? "" : "sm:col-span-3")}>
                  <span className="font-mono text-xs font-semibold text-[var(--pf-accent)]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    {project.period ? (
                      <p className="font-mono text-[11px] text-[var(--pf-ink-soft)]">
                        {project.period}
                      </p>
                    ) : null}
                    {project.role ? (
                      <p className="truncate text-xs font-medium text-[var(--pf-ink-muted)]">
                        {project.role}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className={cn("min-w-0", compact ? "" : "sm:col-span-9")}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <h3
                        className="text-base font-bold text-[var(--pf-ink)]"
                        style={{ fontFamily: "var(--pf-font-display)" }}
                      >
                        {project.title}
                      </h3>
                      {project.summary ? (
                        <p className="mt-1 text-xs leading-relaxed text-[var(--pf-ink-muted)]">
                          {project.summary}
                        </p>
                      ) : null}
                      {project.impact ? (
                        <p className="mt-2 inline-block rounded-[var(--pf-radius-media)] bg-[var(--pf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--pf-accent)]">
                          Dampak: {project.impact}
                        </p>
                      ) : null}
                    </div>

                    {project.cover_data_url ? (
                      <div className="w-full shrink-0 overflow-hidden rounded-[var(--pf-radius-media)] border border-[var(--pf-border)] sm:w-28">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={project.cover_data_url}
                          alt={`Tampilan ${project.title}`}
                          loading="lazy"
                          decoding="async"
                          className="aspect-[16/10] w-full object-cover"
                        />
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {project.tags.slice(0, 5).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-[var(--pf-radius-pill)] bg-[var(--pf-tag-bg)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--pf-tag-ink)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    {project.links.length > 0 ? (
                      <div className="flex flex-wrap gap-3">
                        {project.links.map((link) => (
                          <a
                            key={`${link.label}-${link.url}`}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--pf-accent)] hover:underline"
                          >
                            {link.label}
                            <ArrowUpRight className="size-3" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : style === "browser-grid" ? (
        <div className="flex flex-col gap-5">
          {projects[0] ? (
            <article
              className={cn(
                "pf-avoid-break grid items-stretch gap-5 rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-5 shadow-[var(--pf-shadow)]",
                compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12 md:p-6",
              )}
            >
              <div
                className={cn("flex flex-col justify-between gap-4", compact ? "" : "md:col-span-6")}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                    <span className="rounded-[var(--pf-radius-media)] bg-[var(--pf-accent-soft)] px-2 py-0.5 font-semibold text-[var(--pf-accent)]">
                      SOROTAN 01
                    </span>
                    {projects[0].period ? <span>{projects[0].period}</span> : null}
                    {projects[0].role ? <span>· {projects[0].role}</span> : null}
                  </div>
                  <h3
                    className="mt-3 text-xl font-bold tracking-tight text-[var(--pf-ink)] sm:text-2xl"
                    style={{ fontFamily: "var(--pf-font-display)" }}
                  >
                    {projects[0].title}
                  </h3>
                  {projects[0].summary ? (
                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                      {projects[0].summary}
                    </p>
                  ) : null}
                  {projects[0].impact ? (
                    <div className="mt-4 rounded-[var(--pf-radius-media)] border border-[var(--pf-border)] bg-[var(--pf-accent-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--pf-ink)]">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--pf-accent)]">
                        Dampak ·{" "}
                      </span>
                      {projects[0].impact}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--pf-border)] pt-4">
                  <div className="flex flex-wrap gap-1.5">
                    {projects[0].tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-[var(--pf-radius-pill)] bg-[var(--pf-tag-bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--pf-tag-ink)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  {projects[0].links.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {projects[0].links.map((link) => (
                        <a
                          key={`${link.label}-${link.url}`}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--pf-accent-ink)] transition-opacity hover:opacity-85"
                        >
                          {link.label}
                          <ArrowUpRight className="size-3.5" aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className={cn(compact ? "" : "md:col-span-6")}>
                <BrowserMockupStage
                  index={0}
                  slug={portfolio.slug}
                  title={projects[0].title}
                  role={projects[0].role}
                  impact={projects[0].impact}
                  coverDataUrl={projects[0].cover_data_url}
                  tags={projects[0].tags}
                  tall
                />
              </div>
            </article>
          ) : null}

          {projects.length > 1 ? (
            <div
              className={cn(
                "pf-swiss-grid grid overflow-hidden rounded-[var(--pf-radius-card)]",
                compact || projects.length === 2
                  ? "grid-cols-1"
                  : "grid-cols-1 md:grid-cols-2",
              )}
            >
              {projects.slice(1).map((project, idx) => (
                <article
                  key={project.id}
                  className="pf-swiss-cell pf-avoid-break flex flex-col justify-between gap-4 p-5"
                >
                  <div className="flex flex-col gap-3">
                    <BrowserMockupStage
                      index={idx + 1}
                      slug={portfolio.slug}
                      title={project.title}
                      role={project.role}
                      impact={project.impact}
                      coverDataUrl={project.cover_data_url}
                      tags={project.tags}
                    />
                    <div>
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                        <span className="font-semibold text-[var(--pf-accent)]">
                          {String(idx + 2).padStart(2, "0")} · {project.role || "Karya"}
                        </span>
                        {project.period ? <span>{project.period}</span> : null}
                      </div>
                      <h3
                        className="mt-1.5 text-base font-bold text-[var(--pf-ink)]"
                        style={{ fontFamily: "var(--pf-font-display)" }}
                      >
                        {project.title}
                      </h3>
                      {project.summary ? (
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--pf-ink-muted)]">
                          {project.summary}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pf-border)] pt-3">
                    <div className="flex flex-wrap gap-1">
                      {project.tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-[var(--pf-radius-pill)] bg-[var(--pf-tag-bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--pf-tag-ink)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    {project.links.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {project.links.map((link) => (
                          <a
                            key={`${link.label}-${link.url}`}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--pf-accent)] hover:underline"
                          >
                            {link.label}
                            <ArrowUpRight className="size-3" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          ) : null}
        </div>
      ) : style === "cutout-cards" ? (
        <div className="flex flex-col gap-8">
          {projects.map((project, idx) => {
            const flipped = !compact && idx % 2 === 1;
            const firstLink = project.links[0] ?? null;

            return (
              <article
                key={project.id}
                className={cn(
                  "pf-avoid-break grid items-center gap-6",
                  compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12 md:gap-8",
                )}
              >
                <div className={cn(compact ? "" : "md:col-span-7", flipped ? "md:order-2" : "")}>
                  <InvertedCutoutFrame
                    cornerBg="var(--pf-bg)"
                    className="group shadow-[var(--pf-shadow)]"
                    cornerSlot={
                      firstLink ? (
                        <a
                          href={firstLink.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center gap-1 rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent)] px-3.5 text-xs font-bold text-[var(--pf-accent-ink)] transition-opacity hover:opacity-90"
                        >
                          <span>{firstLink.label}</span>
                          <ArrowUpRight className="size-3.5" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="inline-flex min-h-9 items-center rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-3.5 font-mono text-[11px] font-semibold text-[var(--pf-accent)]">
                          #{String(idx + 1).padStart(2, "0")}
                        </span>
                      )
                    }
                  >
                    {project.cover_data_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={project.cover_data_url}
                        alt={`Tangkapan layar ${project.title}`}
                        loading="lazy"
                        decoding="async"
                        className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
                      />
                    ) : (
                      <MidnightOrbitalArtwork
                        index={idx}
                        title={project.title}
                        role={project.role}
                        period={project.period}
                      />
                    )}
                  </InvertedCutoutFrame>
                </div>

                <div
                  className={cn(
                    "pf-surface-card flex flex-col justify-between gap-4 p-5 sm:p-6",
                    compact ? "" : "md:col-span-5",
                    flipped ? "md:order-1" : "",
                  )}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                      <span className="text-[var(--pf-accent)]">
                        {project.role || "Kontributor"}
                      </span>
                      {project.period ? <span>{project.period}</span> : null}
                    </div>
                    <h3
                      className="mt-2 text-xl font-bold tracking-tight text-[var(--pf-ink)]"
                      style={{ fontFamily: "var(--pf-font-display)" }}
                    >
                      {project.title}
                    </h3>
                    {project.summary ? (
                      <p className="mt-2.5 text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                        {project.summary}
                      </p>
                    ) : null}
                    {project.impact ? (
                      <div className="mt-4 rounded-[var(--pf-radius-media)] border border-[var(--pf-border-strong)] bg-[var(--pf-accent-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--pf-ink)]">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--pf-accent)]">
                          Hasil terukur ·{" "}
                        </span>
                        {project.impact}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--pf-border)] pt-4">
                    <div className="flex flex-wrap gap-1.5">
                      {project.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-[var(--pf-radius-pill)] bg-[var(--pf-tag-bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--pf-tag-ink)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    {project.links.length > 1 ? (
                      <div className="flex flex-wrap gap-2">
                        {project.links.slice(1).map((link) => (
                          <a
                            key={`${link.label}-${link.url}`}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--pf-accent)] hover:underline"
                          >
                            {link.label}
                            <ArrowUpRight className="size-3.5" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        // Default: "gallery-alternating" (Staggered Museum Mat-Board Case Studies)
        <div className="flex flex-col gap-10">
          {projects.map((project, index) => {
            const flipped = !compact && index % 2 === 1;
            return (
              <article
                key={project.id}
                className={cn(
                  "pf-avoid-break grid items-center gap-6 border-b border-[var(--pf-border)] pb-10 last:border-b-0 last:pb-0",
                  compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12 md:gap-8",
                )}
              >
                <div className={cn(compact ? "" : "md:col-span-6", flipped ? "md:order-2" : "")}>
                  <EditorialProjectArtwork
                    index={index}
                    title={project.title}
                    role={project.role}
                    period={project.period}
                    coverDataUrl={project.cover_data_url}
                    tags={project.tags}
                  />
                </div>

                <div
                  className={cn(
                    "flex flex-col justify-between gap-4",
                    compact ? "" : "md:col-span-6",
                    flipped ? "md:order-1" : "",
                  )}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <span
                        className="text-4xl italic leading-none text-[var(--pf-accent)]"
                        style={{ fontFamily: "var(--pf-font-display)" }}
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      {project.period ? (
                        <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--pf-ink-soft)]">
                          {project.period}
                        </span>
                      ) : null}
                    </div>

                    <h3
                      className={cn(
                        "mt-2 leading-[1.08] text-[var(--pf-ink)]",
                        compact ? "text-2xl" : "text-3xl",
                        !isSerifFont && "font-bold tracking-tight",
                      )}
                      style={{ fontFamily: "var(--pf-font-display)" }}
                    >
                      {project.title}
                    </h3>

                    {project.role ? (
                      <p className="mt-1 font-mono text-xs text-[var(--pf-ink-soft)]">
                        {project.role}
                      </p>
                    ) : null}

                    {project.summary ? (
                      <p className="mt-3 max-w-[54ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                        {project.summary}
                      </p>
                    ) : null}

                    {project.impact ? (
                      <div className="mt-4 rounded-[var(--pf-radius-media)] border border-[var(--pf-border-strong)] bg-[var(--pf-accent-soft)] px-4 py-3 text-xs font-medium text-[var(--pf-ink)]">
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--pf-accent)]">
                          Dampak terukur ·{" "}
                        </span>
                        {project.impact}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex flex-wrap gap-1.5">
                      {project.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-[var(--pf-radius-pill)] bg-[var(--pf-tag-bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--pf-tag-ink)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    {project.links.length > 0 ? (
                      <div className="flex flex-wrap gap-3">
                        {project.links.map((link) => (
                          <a
                            key={`${link.label}-${link.url}`}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 border-b border-[var(--pf-accent)] pb-0.5 text-xs font-semibold text-[var(--pf-accent)] transition-opacity hover:opacity-80"
                          >
                            {link.label}
                            <ArrowUpRight className="size-3.5" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

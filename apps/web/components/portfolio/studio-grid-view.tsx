import { ArrowDownRight, ArrowUpRight, Briefcase, Mail, MapPin } from "lucide-react";

import type { PublicPortfolioView } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

import {
  activePortfolioContacts,
  BrowserMockupStage,
  formatGpaId,
  initialsFromName,
  SkillMarqueeRibbon,
} from "./portfolio-primitives";

type ViewProps = {
  portfolio: PublicPortfolioView;
  compact?: boolean;
  showInternsyncBadge?: boolean;
};

/**
 * Template 2: STUDIO GRID (Swiss Architectural Grid & Product-Studio Showcase)
 * - Architectural top nav bar with live slug coordinate
 * - Asymmetric 12-Col Swiss Hero + Studio Portrait / Blueprint Identity Card + 4-Cell 1px Spec Strip
 * - Inverted high-contrast mono marquee ticker
 * - Flagship Browser Window Mockup (#1) + 2-Col Browser Showcase Grid (#2..#6)
 * - Specification Experience Ledger + Matrix Skills + Inverted Architectural Finale
 */
export function StudioGridView({
  portfolio,
  compact = false,
  showInternsyncBadge = true,
}: ViewProps) {
  const contacts = activePortfolioContacts(portfolio.contacts);
  const primaryContact = contacts[0] ?? null;
  const edu = portfolio.education;
  const flagship = portfolio.projects[0] ?? null;
  const otherProjects = portfolio.projects.slice(1);
  const initials = initialsFromName(portfolio.display_name);

  const specCells: { label: string; value: string }[] = [];
  if (edu.program_name) specCells.push({ label: "Program Studi", value: edu.program_name });
  if (edu.university_name) specCells.push({ label: "Institusi", value: edu.university_name });
  if (edu.final_year) {
    specCells.push({ label: "Tahap Studi", value: "Tingkat akhir" });
  } else if (edu.semester) {
    specCells.push({ label: "Tahap Studi", value: `Semester ${edu.semester}` });
  }
  if (edu.gpa !== null) {
    specCells.push({ label: "IPK", value: `${formatGpaId(edu.gpa)} / 4,00` });
  }
  if (specCells.length < 4 && portfolio.location) {
    specCells.push({ label: "Domisili", value: portfolio.location });
  }
  if (specCells.length < 4) {
    specCells.push({ label: "Studi Kasus", value: `${portfolio.projects.length} proyek` });
  }

  return (
    <article
      className="pf-canvas min-h-full w-full overflow-x-clip"
      data-pf-template="studio-grid"
      data-pf-accent={portfolio.accent_theme}
    >
      {/* Architectural Top Navigation Bar */}
      <div className="pf-hero-spotlight border-b border-[var(--pf-border)]">
        <div
          className={cn(
            "mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 border-b border-[var(--pf-border)]",
            compact ? "px-4 py-3" : "px-6 py-4 sm:px-8",
          )}
        >
          <div className="flex items-center gap-2.5">
            <span className="pf-chamfer-badge flex size-8 items-center justify-center bg-[var(--pf-ink)] font-mono text-xs font-bold text-[var(--pf-bg)]">
              {initials}
            </span>
            <span className="font-mono text-xs font-semibold text-[var(--pf-ink)]">
              /p/{portfolio.slug}
            </span>
          </div>

          {!compact ? (
            <div className="hidden items-center gap-5 font-mono text-[11px] uppercase tracking-wider text-[var(--pf-ink-muted)] sm:flex">
              <a href="#sg-karya" className="hover:text-[var(--pf-accent)]">
                01 Karya
              </a>
              <a href="#sg-pengalaman" className="hover:text-[var(--pf-accent)]">
                02 Pengalaman
              </a>
              <a href="#sg-kontak" className="hover:text-[var(--pf-accent)]">
                03 Kontak
              </a>
            </div>
          ) : null}

          {primaryContact ? (
            <a
              href={primaryContact.href}
              target={primaryContact.key === "email" ? undefined : "_blank"}
              rel={primaryContact.key === "email" ? undefined : "noopener noreferrer"}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent)] px-3.5 text-xs font-semibold text-[var(--pf-accent-ink)] transition-opacity hover:opacity-90"
            >
              <span>Kontak</span>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
          ) : (
            <a
              href="#sg-kontak"
              className="inline-flex min-h-9 items-center rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] px-3 text-xs font-semibold text-[var(--pf-ink)]"
            >
              Kontak
            </a>
          )}
        </div>

        {/* Asymmetric 12-Col Swiss Hero */}
        <header
          className={cn(
            "mx-auto max-w-5xl",
            compact ? "px-4 py-6" : "px-6 py-9 sm:px-8 sm:py-12",
          )}
        >
          <div className="overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] shadow-[var(--pf-shadow)]">
            <div
              className={cn(
                "grid",
                compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
              )}
            >
              {/* Hero Left Copy */}
              <div
                className={cn(
                  "flex flex-col justify-between gap-5 p-6",
                  compact ? "" : "md:col-span-7 sm:p-8",
                )}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {portfolio.availability_label ? (
                      <span className="pf-chamfer-badge inline-flex items-center gap-1.5 bg-[var(--pf-accent)] px-3 py-1 text-[11px] font-semibold text-[var(--pf-accent-ink)]">
                        {portfolio.availability_label}
                      </span>
                    ) : null}
                    {portfolio.location ? (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                        <MapPin className="size-3 text-[var(--pf-accent)]" aria-hidden="true" />
                        {portfolio.location}
                      </span>
                    ) : null}
                  </div>

                  <h1
                    className={cn(
                      "mt-5 font-bold leading-[1.02] tracking-[-0.035em] text-[var(--pf-ink)]",
                      compact ? "text-3xl" : "text-4xl sm:text-5xl",
                    )}
                    style={{ fontFamily: "var(--pf-font-display)" }}
                  >
                    {portfolio.display_name}
                  </h1>

                  {portfolio.headline ? (
                    <p className="mt-3 max-w-xl text-sm font-semibold text-[var(--pf-accent)] sm:text-base">
                      {portfolio.headline}
                    </p>
                  ) : null}

                  {portfolio.bio ? (
                    <p className="mt-3.5 max-w-[58ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                      {portfolio.bio}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <a
                    href="#sg-karya"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--pf-radius-pill)] bg-[var(--pf-ink)] px-4 text-xs font-semibold text-[var(--pf-bg)] transition-opacity hover:opacity-90"
                  >
                    <span>Lihat Studi Kasus</span>
                    <ArrowDownRight className="size-4" aria-hidden="true" />
                  </a>
                  {primaryContact ? (
                    <a
                      href={primaryContact.href}
                      target={primaryContact.key === "email" ? undefined : "_blank"}
                      rel={primaryContact.key === "email" ? undefined : "noopener noreferrer"}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-alt)] px-4 text-xs font-semibold text-[var(--pf-ink)]"
                    >
                      <span>{primaryContact.label}</span>
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </div>

              {/* Hero Right: Portrait or Swiss Blueprint Identity Stage */}
              <div
                className={cn(
                  "border-t border-[var(--pf-border)] bg-[var(--pf-surface-alt)]",
                  compact ? "" : "md:col-span-5 md:border-t-0 md:border-l",
                )}
              >
                {portfolio.avatar_data_url ? (
                  <div className="relative h-full min-h-60 w-full overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={portfolio.avatar_data_url}
                      alt={`Foto ${portfolio.display_name}`}
                      className="h-full w-full object-cover object-top"
                    />
                    <div className="absolute right-3 bottom-3 rounded-[8px] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]/95 px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--pf-ink)]">
                      {edu.program_name || "INTERNSYNC"}
                    </div>
                  </div>
                ) : (
                  <div className="pf-architect-grid relative flex h-full min-h-60 flex-col justify-between p-6">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--pf-ink-soft)]">
                      <span>IDENTITY // 01</span>
                      <span>SPEC SHEET</span>
                    </div>

                    <div className="my-4 rounded-[12px] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-4 shadow-sm">
                      <div className="flex items-center gap-3">
                        <span
                          className="flex size-12 shrink-0 items-center justify-center rounded-[10px] bg-[var(--pf-accent)] font-bold text-lg text-[var(--pf-accent-ink)]"
                          style={{ fontFamily: "var(--pf-font-display)" }}
                        >
                          {initials}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[var(--pf-ink)]">
                            {portfolio.display_name}
                          </p>
                          <p className="truncate font-mono text-[10px] text-[var(--pf-accent)]">
                            {edu.program_name || "Kandidat Magang"}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1">
                        {(portfolio.skills.length > 0
                          ? portfolio.skills
                          : ["Analisis", "Kolaborasi", "Eksekusi"]
                        )
                          .slice(0, 4)
                          .map((s) => (
                            <span
                              key={s}
                              className="rounded-[4px] bg-[var(--pf-tag-bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--pf-tag-ink)]"
                            >
                              {s}
                            </span>
                          ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between font-mono text-[10px] text-[var(--pf-ink-soft)]">
                      <span>{portfolio.projects.length} KARYA</span>
                      <span>{portfolio.experiences.length} PENGALAMAN</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 4-Cell 1px Swiss Specification Bar */}
            {specCells.length > 0 ? (
              <dl
                className={cn(
                  "pf-swiss-grid grid border-x-0 border-b-0",
                  compact
                    ? "grid-cols-2"
                    : specCells.length >= 4
                      ? "grid-cols-2 sm:grid-cols-4"
                      : "grid-cols-2 sm:grid-cols-3",
                )}
              >
                {specCells.slice(0, 4).map((cell) => (
                  <div key={cell.label} className="pf-swiss-cell px-5 py-3.5">
                    <dt className="font-mono text-[10px] uppercase tracking-wider text-[var(--pf-ink-soft)]">
                      {cell.label}
                    </dt>
                    <dd className="mt-1 text-xs font-semibold text-[var(--pf-ink)]">
                      {cell.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        </header>
      </div>

      {/* High-Contrast Inverted Mono Ticker */}
      <SkillMarqueeRibbon
        items={portfolio.skills.length > 0 ? portfolio.skills : ["STUDI KASUS", "SIAP MAGANG", "PORTOFOLIO TERVERIFIKASI"]}
        variant="swiss"
      />

      <div
        className={cn(
          "mx-auto flex max-w-5xl flex-col gap-10",
          compact ? "px-4 py-7" : "px-6 py-10 sm:px-8 sm:py-12",
        )}
      >
        {/* Flagship Browser Mockup Showcase + 2-Col Grid */}
        <section id="sg-karya" aria-label="Proyek unggulan">
          <div className="mb-4 flex items-end justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--pf-accent)]">
                01 / Selected Case Studies
              </p>
              <h2
                className="mt-1 text-2xl font-bold tracking-tight text-[var(--pf-ink)] sm:text-3xl"
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                Proyek & Bukti Karya
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[var(--pf-ink-soft)]">
              {portfolio.projects.length} item
            </span>
          </div>

          {!flagship ? (
            <div className="rounded-[var(--pf-radius-card)] border border-dashed border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-6 text-sm text-[var(--pf-ink-muted)]">
              Belum ada proyek ditambahkan. Klik <strong className="text-[var(--pf-ink)]">Tambah proyek</strong> di tab Proyek untuk memunculkan mockup browser karya di sini.
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {/* Flagship Project #1 inside Browser Showcase */}
              <article
                className={cn(
                  "pf-avoid-break grid items-stretch gap-5 rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-5 shadow-[var(--pf-shadow)]",
                  compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12 md:p-6",
                )}
              >
                <div className={cn("flex flex-col justify-between gap-4", compact ? "" : "md:col-span-6")}>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                      <span className="rounded-[5px] bg-[var(--pf-accent-soft)] px-2 py-0.5 font-semibold text-[var(--pf-accent)]">
                        SOROTAN 01
                      </span>
                      {flagship.period ? <span>{flagship.period}</span> : null}
                      {flagship.role ? <span>· {flagship.role}</span> : null}
                    </div>
                    <h3
                      className="mt-3 text-xl font-bold tracking-tight text-[var(--pf-ink)] sm:text-2xl"
                      style={{ fontFamily: "var(--pf-font-display)" }}
                    >
                      {flagship.title}
                    </h3>
                    {flagship.summary ? (
                      <p className="mt-2.5 text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                        {flagship.summary}
                      </p>
                    ) : null}
                    {flagship.impact ? (
                      <div className="mt-4 rounded-[10px] border border-[var(--pf-border)] bg-[var(--pf-accent-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--pf-ink)]">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--pf-accent)]">
                          Dampak ·{" "}
                        </span>
                        {flagship.impact}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--pf-border)] pt-4">
                    <div className="flex flex-wrap gap-1.5">
                      {flagship.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-[6px] bg-[var(--pf-tag-bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--pf-tag-ink)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    {flagship.links.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {flagship.links.map((link) => (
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
                    title={flagship.title}
                    role={flagship.role}
                    impact={flagship.impact}
                    coverDataUrl={flagship.cover_data_url}
                    tags={flagship.tags}
                    tall
                  />
                </div>
              </article>

              {/* Remaining projects in crisp 1px gap-grid with Browser Mini-Mockups */}
              {otherProjects.length > 0 ? (
                <div
                  className={cn(
                    "pf-swiss-grid grid overflow-hidden rounded-[var(--pf-radius-card)]",
                    compact || otherProjects.length === 1
                      ? "grid-cols-1"
                      : "grid-cols-1 md:grid-cols-2",
                  )}
                >
                  {otherProjects.map((project, idx) => (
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
                              className="rounded-[4px] bg-[var(--pf-tag-bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--pf-tag-ink)]"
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
          )}
        </section>

        {/* Experience Spec Rows + Skills Matrix */}
        <section
          id="sg-pengalaman"
          aria-label="Pengalaman dan keterampilan teknis"
          className={cn(
            "grid gap-6",
            compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
          )}
        >
          <div className={cn(compact ? "" : "md:col-span-8")}>
            <h2 className="mb-3 flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[var(--pf-ink)]">
              <Briefcase className="size-3.5 text-[var(--pf-accent)]" aria-hidden="true" />
              <span>02 / Riwayat Pengalaman</span>
            </h2>
            {portfolio.experiences.length === 0 ? (
              <div className="rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)] p-5 text-xs text-[var(--pf-ink-muted)]">
                Belum ada catatan pengalaman.
              </div>
            ) : (
              <div className="divide-y divide-[var(--pf-border)] overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)]">
                {portfolio.experiences.map((exp, idx) => (
                  <div
                    key={`${exp.title}-${idx}`}
                    className={cn(
                      "pf-avoid-break grid gap-2 p-4",
                      compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-12",
                    )}
                  >
                    <div
                      className={cn(
                        "font-mono text-[11px] text-[var(--pf-ink-soft)]",
                        compact ? "" : "sm:col-span-3",
                      )}
                    >
                      {exp.period || "Aktif"}
                    </div>
                    <div className={cn(compact ? "" : "sm:col-span-9")}>
                      <p className="text-sm font-semibold text-[var(--pf-ink)]">
                        {exp.title}
                        {exp.organization ? (
                          <span className="font-normal text-[var(--pf-ink-muted)]">
                            {" "}
                            · {exp.organization}
                          </span>
                        ) : null}
                      </p>
                      {exp.highlight ? (
                        <p className="mt-1 text-xs leading-relaxed text-[var(--pf-ink-muted)]">
                          {exp.highlight}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={cn(compact ? "" : "md:col-span-4")}>
            <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[var(--pf-ink)]">
              03 / Matriks Skill
            </h2>
            <div className="rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)] p-4">
              {portfolio.skills.length === 0 ? (
                <p className="text-xs text-[var(--pf-ink-muted)]">Belum ada keterampilan.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {portfolio.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] px-2.5 py-1 font-mono text-[11px] text-[var(--pf-ink)]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Surface-Inverted Architectural CTA Finale */}
        <footer
          id="sg-kontak"
          className="pf-avoid-break overflow-hidden rounded-[var(--pf-radius-card)] bg-[var(--pf-inverted-bg)] p-6 text-[var(--pf-inverted-ink)] sm:p-8"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-inverted-muted)]">
                04 / Kontak & Wawancara
              </p>
              <p
                className="mt-2 max-w-md text-2xl font-bold tracking-tight text-[var(--pf-inverted-ink)] sm:text-3xl"
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                Tertarik mendiskusikan posisi magang bersama?
              </p>
            </div>
            {contacts.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {contacts.map((item, idx) => (
                  <a
                    key={item.key}
                    href={item.href}
                    target={item.key === "email" ? undefined : "_blank"}
                    rel={item.key === "email" ? undefined : "noopener noreferrer"}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-1.5 rounded-[var(--pf-radius-pill)] px-4 text-xs font-semibold transition-opacity hover:opacity-85",
                      idx === 0
                        ? "bg-[var(--pf-accent)] text-[var(--pf-accent-ink)]"
                        : "border border-[var(--pf-inverted-border)] bg-white/5 text-[var(--pf-inverted-ink)]",
                    )}
                  >
                    {item.key === "email" ? <Mail className="size-3.5" aria-hidden="true" /> : null}
                    <span>{item.label}</span>
                    {item.key !== "email" ? (
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    ) : null}
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--pf-inverted-muted)]">
                Tambahkan tautan kontak publik di tab Kontak & Privasi.
              </p>
            )}
          </div>

          {showInternsyncBadge ? (
            <div className="mt-7 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pf-inverted-border)] pt-4 font-mono text-[11px] text-[var(--pf-inverted-muted)]">
              <span>INTERNSYNC Auto-Portfolio · Studio Grid</span>
              <span>/p/{portfolio.slug}</span>
            </div>
          ) : null}
        </footer>
      </div>
    </article>
  );
}

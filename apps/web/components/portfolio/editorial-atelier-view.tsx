import { ArrowDownRight, ArrowUpRight, GraduationCap, Mail, MapPin } from "lucide-react";

import type { PublicPortfolioView } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

import {
  activePortfolioContacts,
  CurvedBandDivider,
  EditorialProjectArtwork,
  formatGpaId,
  initialsFromName,
  SkillMarqueeRibbon,
} from "./portfolio-primitives";

type ViewProps = {
  portfolio: PublicPortfolioView;
  compact?: boolean;
  showInternsyncBadge?: boolean;
};

function splitEditorialName(name: string): { lead: string; accent: string | null } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { lead: name.trim() || "Portofolio Mahasiswa", accent: null };
  return {
    lead: parts.slice(0, -1).join(" "),
    accent: parts[parts.length - 1],
  };
}

/**
 * Template 1: EDITORIAL ATELIER (Kinfolk / Awwwards High-Taste Magazine)
 * - Clean editorial website navbar
 * - Asymmetric 7/5 Gallery Hero with Organic Arch Portrait or Bespoke Arch Stamp Crest
 * - Kinetic Skill Marquee Ribbon
 * - Staggered alternating gallery case studies in museum mat-board frames (FIG.01..06)
 * - Hairline Experience Ledger + Curated Skill Chapters
 * - Curved SVG transition into Surface-Inverted Deep Espresso/Forest/Crimson Finale + Oversized Wordmark
 */
export function EditorialAtelierView({
  portfolio,
  compact = false,
  showInternsyncBadge = true,
}: ViewProps) {
  const { lead, accent } = splitEditorialName(portfolio.display_name);
  const contacts = activePortfolioContacts(portfolio.contacts);
  const primaryContact = contacts[0] ?? null;
  const edu = portfolio.education;
  const hasEducation = Boolean(
    edu.program_name || edu.university_name || edu.semester || edu.gpa !== null,
  );
  const initials = initialsFromName(portfolio.display_name);

  return (
    <article
      className="pf-canvas min-h-full w-full overflow-x-clip"
      data-pf-template="editorial-atelier"
      data-pf-accent={portfolio.accent_theme}
    >
      {/* Personal Website Top Masthead Navbar */}
      <div className="pf-hero-spotlight">
        <div
          className={cn(
            "mx-auto max-w-5xl border-b border-[var(--pf-border)]",
            compact ? "px-5 py-4" : "px-6 py-5 sm:px-10",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="flex size-9 items-center justify-center rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] text-lg italic text-[var(--pf-accent)]"
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                {initials}
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--pf-ink)]">
                {portfolio.display_name}
              </span>
            </div>

            {!compact ? (
              <div className="hidden items-center gap-6 font-body text-xs font-medium text-[var(--pf-ink-muted)] sm:flex">
                <a href="#pf-karya" className="transition-colors hover:text-[var(--pf-ink)]">
                  Karya
                </a>
                <a href="#pf-pengalaman" className="transition-colors hover:text-[var(--pf-ink)]">
                  Pengalaman
                </a>
                <a href="#pf-kontak" className="transition-colors hover:text-[var(--pf-ink)]">
                  Kontak
                </a>
              </div>
            ) : null}

            {primaryContact ? (
              <a
                href={primaryContact.href}
                target={primaryContact.key === "email" ? undefined : "_blank"}
                rel={primaryContact.key === "email" ? undefined : "noopener noreferrer"}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--pf-ink)] px-4 text-xs font-semibold text-[var(--pf-bg)] transition-opacity hover:opacity-85"
              >
                <span>Hubungi</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            ) : (
              <a
                href="#pf-kontak"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-3.5 text-xs font-semibold text-[var(--pf-ink)]"
              >
                Kontak
              </a>
            )}
          </div>
        </div>

        {/* Asymmetric 7/5 Gallery Hero */}
        <header
          className={cn(
            "mx-auto max-w-5xl",
            compact ? "px-5 py-7" : "px-6 py-10 sm:px-10 sm:py-14",
          )}
        >
          <div
            className={cn(
              "grid items-center gap-8",
              compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12 md:gap-10",
            )}
          >
            {/* Left Copy & Editorial Statement */}
            <div className={cn("flex flex-col gap-5", compact ? "" : "md:col-span-7")}>
              <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--pf-ink-soft)]">
                {portfolio.availability_label ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--pf-accent-soft)] px-3 py-1 font-sans text-[11px] font-semibold normal-case tracking-normal text-[var(--pf-accent)]">
                    <span className="size-1.5 rounded-full bg-[var(--pf-accent)]" aria-hidden="true" />
                    {portfolio.availability_label}
                  </span>
                ) : null}
                {portfolio.location ? (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3 text-[var(--pf-accent)]" aria-hidden="true" />
                    {portfolio.location}
                  </span>
                ) : null}
              </div>

              <h1
                className={cn(
                  "leading-[0.95] tracking-[-0.025em] text-[var(--pf-ink)]",
                  compact ? "text-5xl" : "text-5xl sm:text-6xl lg:text-[72px]",
                )}
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                {lead}
                {accent ? (
                  <>
                    {" "}
                    <span className="italic text-[var(--pf-accent)]">{accent}</span>
                  </>
                ) : null}
              </h1>

              {portfolio.headline ? (
                <p
                  className={cn(
                    "max-w-xl font-medium leading-snug text-[var(--pf-ink)]",
                    compact ? "text-sm" : "text-base sm:text-lg",
                  )}
                >
                  {portfolio.headline}
                </p>
              ) : null}

              {portfolio.bio ? (
                <p className="max-w-[56ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                  {portfolio.bio}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#pf-karya"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--pf-accent)] px-5 text-xs font-semibold text-[var(--pf-accent-ink)] transition-opacity hover:opacity-90"
                >
                  <span>Jelajahi Karya ({portfolio.projects.length})</span>
                  <ArrowDownRight className="size-4" aria-hidden="true" />
                </a>
                {primaryContact ? (
                  <a
                    href={primaryContact.href}
                    target={primaryContact.key === "email" ? undefined : "_blank"}
                    rel={primaryContact.key === "email" ? undefined : "noopener noreferrer"}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-5 text-xs font-semibold text-[var(--pf-ink)] transition-colors hover:bg-[var(--pf-surface)]"
                  >
                    <span>{primaryContact.label}</span>
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            </div>

            {/* Right Organic Arch Portrait / Bespoke Editorial Stamp Showcase */}
            <div className={cn("relative", compact ? "" : "md:col-span-5")}>
              <div className="relative mx-auto max-w-[290px]">
                <div className="pf-arch-frame relative aspect-[4/5] w-full overflow-hidden border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] shadow-[var(--pf-shadow)]">
                  {portfolio.avatar_data_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={portfolio.avatar_data_url}
                      alt={`Potret ${portfolio.display_name}`}
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="pf-editorial-dots relative flex h-full w-full flex-col items-center justify-between p-6 text-center">
                      {/* Concentric Editorial Architectural Rings */}
                      <svg
                        viewBox="0 0 260 320"
                        fill="none"
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full"
                      >
                        <circle
                          cx="130"
                          cy="148"
                          r="92"
                          stroke="var(--pf-border-strong)"
                          strokeWidth="1"
                        />
                        <circle
                          cx="130"
                          cy="148"
                          r="74"
                          stroke="var(--pf-accent)"
                          strokeOpacity="0.4"
                          strokeDasharray="3 5"
                          strokeWidth="1"
                        />
                        <line
                          x1="28"
                          y1="262"
                          x2="232"
                          y2="262"
                          stroke="var(--pf-border-strong)"
                        />
                      </svg>

                      <span className="relative mt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--pf-ink-soft)]">
                        Edisi Kurasi
                      </span>

                      <div className="relative flex flex-col items-center">
                        <span
                          className="text-7xl italic leading-none text-[var(--pf-ink)]"
                          style={{ fontFamily: "var(--pf-font-display)" }}
                        >
                          {initials}
                        </span>
                        <span className="mt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--pf-accent)]">
                          /p/{portfolio.slug}
                        </span>
                      </div>

                      <span className="relative pb-7 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--pf-ink-soft)]">
                        {edu.program_name || "Portofolio Mahasiswa"}
                      </span>
                    </div>
                  )}
                </div>

                {/* Overlapping Editorial Dossier Plinth */}
                {hasEducation ? (
                  <div className="relative -mt-7 ml-3 mr-3 rounded-[14px] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-4 py-3 shadow-[var(--pf-shadow)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--pf-accent)]">
                        Akademik
                      </span>
                      <span className="font-mono text-[10px] text-[var(--pf-ink-soft)]">
                        {edu.final_year
                          ? "Tingkat akhir"
                          : edu.semester
                            ? `Smt ${edu.semester}`
                            : "Aktif"}
                        {edu.gpa !== null ? ` · IPK ${formatGpaId(edu.gpa)}` : ""}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-semibold text-[var(--pf-ink)]">
                      {edu.program_name || edu.university_name}
                    </p>
                    {edu.program_name && edu.university_name ? (
                      <p className="truncate text-[11px] text-[var(--pf-ink-muted)]">
                        {edu.university_name}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* Kinetic Editorial Skill Ribbon */}
      <SkillMarqueeRibbon
        items={portfolio.skills.length > 0 ? portfolio.skills : [edu.program_name || "Portofolio", "Studi Kasus", "Siap Magang"]}
        variant="editorial"
      />

      {/* Main Content Sections */}
      <div
        className={cn(
          "mx-auto flex max-w-5xl flex-col gap-12",
          compact ? "px-5 py-8" : "px-6 py-12 sm:px-10 sm:py-16",
        )}
      >
        {/* Staggered Alternating Editorial Case Studies */}
        <section id="pf-karya" aria-label="Karya dan proyek pilihan">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--pf-border-strong)] pb-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
                01 / Indeks Karya
              </p>
              <h2
                className={cn(
                  "mt-1 leading-none text-[var(--pf-ink)]",
                  compact ? "text-3xl" : "text-4xl sm:text-5xl",
                )}
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                Karya <span className="italic text-[var(--pf-accent)]">Pilihan</span>
              </h2>
            </div>
            <span className="font-mono text-xs text-[var(--pf-ink-soft)]">
              {String(portfolio.projects.length).padStart(2, "0")} studi kasus terdokumentasi
            </span>
          </div>

          {portfolio.projects.length === 0 ? (
            <div className="rounded-[var(--pf-radius-card)] border border-dashed border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-7 text-sm text-[var(--pf-ink-muted)]">
              Belum ada proyek ditambahkan. Buka tab <strong className="text-[var(--pf-ink)]">Proyek</strong> di panel editor untuk menampilkan studi kasus dan tangkapan layar karyamu.
            </div>
          ) : (
            <div className="flex flex-col gap-10">
              {portfolio.projects.map((project, index) => {
                const flipped = !compact && index % 2 === 1;
                return (
                  <article
                    key={project.id}
                    className={cn(
                      "pf-avoid-break grid items-center gap-6 border-b border-[var(--pf-border)] pb-10 last:border-b-0 last:pb-0",
                      compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12 md:gap-8",
                    )}
                  >
                    {/* Visual Museum Mat-Board Frame */}
                    <div
                      className={cn(
                        compact ? "" : "md:col-span-6",
                        flipped ? "md:order-2" : "",
                      )}
                    >
                      <EditorialProjectArtwork
                        index={index}
                        title={project.title}
                        role={project.role}
                        period={project.period}
                        coverDataUrl={project.cover_data_url}
                        tags={project.tags}
                      />
                    </div>

                    {/* Narrative Story Column */}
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
                          <div className="mt-4 rounded-[12px] border border-[var(--pf-border-strong)] bg-[var(--pf-accent-soft)] px-4 py-3 text-xs font-medium text-[var(--pf-ink)]">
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
                              className="rounded-full bg-[var(--pf-tag-bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--pf-tag-ink)]"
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

        {/* Two-column Experience Ledger & Skills Chapters */}
        <section
          id="pf-pengalaman"
          aria-label="Pengalaman dan keterampilan"
          className={cn(
            "grid gap-8 border-t border-[var(--pf-border-strong)] pt-10",
            compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
          )}
        >
          <div className={cn(compact ? "" : "md:col-span-7")}>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
              02 / Perjalanan
            </p>
            <h2
              className="mt-1 text-3xl text-[var(--pf-ink)]"
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              Rekam <span className="italic text-[var(--pf-accent)]">Pengalaman</span>
            </h2>
            {portfolio.experiences.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--pf-ink-muted)]">
                Tambahkan pengalaman organisasi, proyek kuliah, atau kepanitiaan di tab Pengalaman.
              </p>
            ) : (
              <ol className="mt-5 divide-y divide-[var(--pf-border)]">
                {portfolio.experiences.map((exp, idx) => (
                  <li key={`${exp.title}-${idx}`} className="pf-avoid-break py-4 first:pt-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--pf-ink)]">{exp.title}</h3>
                      {exp.period ? (
                        <span className="font-mono text-[11px] text-[var(--pf-ink-soft)]">
                          {exp.period}
                        </span>
                      ) : null}
                    </div>
                    {exp.organization ? (
                      <p className="mt-0.5 text-xs font-medium text-[var(--pf-accent)]">
                        {exp.organization}
                      </p>
                    ) : null}
                    {exp.highlight ? (
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--pf-ink-muted)]">
                        {exp.highlight}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div
            className={cn(
              "flex flex-col gap-6",
              compact ? "" : "md:col-span-5 md:border-l md:border-[var(--pf-border)] md:pl-8",
            )}
          >
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
                03 / Kapabilitas
              </p>
              <h2
                className="mt-1 text-3xl text-[var(--pf-ink)]"
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                Keterampilan
              </h2>
              {portfolio.skills.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--pf-ink-muted)]">
                  Belum ada keterampilan ditambahkan.
                </p>
              ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                  {portfolio.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--pf-ink)]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {hasEducation ? (
              <div className="pf-avoid-break rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)] p-5">
                <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--pf-accent)]">
                  <GraduationCap className="size-3.5" aria-hidden="true" />
                  <span>Pendidikan</span>
                </div>
                {edu.program_name ? (
                  <p className="mt-2 text-sm font-semibold text-[var(--pf-ink)]">
                    {edu.program_name}
                  </p>
                ) : null}
                {edu.university_name ? (
                  <p className="mt-0.5 text-xs text-[var(--pf-ink-muted)]">{edu.university_name}</p>
                ) : null}
                <div className="mt-2.5 flex flex-wrap gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                  {edu.final_year ? (
                    <span>Mahasiswa tingkat akhir</span>
                  ) : edu.semester ? (
                    <span>Semester {edu.semester}</span>
                  ) : null}
                  {edu.gpa !== null ? <span>IPK {formatGpaId(edu.gpa)} / 4,00</span> : null}
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {/* Curved Transition into Surface-Inverted Luxury Closing Band */}
      <CurvedBandDivider fill="var(--pf-inverted-bg)" />

      <footer
        id="pf-kontak"
        className={cn(
          "pf-avoid-break bg-[var(--pf-inverted-bg)] text-[var(--pf-inverted-ink)]",
          compact ? "px-5 py-9" : "px-6 py-12 sm:px-10 sm:py-16",
        )}
      >
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-inverted-muted)]">
                04 / Mari Terhubung
              </p>
              <p
                className={cn(
                  "mt-2 max-w-lg leading-[1.04] text-[var(--pf-inverted-ink)]",
                  compact ? "text-3xl" : "text-4xl sm:text-5xl",
                )}
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                Siap berkontribusi untuk tim{" "}
                <span className="italic underline decoration-[var(--pf-accent)] underline-offset-4">
                  magangmu
                </span>
                .
              </p>
            </div>

            {contacts.length > 0 ? (
              <div className="flex flex-wrap gap-2.5">
                {contacts.map((item, idx) => (
                  <a
                    key={item.key}
                    href={item.href}
                    target={item.key === "email" ? undefined : "_blank"}
                    rel={item.key === "email" ? undefined : "noopener noreferrer"}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-opacity hover:opacity-85",
                      idx === 0
                        ? "bg-[var(--pf-accent)] text-[var(--pf-accent-ink)]"
                        : "border border-[var(--pf-inverted-border)] bg-white/5 text-[var(--pf-inverted-ink)]",
                    )}
                  >
                    {item.key === "email" ? (
                      <Mail className="size-3.5" aria-hidden="true" />
                    ) : null}
                    <span>{item.label}</span>
                    {item.key !== "email" ? (
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    ) : null}
                  </a>
                ))}
              </div>
            ) : (
              <p className="max-w-xs text-xs text-[var(--pf-inverted-muted)]">
                Tambahkan LinkedIn, GitHub, Behance, atau email kontak di tab Kontak & Privasi.
              </p>
            )}
          </div>

          {/* Oversized Signature Editorial Wordmark */}
          <div className="mt-10 overflow-hidden border-t border-[var(--pf-inverted-border)] pt-6">
            <p
              aria-hidden="true"
              className="truncate text-center text-4xl italic leading-none tracking-tight text-[var(--pf-inverted-ink)]/18 select-none sm:text-6xl"
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              {portfolio.display_name}
            </p>
            {showInternsyncBadge ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--pf-inverted-muted)]">
                <span>Disusun lewat INTERNSYNC Auto-Portfolio · Editorial Atelier</span>
                <span>/p/{portfolio.slug}</span>
              </div>
            ) : null}
          </div>
        </div>
      </footer>
    </article>
  );
}

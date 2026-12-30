import { ArrowDownRight, ArrowUpRight, GraduationCap, Mail, MapPin } from "lucide-react";

import type { PublicPortfolioView } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

import {
  activePortfolioContacts,
  formatGpaId,
  initialsFromName,
  InvertedCutoutFrame,
  MidnightOrbitalArtwork,
  SkillMarqueeRibbon,
} from "./portfolio-primitives";

type ViewProps = {
  portfolio: PublicPortfolioView;
  compact?: boolean;
  showInternsyncBadge?: boolean;
};

/**
 * Template 3: MIDNIGHT CRAFT (Awwwards Dark Kinetic Creative Showcase)
 * - Floating dark-glass pill navbar (1 of max 2 glass elements)
 * - Obsidian Monolith Hero with subtle luminous radial spotlight + SVG Inverted-Corner Cutout Frame
 * - Kinetic Luminous Marquee Ribbon
 * - Alternating asymmetric Inverted-Corner Cutout Case Study Showcase (ConcaveCorner geometry!)
 * - Specular Capabilities Panel + Luminous Vertical Timeline Rail
 * - Dramatic Closing Card + Sculptural Oversized Watermark Name
 */
export function MidnightCraftView({
  portfolio,
  compact = false,
  showInternsyncBadge = true,
}: ViewProps) {
  const contacts = activePortfolioContacts(portfolio.contacts);
  const primaryContact = contacts[0] ?? null;
  const edu = portfolio.education;
  const initials = initialsFromName(portfolio.display_name);

  return (
    <article
      className="pf-canvas min-h-full w-full overflow-x-clip"
      data-pf-template="midnight-craft"
      data-pf-accent={portfolio.accent_theme}
    >
      {/* Dramatic Obsidian Monolith Header with Subtle Spotlight */}
      <header
        className={cn(
          "pf-architect-grid pf-hero-spotlight border-b border-[var(--pf-border)]",
          compact ? "px-4 pt-5 pb-8" : "px-6 pt-6 pb-12 sm:px-10 sm:pb-16",
        )}
      >
        <div className="mx-auto max-w-5xl">
          {/* Floating Dark Glass Pill Navbar */}
          <nav
            aria-label="Navigasi portofolio"
            className="pf-glass-bar flex flex-wrap items-center justify-between gap-3 rounded-full border border-[var(--pf-border-strong)] px-4 py-2"
          >
            <div className="flex items-center gap-2.5">
              <span
                className="flex size-8 items-center justify-center rounded-full bg-[var(--pf-accent)] text-xs font-bold text-[var(--pf-accent-ink)]"
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                {initials}
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--pf-ink)]">
                /p/{portfolio.slug}
              </span>
            </div>

            {!compact ? (
              <div className="hidden items-center gap-6 text-xs font-medium text-[var(--pf-ink-muted)] sm:flex">
                <a href="#mc-karya" className="transition-colors hover:text-[var(--pf-ink)]">
                  Karya
                </a>
                <a href="#mc-jejak" className="transition-colors hover:text-[var(--pf-ink)]">
                  Jejak
                </a>
                <a href="#mc-kontak" className="transition-colors hover:text-[var(--pf-ink)]">
                  Kontak
                </a>
              </div>
            ) : null}

            {primaryContact ? (
              <a
                href={primaryContact.href}
                target={primaryContact.key === "email" ? undefined : "_blank"}
                rel={primaryContact.key === "email" ? undefined : "noopener noreferrer"}
                className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--pf-accent)] px-3.5 text-xs font-bold text-[var(--pf-accent-ink)] transition-opacity hover:opacity-90"
              >
                <span>Hubungi</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            ) : (
              <a
                href="#mc-kontak"
                className="inline-flex min-h-9 items-center rounded-full border border-[var(--pf-border-strong)] px-3.5 text-xs font-semibold text-[var(--pf-ink)]"
              >
                Kontak
              </a>
            )}
          </nav>

          {/* Asymmetric 7/5 Hero with Real SVG Inverted-Corner Cutout Frame */}
          <div
            className={cn(
              "mt-9 grid items-center gap-8",
              compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12 md:gap-10",
            )}
          >
            <div className={cn("flex flex-col gap-5", compact ? "" : "md:col-span-7")}>
              <div className="flex flex-wrap items-center gap-3">
                {portfolio.availability_label ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-3 py-1 text-xs font-medium text-[var(--pf-accent)]">
                    <span className="size-1.5 rounded-full bg-[var(--pf-accent)]" aria-hidden="true" />
                    {portfolio.availability_label}
                  </span>
                ) : null}
                {portfolio.location ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--pf-ink-muted)]">
                    <MapPin className="size-3 text-[var(--pf-accent)]" aria-hidden="true" />
                    {portfolio.location}
                  </span>
                ) : null}
              </div>

              <div>
                <h1
                  className={cn(
                    "font-bold leading-[0.98] tracking-[-0.04em] text-[var(--pf-ink)]",
                    compact ? "text-4xl" : "text-4xl sm:text-5xl lg:text-6xl",
                  )}
                  style={{ fontFamily: "var(--pf-font-display)" }}
                >
                  {portfolio.display_name}
                </h1>
                {portfolio.headline ? (
                  <p
                    className={cn(
                      "mt-3 max-w-xl italic leading-snug text-[var(--pf-accent)]",
                      compact ? "text-2xl" : "text-2xl sm:text-3xl",
                    )}
                    style={{ fontFamily: "var(--pf-font-serif)" }}
                  >
                    {portfolio.headline}
                  </p>
                ) : null}
              </div>

              {portfolio.bio ? (
                <p className="max-w-[56ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                  {portfolio.bio}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#mc-karya"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--pf-accent)] px-5 text-xs font-bold text-[var(--pf-accent-ink)] transition-opacity hover:opacity-90"
                >
                  <span>Buka Karya Pilihan</span>
                  <ArrowDownRight className="size-4" aria-hidden="true" />
                </a>
                {primaryContact ? (
                  <a
                    href={primaryContact.href}
                    target={primaryContact.key === "email" ? undefined : "_blank"}
                    rel={primaryContact.key === "email" ? undefined : "noopener noreferrer"}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-5 text-xs font-semibold text-[var(--pf-ink)] transition-colors hover:border-[var(--pf-accent)]"
                  >
                    <span>{primaryContact.label}</span>
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            </div>

            {/* Right: Awwwards Inverted-Corner Cutout Portrait / Orbital Stage */}
            <div className={cn(compact ? "" : "md:col-span-5")}>
              <InvertedCutoutFrame
                cornerBg="var(--pf-bg)"
                className="aspect-[4/4.6] w-full shadow-[var(--pf-shadow)]"
                cornerSlot={
                  <div className="flex items-center gap-2 rounded-full bg-[var(--pf-accent)] px-3.5 py-2 text-[11px] font-bold text-[var(--pf-accent-ink)]">
                    <GraduationCap className="size-3.5" aria-hidden="true" />
                    <span>
                      {edu.final_year
                        ? "Tingkat Akhir"
                        : edu.semester
                          ? `Semester ${edu.semester}`
                          : "Kandidat Magang"}
                    </span>
                  </div>
                }
              >
                {portfolio.avatar_data_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={portfolio.avatar_data_url}
                    alt={`Potret ${portfolio.display_name}`}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="pf-hero-spotlight relative flex h-full w-full flex-col justify-between bg-[var(--pf-surface-elevated)] p-6">
                    <svg
                      viewBox="0 0 300 340"
                      fill="none"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    >
                      <circle
                        cx="150"
                        cy="155"
                        r="105"
                        stroke="var(--pf-accent)"
                        strokeOpacity="0.28"
                      />
                      <circle
                        cx="150"
                        cy="155"
                        r="72"
                        stroke="var(--pf-border-strong)"
                        strokeDasharray="4 5"
                      />
                      <line
                        x1="24"
                        y1="155"
                        x2="276"
                        y2="155"
                        stroke="var(--pf-border)"
                      />
                    </svg>

                    <div className="relative flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--pf-ink-soft)]">
                      <span>SHOWCASE // 01</span>
                      {edu.gpa !== null ? (
                        <span className="text-[var(--pf-accent)]">IPK {formatGpaId(edu.gpa)}</span>
                      ) : null}
                    </div>

                    <div className="relative text-center">
                      <span
                        className="block text-7xl font-bold tracking-tighter text-[var(--pf-ink)]"
                        style={{ fontFamily: "var(--pf-font-display)" }}
                      >
                        {initials}
                      </span>
                      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--pf-accent)]">
                        {edu.program_name || "Creative Portfolio"}
                      </p>
                      {edu.university_name ? (
                        <p className="mt-1 text-xs text-[var(--pf-ink-muted)]">
                          {edu.university_name}
                        </p>
                      ) : null}
                    </div>

                    <div className="relative pb-10 font-mono text-[10px] text-[var(--pf-ink-soft)]">
                      {portfolio.projects.length} KARYA · {portfolio.skills.length} SKILL
                    </div>
                  </div>
                )}
              </InvertedCutoutFrame>
            </div>
          </div>
        </div>
      </header>

      {/* Luminous Kinetic Ticker */}
      <SkillMarqueeRibbon
        items={portfolio.skills.length > 0 ? portfolio.skills : ["Creative Showcase", "Selected Works", "Siap Magang"]}
        variant="midnight"
      />

      <div
        className={cn(
          "mx-auto flex max-w-5xl flex-col gap-12",
          compact ? "px-4 py-8" : "px-6 py-12 sm:px-10 sm:py-16",
        )}
      >
        {/* Alternating Inverted-Corner Cutout Case Study Deck */}
        <section id="mc-karya" aria-label="Sorotan karya">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--pf-accent)]">
                01 / Selected Works
              </p>
              <h2
                className={cn(
                  "mt-1 font-bold tracking-tight text-[var(--pf-ink)]",
                  compact ? "text-2xl" : "text-3xl sm:text-4xl",
                )}
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                Karya & Eksplorasi Utama
              </h2>
            </div>
            <span className="font-mono text-xs text-[var(--pf-ink-soft)]">
              {String(portfolio.projects.length).padStart(2, "0")} karya terpilih
            </span>
          </div>

          {portfolio.projects.length === 0 ? (
            <div className="pf-surface-card p-6 text-sm text-[var(--pf-ink-muted)]">
              Belum ada karya di panggung ini. Tambahkan proyek unggulan beserta gambar tangkapan layar atau tautan karyanya di tab Proyek.
            </div>
          ) : (
            <div className="flex flex-col gap-8">
              {portfolio.projects.map((project, idx) => {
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
                    {/* Inverted-Corner Cutout Visual Stage */}
                    <div
                      className={cn(
                        compact ? "" : "md:col-span-7",
                        flipped ? "md:order-2" : "",
                      )}
                    >
                      <InvertedCutoutFrame
                        cornerBg="var(--pf-bg)"
                        className="group shadow-[var(--pf-shadow)]"
                        cornerSlot={
                          firstLink ? (
                            <a
                              href={firstLink.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--pf-accent)] px-3.5 text-xs font-bold text-[var(--pf-accent-ink)] transition-opacity hover:opacity-90"
                            >
                              <span>{firstLink.label}</span>
                              <ArrowUpRight className="size-3.5" aria-hidden="true" />
                            </a>
                          ) : (
                            <span className="inline-flex min-h-9 items-center rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-3.5 font-mono text-[11px] font-semibold text-[var(--pf-accent)]">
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

                    {/* Specular Narrative Column */}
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
                          <div className="mt-4 rounded-[12px] border border-[var(--pf-border-strong)] bg-[var(--pf-accent-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--pf-ink)]">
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
                              className="rounded-full bg-[var(--pf-tag-bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--pf-tag-ink)]"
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
          )}
        </section>

        {/* Capabilities & Luminous Experience Rail */}
        <section
          id="mc-jejak"
          aria-label="Keterampilan dan perjalanan pengalaman"
          className={cn(
            "grid gap-8 border-t border-[var(--pf-border)] pt-10",
            compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
          )}
        >
          <div className={cn(compact ? "" : "md:col-span-5")}>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
              02 / Capabilities
            </p>
            <h2
              className="mt-1 text-2xl font-bold text-[var(--pf-ink)]"
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              Perangkat & Keahlian
            </h2>
            <div className="pf-surface-card mt-4 p-5">
              {portfolio.skills.length === 0 ? (
                <p className="text-xs text-[var(--pf-ink-muted)]">Belum ada keterampilan.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {portfolio.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] px-3 py-1.5 font-mono text-[11px] text-[var(--pf-ink)]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className={cn(compact ? "" : "md:col-span-7")}>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
              03 / Experience
            </p>
            <h2
              className="mt-1 text-2xl font-bold text-[var(--pf-ink)]"
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              Jejak Pengalaman
            </h2>
            {portfolio.experiences.length === 0 ? (
              <p className="mt-4 text-xs text-[var(--pf-ink-muted)]">
                Tambahkan pengalaman organisasi atau kepanitiaan di tab Pengalaman.
              </p>
            ) : (
              <ol className="mt-5 space-y-5 border-l border-[var(--pf-border-strong)] pl-5">
                {portfolio.experiences.map((exp, idx) => (
                  <li key={`${exp.title}-${idx}`} className="pf-avoid-break relative">
                    <span
                      className="absolute -left-[25px] top-1.5 size-2 rounded-full bg-[var(--pf-accent)]"
                      aria-hidden="true"
                    />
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
        </section>

        {/* Dramatic Finale Card + Sculptural Oversized Watermark */}
        <footer
          id="mc-kontak"
          className="pf-surface-card pf-hero-spotlight pf-avoid-break overflow-hidden p-6 sm:p-8"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--pf-accent)]">
                04 / Mari Berkolaborasi
              </p>
              <p
                className="mt-2 max-w-md text-2xl font-bold tracking-tight text-[var(--pf-ink)] sm:text-3xl"
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                Siap bergabung dan memberi dampak di tim{" "}
                <span
                  className="font-normal italic text-[var(--pf-accent)]"
                  style={{ fontFamily: "var(--pf-font-serif)" }}
                >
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
                      "inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-opacity hover:opacity-90",
                      idx === 0
                        ? "bg-[var(--pf-accent)] text-[var(--pf-accent-ink)]"
                        : "border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] text-[var(--pf-ink)]",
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
              <p className="text-xs text-[var(--pf-ink-soft)]">
                Isi kontak publik di editor agar perekrut bisa langsung menghubungimu.
              </p>
            )}
          </div>

          <div className="mt-8 border-t border-[var(--pf-border)] pt-5">
            <p
              aria-hidden="true"
              className="truncate text-center text-4xl font-bold uppercase tracking-tighter text-[var(--pf-ink)]/12 select-none sm:text-6xl"
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              {portfolio.display_name}
            </p>
            {showInternsyncBadge ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                <span>INTERNSYNC Auto-Portfolio · Midnight Craft</span>
                <span>/p/{portfolio.slug}</span>
              </div>
            ) : null}
          </div>
        </footer>
      </div>
    </article>
  );
}

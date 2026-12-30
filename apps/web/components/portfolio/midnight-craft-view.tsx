import { ArrowUpRight, GraduationCap, Mail, MapPin } from "lucide-react";

import type { PublicPortfolioView } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

type ViewProps = {
  portfolio: PublicPortfolioView;
  compact?: boolean;
  showInternsyncBadge?: boolean;
};

function formatGpaId(gpa: number): string {
  return gpa.toFixed(2).replace(".", ",");
}

function activeContacts(contacts: PublicPortfolioView["contacts"]) {
  const items: { key: string; label: string; href: string }[] = [];
  if (contacts.email) items.push({ key: "email", label: contacts.email, href: `mailto:${contacts.email}` });
  if (contacts.linkedin) items.push({ key: "linkedin", label: "LinkedIn", href: contacts.linkedin });
  if (contacts.github) items.push({ key: "github", label: "GitHub", href: contacts.github });
  if (contacts.behance) items.push({ key: "behance", label: "Behance", href: contacts.behance });
  if (contacts.website) items.push({ key: "website", label: "Website", href: contacts.website });
  if (contacts.instagram) items.push({ key: "instagram", label: "Instagram", href: contacts.instagram });
  return items;
}

/**
 * Template 3: MIDNIGHT CRAFT
 * Dramatic matte-obsidian showcase with specular top-lip surfaces, sculptural
 * Sora display paired with Instrument Serif italic accent copy, spotlight case
 * study deck, and luminous vertical experience timeline. Zero neon purple blobs.
 */
export function MidnightCraftView({
  portfolio,
  compact = false,
  showInternsyncBadge = true,
}: ViewProps) {
  const contacts = activeContacts(portfolio.contacts);
  const edu = portfolio.education;

  return (
    <article
      className="pf-canvas min-h-full w-full overflow-x-clip"
      data-pf-template="midnight-craft"
      data-pf-accent={portfolio.accent_theme}
    >
      {/* Dramatic Obsidian Monolith Header */}
      <header
        className={cn(
          "pf-architect-grid border-b border-[var(--pf-border)]",
          compact ? "px-5 py-7" : "px-6 py-10 sm:px-10 sm:py-14",
        )}
      >
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-ink-soft)]">
              /p/{portfolio.slug}
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              {portfolio.location ? (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--pf-ink-muted)]">
                  <MapPin className="size-3 text-[var(--pf-accent)]" aria-hidden="true" />
                  {portfolio.location}
                </span>
              ) : null}
              {portfolio.availability_label ? (
                <span className="inline-flex items-center gap-1.5 rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-3 py-1 text-xs font-medium text-[var(--pf-accent)]">
                  <span className="size-1.5 rounded-full bg-[var(--pf-accent)]" aria-hidden="true" />
                  {portfolio.availability_label}
                </span>
              ) : null}
            </div>
          </div>

          <div className="mt-8">
            <h1
              className={cn(
                "font-bold leading-[1.03] tracking-[-0.035em] text-[var(--pf-ink)]",
                compact ? "text-3xl" : "text-4xl sm:text-5xl lg:text-6xl",
              )}
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              {portfolio.display_name}
            </h1>
            {portfolio.headline ? (
              <p
                className={cn(
                  "mt-3 max-w-2xl italic leading-snug text-[var(--pf-accent)]",
                  compact ? "text-xl" : "text-2xl sm:text-3xl",
                )}
                style={{ fontFamily: "var(--pf-font-serif)" }}
              >
                {portfolio.headline}
              </p>
            ) : null}
          </div>

          {/* Bio + Academic Spec Panel */}
          <div
            className={cn(
              "pf-surface-card mt-7 grid gap-5 p-5 sm:p-6",
              compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
            )}
          >
            <div className={cn(compact ? "" : "md:col-span-8")}>
              <p className="text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                {portfolio.bio ||
                  "Tulis ringkasan singkat mengenai fokus karya, pendekatan kerjamu, dan jenis peran magang yang sedang dituju."}
              </p>
            </div>
            <div
              className={cn(
                "flex flex-col justify-center gap-1.5 border-t border-[var(--pf-border)] pt-4",
                compact ? "" : "md:col-span-4 md:border-t-0 md:border-l md:pt-0 md:pl-5",
              )}
            >
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--pf-accent)]">
                <GraduationCap className="size-3.5" aria-hidden="true" />
                Latar Akademik
              </span>
              <p className="text-xs font-semibold text-[var(--pf-ink)]">
                {edu.program_name || "Mahasiswa Aktif"}
              </p>
              {edu.university_name ? (
                <p className="text-xs text-[var(--pf-ink-muted)]">{edu.university_name}</p>
              ) : null}
              <div className="flex flex-wrap gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                {edu.final_year ? (
                  <span>Tingkat akhir</span>
                ) : edu.semester ? (
                  <span>Semester {edu.semester}</span>
                ) : null}
                {edu.gpa !== null ? <span>IPK {formatGpaId(edu.gpa)}</span> : null}
              </div>
            </div>
          </div>
        </div>
      </header>

      <div
        className={cn(
          "mx-auto flex max-w-5xl flex-col gap-10",
          compact ? "px-5 py-7" : "px-6 py-10 sm:px-10 sm:py-14",
        )}
      >
        {/* Spotlight Case Study Deck */}
        <section aria-label="Sorotan karya">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
                Selected Works
              </p>
              <h2
                className={cn(
                  "mt-1 font-bold tracking-tight text-[var(--pf-ink)]",
                  compact ? "text-xl" : "text-2xl sm:text-3xl",
                )}
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                Karya & Eksplorasi Utama
              </h2>
            </div>
            <span className="font-mono text-xs text-[var(--pf-ink-soft)]">
              {String(portfolio.projects.length).padStart(2, "0")} karya
            </span>
          </div>

          {portfolio.projects.length === 0 ? (
            <div className="pf-surface-card p-6 text-sm text-[var(--pf-ink-muted)]">
              Belum ada karya di panggung ini. Tambahkan proyek unggulan beserta tautan demo atau repositorinya di panel editor.
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {portfolio.projects.map((project, idx) => (
                <article
                  key={project.id}
                  className={cn(
                    "pf-surface-card pf-avoid-break grid overflow-hidden",
                    compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
                  )}
                >
                  {/* Visual Cover / Spotlight Plate */}
                  <div
                    className={cn(
                      "relative bg-[var(--pf-surface)]",
                      compact ? "" : "md:col-span-5",
                    )}
                  >
                    {project.cover_data_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={project.cover_data_url}
                        alt={`Tangkapan layar ${project.title}`}
                        className="h-full min-h-48 w-full object-cover"
                      />
                    ) : (
                      <div className="pf-architect-grid flex h-full min-h-44 flex-col justify-between p-5">
                        <span className="inline-flex w-fit rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent-soft)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--pf-accent)]">
                          #{String(idx + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--pf-ink-soft)]">
                            {project.period || "Karya Pilihan"}
                          </p>
                          <p
                            className="mt-1 line-clamp-2 text-2xl italic text-[var(--pf-ink)]"
                            style={{ fontFamily: "var(--pf-font-serif)" }}
                          >
                            {project.title}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Narrative Content */}
                  <div
                    className={cn(
                      "flex flex-col justify-between gap-4 p-5 sm:p-6",
                      compact ? "" : "md:col-span-7",
                    )}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                        <span>{project.role || "Kontributor"}</span>
                        {project.period ? <span>{project.period}</span> : null}
                      </div>
                      <h3
                        className="mt-2 text-lg font-bold tracking-tight text-[var(--pf-ink)] sm:text-xl"
                        style={{ fontFamily: "var(--pf-font-display)" }}
                      >
                        {project.title}
                      </h3>
                      {project.summary ? (
                        <p className="mt-2 text-sm leading-relaxed text-[var(--pf-ink-muted)]">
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
                            className="rounded-[var(--pf-radius-pill)] bg-[var(--pf-tag-bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--pf-tag-ink)]"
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
                              className="inline-flex items-center gap-1 rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] px-3 py-1 text-xs font-semibold text-[var(--pf-accent)] transition-colors hover:bg-[var(--pf-accent)] hover:text-[var(--pf-accent-ink)]"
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
              ))}
            </div>
          )}
        </section>

        {/* Capabilities & Vertical Experience Timeline Rail */}
        <section
          aria-label="Keterampilan dan perjalanan pengalaman"
          className={cn(
            "grid gap-8",
            compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
          )}
        >
          <div className={cn(compact ? "" : "md:col-span-5")}>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
              Capabilities
            </p>
            <h2
              className="mt-1 text-xl font-bold text-[var(--pf-ink)]"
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
                      className="rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] px-3 py-1 font-mono text-[11px] text-[var(--pf-ink)]"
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
              Experience
            </p>
            <h2
              className="mt-1 text-xl font-bold text-[var(--pf-ink)]"
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              Jejak Pengalaman
            </h2>
            {portfolio.experiences.length === 0 ? (
              <p className="mt-4 text-xs text-[var(--pf-ink-muted)]">
                Tambahkan pengalaman organisasi atau kepanitiaan di editor.
              </p>
            ) : (
              <ol className="mt-4 space-y-4 border-l border-[var(--pf-border-strong)] pl-5">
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

        {/* Luminous Call-to-Action Footer */}
        <footer className="pf-surface-card pf-avoid-break p-6 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
                Terbuka untuk Diskusi
              </p>
              <p
                className="mt-1 text-2xl font-bold tracking-tight text-[var(--pf-ink)]"
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                Siap berkontribusi di tim magangmu.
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
                      "inline-flex min-h-10 items-center gap-1.5 rounded-[var(--pf-radius-pill)] px-4 text-xs font-semibold transition-opacity hover:opacity-85",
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

          {showInternsyncBadge ? (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pf-border)] pt-4 font-mono text-[11px] text-[var(--pf-ink-soft)]">
              <span>INTERNSYNC Auto-Portfolio · Midnight Craft</span>
              <span>/p/{portfolio.slug}</span>
            </div>
          ) : null}
        </footer>
      </div>
    </article>
  );
}

import { ArrowUpRight, Briefcase, Mail, MapPin } from "lucide-react";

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
 * Template 2: STUDIO GRID
 * Precision Swiss Architectural Grid & Spec-Sheet: crisp 1px gap-grid architecture,
 * zero shadow soup, flagship hero project slot, and scannable HR specification rows.
 */
export function StudioGridView({
  portfolio,
  compact = false,
  showInternsyncBadge = true,
}: ViewProps) {
  const contacts = activeContacts(portfolio.contacts);
  const edu = portfolio.education;
  const flagship = portfolio.projects[0] ?? null;
  const otherProjects = portfolio.projects.slice(1);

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
    specCells.push({ label: "Karya Terdokumentasi", value: `${portfolio.projects.length} proyek` });
  }

  return (
    <article
      className="pf-canvas min-h-full w-full overflow-x-clip"
      data-pf-template="studio-grid"
      data-pf-accent={portfolio.accent_theme}
    >
      <div
        className={cn(
          "mx-auto flex max-w-5xl flex-col gap-8",
          compact ? "p-4" : "p-5 sm:p-8 lg:p-10",
        )}
      >
        {/* Swiss Masthead Box (1px hairline grid) */}
        <header className="pf-avoid-break overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--pf-border)] bg-[var(--pf-surface-alt)] px-5 py-2.5 font-mono text-[11px] text-[var(--pf-ink-muted)]">
            <span className="font-medium text-[var(--pf-ink)]">
              SPEC // /p/{portfolio.slug}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {portfolio.location ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3 text-[var(--pf-accent)]" aria-hidden="true" />
                  {portfolio.location}
                </span>
              ) : null}
              {portfolio.availability_label ? (
                <span className="pf-chamfer-badge inline-flex items-center gap-1.5 bg-[var(--pf-accent)] px-2.5 py-0.5 font-sans text-[11px] font-semibold text-[var(--pf-accent-ink)]">
                  {portfolio.availability_label}
                </span>
              ) : null}
            </div>
          </div>

          <div className={cn("p-6", compact ? "" : "sm:p-8")}>
            <h1
              className={cn(
                "font-bold tracking-[-0.03em] text-[var(--pf-ink)]",
                compact ? "text-2xl" : "text-3xl sm:text-5xl",
              )}
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              {portfolio.display_name}
            </h1>
            {portfolio.headline ? (
              <p className="mt-2.5 max-w-2xl text-sm font-medium text-[var(--pf-accent)] sm:text-base">
                {portfolio.headline}
              </p>
            ) : null}
            {portfolio.bio ? (
              <p className="mt-4 max-w-[64ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                {portfolio.bio}
              </p>
            ) : null}
          </div>

          {/* 1px Hairline Specification Strip */}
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
                <div key={cell.label} className="pf-swiss-cell px-4 py-3.5">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[var(--pf-ink-soft)]">
                    {cell.label}
                  </dt>
                  <dd className="mt-1 text-xs font-semibold text-[var(--pf-ink)]">{cell.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </header>

        {/* Flagship Project + Hairline 2-Col Architectural Grid */}
        <section aria-label="Proyek unggulan">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2
              className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[var(--pf-ink)]"
            >
              01 / Proyek & Studi Kasus
            </h2>
            <span className="font-mono text-[11px] text-[var(--pf-ink-soft)]">
              {portfolio.projects.length} item
            </span>
          </div>

          {!flagship ? (
            <div className="rounded-[var(--pf-radius-card)] border border-dashed border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-6 text-sm text-[var(--pf-ink-muted)]">
              Belum ada proyek ditambahkan. Klik Tambah proyek di panel editor untuk menampilkan bukti karyamu.
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {/* Flagship Project #1 full-width architectural showcase */}
              <article
                className={cn(
                  "pf-avoid-break grid overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)]",
                  compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
                )}
              >
                <div
                  className={cn(
                    "flex flex-col justify-between gap-4 p-6",
                    compact ? "" : "md:col-span-7",
                  )}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                      <span className="rounded-[4px] bg-[var(--pf-accent-soft)] px-2 py-0.5 font-semibold text-[var(--pf-accent)]">
                        PROYEK 01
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
                      <div className="mt-4 border-l-2 border-[var(--pf-accent)] bg-[var(--pf-surface-alt)] px-3.5 py-2 text-xs font-semibold text-[var(--pf-ink)]">
                        {flagship.impact}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--pf-border)] pt-4">
                    <div className="flex flex-wrap gap-1.5">
                      {flagship.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-[6px] bg-[var(--pf-tag-bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--pf-tag-ink)]"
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
                            className="inline-flex items-center gap-1 rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--pf-accent-ink)] transition-opacity hover:opacity-85"
                          >
                            {link.label}
                            <ArrowUpRight className="size-3.5" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Right visual frame */}
                <div
                  className={cn(
                    "border-t border-[var(--pf-border)] bg-[var(--pf-surface-alt)]",
                    compact ? "" : "md:col-span-5 md:border-t-0 md:border-l",
                  )}
                >
                  {flagship.cover_data_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={flagship.cover_data_url}
                      alt={`Tampilan proyek ${flagship.title}`}
                      className="h-full min-h-48 w-full object-cover"
                    />
                  ) : (
                    <div className="pf-architect-grid flex h-full min-h-44 flex-col justify-between p-5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--pf-accent)]">
                        DOKUMENTASI UTAMA
                      </span>
                      <div className="rounded-[8px] border border-[var(--pf-border)] bg-[var(--pf-surface)] p-3.5">
                        <p className="font-mono text-[11px] text-[var(--pf-ink-soft)]">
                          Peran & Fokus
                        </p>
                        <p className="mt-1 text-sm font-semibold text-[var(--pf-ink)]">
                          {flagship.role || flagship.title}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </article>

              {/* Remaining projects in crisp 1px gap-grid */}
              {otherProjects.length > 0 ? (
                <div
                  className={cn(
                    "pf-swiss-grid grid overflow-hidden rounded-[var(--pf-radius-card)]",
                    compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2",
                  )}
                >
                  {otherProjects.map((project, idx) => (
                    <article
                      key={project.id}
                      className="pf-swiss-cell pf-avoid-break flex flex-col justify-between gap-4 p-5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                          <span className="font-semibold text-[var(--pf-accent)]">
                            {String(idx + 2).padStart(2, "0")}
                          </span>
                          {project.period ? <span>{project.period}</span> : null}
                        </div>
                        {project.cover_data_url ? (
                          <div className="mt-3 overflow-hidden rounded-[8px] border border-[var(--pf-border)]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={project.cover_data_url}
                              alt={`Tampilan proyek ${project.title}`}
                              className="aspect-[16/9] w-full object-cover"
                            />
                          </div>
                        ) : null}
                        <h3
                          className="mt-3 text-base font-bold text-[var(--pf-ink)]"
                          style={{ fontFamily: "var(--pf-font-display)" }}
                        >
                          {project.title}
                        </h3>
                        {project.role ? (
                          <p className="mt-0.5 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                            {project.role}
                          </p>
                        ) : null}
                        {project.summary ? (
                          <p className="mt-2 text-xs leading-relaxed text-[var(--pf-ink-muted)]">
                            {project.summary}
                          </p>
                        ) : null}
                        {project.impact ? (
                          <p className="mt-2.5 text-xs font-semibold text-[var(--pf-accent)]">
                            Hasil: {project.impact}
                          </p>
                        ) : null}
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
          aria-label="Pengalaman dan keterampilan teknis"
          className={cn(
            "grid gap-6",
            compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
          )}
        >
          <div className={cn(compact ? "" : "md:col-span-8")}>
            <h2 className="mb-3 flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[var(--pf-ink)]">
              <Briefcase className="size-3.5 text-[var(--pf-accent)]" aria-hidden="true" />
              <span>02 / Pengalaman</span>
            </h2>
            {portfolio.experiences.length === 0 ? (
              <div className="rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)] p-5 text-xs text-[var(--pf-ink-muted)]">
                Belum ada catatan pengalaman.
              </div>
            ) : (
              <div className="overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)] divide-y divide-[var(--pf-border)]">
                {portfolio.experiences.map((exp, idx) => (
                  <div
                    key={`${exp.title}-${idx}`}
                    className={cn(
                      "pf-avoid-break grid gap-2 p-4",
                      compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-12",
                    )}
                  >
                    <div className={cn("font-mono text-[11px] text-[var(--pf-ink-soft)]", compact ? "" : "sm:col-span-3")}>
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

        {/* Contact Action Grid */}
        <footer className="pf-avoid-break rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)] p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--pf-ink-soft)]">
                04 / Kontak Langsung
              </p>
              <p className="mt-1 text-sm font-semibold text-[var(--pf-ink)]">
                Siap berdiskusi untuk posisi magang dan studi kasus.
              </p>
            </div>
            {contacts.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {contacts.map((item) => (
                  <a
                    key={item.key}
                    href={item.href}
                    target={item.key === "email" ? undefined : "_blank"}
                    rel={item.key === "email" ? undefined : "noopener noreferrer"}
                    className={cn(
                      "inline-flex min-h-10 items-center gap-1.5 rounded-[var(--pf-radius-pill)] px-3.5 text-xs font-semibold transition-opacity hover:opacity-85",
                      item.key === "email" || item.key === "linkedin"
                        ? "bg-[var(--pf-accent)] text-[var(--pf-accent-ink)]"
                        : "border border-[var(--pf-border-strong)] bg-[var(--pf-surface-alt)] text-[var(--pf-ink)]",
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
                Tambahkan tautan kontak publik di editor untuk memunculkan tombol aksi di sini.
              </p>
            )}
          </div>

          {showInternsyncBadge ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pf-border)] pt-3 font-mono text-[11px] text-[var(--pf-ink-soft)]">
              <span>INTERNSYNC Auto-Portfolio · Studio Grid</span>
              <span>/p/{portfolio.slug}</span>
            </div>
          ) : null}
        </footer>
      </div>
    </article>
  );
}

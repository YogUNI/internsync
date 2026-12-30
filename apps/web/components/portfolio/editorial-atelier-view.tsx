import { ArrowUpRight, GraduationCap, Mail, MapPin } from "lucide-react";

import type { PublicPortfolioView } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

type ViewProps = {
  portfolio: PublicPortfolioView;
  compact?: boolean;
  showInternsyncBadge?: boolean;
};

function initialsFromName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "IS";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

function splitEditorialName(name: string): { lead: string; accent: string | null } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { lead: name.trim() || "Portofolio Mahasiswa", accent: null };
  return {
    lead: parts.slice(0, -1).join(" "),
    accent: parts[parts.length - 1],
  };
}

function formatGpaId(gpa: number): string {
  return gpa.toFixed(2).replace(".", ",");
}

function activeContacts(contacts: PublicPortfolioView["contacts"]) {
  const items: { key: string; label: string; href: string }[] = [];
  if (contacts.email) items.push({ key: "email", label: contacts.email, href: `mailto:${contacts.email}` });
  if (contacts.linkedin) items.push({ key: "linkedin", label: "LinkedIn", href: contacts.linkedin });
  if (contacts.github) items.push({ key: "github", label: "GitHub", href: contacts.github });
  if (contacts.behance) items.push({ key: "behance", label: "Behance", href: contacts.behance });
  if (contacts.website) items.push({ key: "website", label: "Situs Web", href: contacts.website });
  if (contacts.instagram) items.push({ key: "instagram", label: "Instagram", href: contacts.instagram });
  return items;
}

/**
 * Template 1: EDITORIAL ATELIER
 * Warm Kinfolk / Awwwards publication aesthetic: Instrument Serif display with
 * italic tail, organic arch monogram crest, hairline index rules, and numbered
 * asymmetric case studies (01..06).
 */
export function EditorialAtelierView({
  portfolio,
  compact = false,
  showInternsyncBadge = true,
}: ViewProps) {
  const { lead, accent } = splitEditorialName(portfolio.display_name);
  const contacts = activeContacts(portfolio.contacts);
  const edu = portfolio.education;
  const hasEducation = Boolean(
    edu.program_name || edu.university_name || edu.semester || edu.gpa !== null,
  );

  return (
    <article
      className="pf-canvas min-h-full w-full overflow-x-clip"
      data-pf-template="editorial-atelier"
      data-pf-accent={portfolio.accent_theme}
    >
      {/* Top editorial masthead rule */}
      <header
        className={cn(
          "border-b border-[var(--pf-border)]",
          compact ? "px-5 py-6" : "px-6 py-8 sm:px-10 sm:py-12",
        )}
      >
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--pf-border)] pb-4 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--pf-ink-muted)]">
            <span>Portofolio Terkurasi</span>
            <div className="flex flex-wrap items-center gap-3">
              {portfolio.location ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3 text-[var(--pf-accent)]" aria-hidden="true" />
                  {portfolio.location}
                </span>
              ) : null}
              {portfolio.availability_label ? (
                <span className="rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent-soft)] px-2.5 py-0.5 font-sans text-[11px] font-semibold normal-case tracking-normal text-[var(--pf-accent)]">
                  {portfolio.availability_label}
                </span>
              ) : null}
            </div>
          </div>

          {/* Asymmetric 7/5 Editorial Hero */}
          <div
            className={cn(
              "mt-7 grid items-end gap-8",
              compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
            )}
          >
            <div className={cn(compact ? "" : "md:col-span-8")}>
              <h1
                className={cn(
                  "leading-[0.98] tracking-[-0.02em] text-[var(--pf-ink)]",
                  compact ? "text-4xl" : "text-4xl sm:text-5xl lg:text-6xl",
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
                    "mt-4 max-w-2xl font-medium leading-snug text-[var(--pf-ink-muted)]",
                    compact ? "text-sm" : "text-base sm:text-lg",
                  )}
                >
                  {portfolio.headline}
                </p>
              ) : null}
            </div>

            {/* Organic Arch Monogram & Academic Dossier Rail */}
            <div
              className={cn(
                "flex items-center gap-4 border-t border-[var(--pf-border)] pt-4",
                compact ? "" : "md:col-span-4 md:flex-col md:items-end md:border-t-0 md:border-l md:pt-0 md:pl-6",
              )}
            >
              <div className="pf-arch-frame pf-editorial-dots flex h-20 w-16 shrink-0 flex-col items-center justify-center border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]">
                <span
                  className="text-2xl italic text-[var(--pf-ink)]"
                  style={{ fontFamily: "var(--pf-font-display)" }}
                >
                  {initialsFromName(portfolio.display_name)}
                </span>
                <span className="font-mono text-[9px] uppercase tracking-widest text-[var(--pf-accent)]">
                  No. 01
                </span>
              </div>
              <div className={cn("min-w-0", compact ? "" : "md:text-right")}>
                {edu.program_name ? (
                  <p className="text-xs font-semibold text-[var(--pf-ink)]">{edu.program_name}</p>
                ) : null}
                {edu.university_name ? (
                  <p className="mt-0.5 text-xs text-[var(--pf-ink-muted)]">{edu.university_name}</p>
                ) : null}
                <div
                  className={cn(
                    "mt-1.5 flex flex-wrap gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]",
                    compact ? "" : "md:justify-end",
                  )}
                >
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
        </div>
      </header>

      <div
        className={cn(
          "mx-auto flex max-w-5xl flex-col gap-10",
          compact ? "px-5 py-7" : "px-6 py-10 sm:px-10 sm:py-14",
        )}
      >
        {/* Editorial Statement / Bio */}
        {portfolio.bio ? (
          <section aria-label="Ringkasan profil" className="pf-avoid-break">
            <div
              className={cn(
                "grid gap-4 border-b border-[var(--pf-border)] pb-8",
                compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
              )}
            >
              <div className={cn(compact ? "" : "md:col-span-3")}>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--pf-accent)]">
                  00 / Ringkasan
                </p>
              </div>
              <div className={cn(compact ? "" : "md:col-span-9")}>
                <p
                  className={cn(
                    "max-w-[64ch] leading-relaxed text-[var(--pf-ink)]",
                    compact ? "text-sm" : "text-base sm:text-lg",
                  )}
                >
                  {portfolio.bio}
                </p>
              </div>
            </div>
          </section>
        ) : null}

        {/* Numbered Case Study Index */}
        <section aria-label="Karya dan proyek pilihan">
          <div className="mb-6 flex items-baseline justify-between gap-4 border-b border-[var(--pf-border)] pb-3">
            <h2
              className={cn(
                "text-[var(--pf-ink)]",
                compact ? "text-2xl" : "text-3xl sm:text-4xl",
              )}
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              Karya <span className="italic text-[var(--pf-accent)]">Pilihan</span>
            </h2>
            <span className="font-mono text-xs text-[var(--pf-ink-soft)]">
              {String(portfolio.projects.length).padStart(2, "0")} studi kasus
            </span>
          </div>

          {portfolio.projects.length === 0 ? (
            <div className="rounded-[var(--pf-radius-card)] border border-dashed border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-6 text-sm text-[var(--pf-ink-muted)]">
              Belum ada proyek ditampilkan. Tambahkan proyek kuliah, karya desain, atau repositori kode di panel editor.
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-[var(--pf-border)]">
              {portfolio.projects.map((project, index) => (
                <article
                  key={project.id}
                  className={cn(
                    "pf-avoid-break grid gap-6 py-7 first:pt-2",
                    compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
                  )}
                >
                  {/* Number + Visual Cover or Editorial Plate */}
                  <div className={cn("flex flex-col gap-3", compact ? "" : "md:col-span-5")}>
                    <div className="flex items-baseline justify-between">
                      <span
                        className="text-4xl italic leading-none text-[var(--pf-accent)]"
                        style={{ fontFamily: "var(--pf-font-display)" }}
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      {project.period ? (
                        <span className="font-mono text-[11px] text-[var(--pf-ink-soft)]">
                          {project.period}
                        </span>
                      ) : null}
                    </div>
                    {project.cover_data_url ? (
                      <div className="overflow-hidden rounded-[var(--pf-radius-media)] border border-[var(--pf-border)] bg-[var(--pf-surface)]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={project.cover_data_url}
                          alt={`Tampilan karya ${project.title}`}
                          className="aspect-[16/10] w-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="pf-editorial-dots flex aspect-[16/9] flex-col justify-between rounded-[var(--pf-radius-media)] border border-[var(--pf-border)] bg-[var(--pf-surface)] p-4">
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--pf-ink-soft)]">
                          {project.role || "Studi Kasus"}
                        </span>
                        <p
                          className="line-clamp-2 text-2xl leading-tight text-[var(--pf-ink)]"
                          style={{ fontFamily: "var(--pf-font-display)" }}
                        >
                          {project.title}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Narrative Case Study Details */}
                  <div
                    className={cn(
                      "flex flex-col justify-between gap-4",
                      compact ? "" : "md:col-span-7 md:pt-2",
                    )}
                  >
                    <div>
                      <h3
                        className={cn(
                          "leading-tight text-[var(--pf-ink)]",
                          compact ? "text-xl" : "text-2xl sm:text-[28px]",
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
                        <p className="mt-3 max-w-[60ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                          {project.summary}
                        </p>
                      ) : null}
                      {project.impact ? (
                        <div className="mt-4 rounded-[var(--pf-radius-media)] bg-[var(--pf-accent-soft)] px-4 py-2.5 text-xs font-medium text-[var(--pf-ink)]">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--pf-accent)]">
                            Dampak:{" "}
                          </span>
                          {project.impact}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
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
              ))}
            </div>
          )}
        </section>

        {/* Two-column Experience Ledger & Skills Chapters */}
        <section
          aria-label="Pengalaman dan keterampilan"
          className={cn(
            "grid gap-8 border-t border-[var(--pf-border)] pt-8",
            compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
          )}
        >
          <div className={cn(compact ? "" : "md:col-span-7")}>
            <h2
              className="text-2xl text-[var(--pf-ink)]"
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              Rekam <span className="italic text-[var(--pf-accent)]">Pengalaman</span>
            </h2>
            {portfolio.experiences.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--pf-ink-muted)]">
                Tambahkan pengalaman organisasi, proyek kuliah, atau kepanitiaan untuk melengkapi latar belakangmu.
              </p>
            ) : (
              <ol className="mt-4 divide-y divide-[var(--pf-border)]">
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
              <h2
                className="text-2xl text-[var(--pf-ink)]"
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
                      className="rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-3 py-1 text-xs font-medium text-[var(--pf-ink)]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {hasEducation ? (
              <div className="pf-avoid-break rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] p-5">
                <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--pf-accent)]">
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
                <div className="mt-2 flex flex-wrap gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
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

        {/* Editorial Contact Colophon */}
        <footer className="pf-avoid-break border-t border-[var(--pf-border-strong)] pt-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--pf-ink-soft)]">
                Kontak & Tautan
              </p>
              <p
                className="mt-1 text-2xl text-[var(--pf-ink)]"
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                Mari terhubung untuk peluang <span className="italic text-[var(--pf-accent)]">magang</span>.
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
                      "inline-flex min-h-10 items-center gap-1.5 rounded-[var(--pf-radius-pill)] px-4 text-xs font-semibold transition-opacity hover:opacity-85",
                      item.key === "email" || item.key === "linkedin"
                        ? "bg-[var(--pf-accent)] text-[var(--pf-accent-ink)]"
                        : "border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] text-[var(--pf-ink)]",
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
              <p className="text-xs text-[var(--pf-ink-soft)]">
                Aktifkan tautan LinkedIn, GitHub, atau email di tab Kontak & Privasi.
              </p>
            )}
          </div>

          {showInternsyncBadge ? (
            <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pf-border)] pt-4 font-mono text-[11px] text-[var(--pf-ink-soft)]">
              <span>Disusun lewat INTERNSYNC Auto-Portfolio</span>
              <span>/p/{portfolio.slug}</span>
            </div>
          ) : null}
        </footer>
      </div>
    </article>
  );
}

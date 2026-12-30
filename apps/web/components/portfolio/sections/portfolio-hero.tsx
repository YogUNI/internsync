import { ArrowDownRight, ArrowUpRight, GraduationCap, MapPin } from "lucide-react";

import type { PortfolioHeroStyle, PublicPortfolioView } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

import {
  activePortfolioContacts,
  formatGpaId,
  initialsFromName,
  InvertedCutoutFrame,
} from "../portfolio-primitives";

type PortfolioHeroProps = {
  portfolio: PublicPortfolioView;
  style: PortfolioHeroStyle;
  primarySectionHref: string;
  primarySectionLabel: string;
  compact?: boolean;
};

function splitDisplayName(name: string): { lead: string; accent: string | null } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { lead: name.trim() || "Portofolio Mahasiswa", accent: null };
  return {
    lead: parts.slice(0, -1).join(" "),
    accent: parts[parts.length - 1],
  };
}

/**
 * Modular Portfolio Hero (4 studio variants):
 * - `split-arch`: 7/5 asymmetric gallery hero + Organic Arch portrait & academic plinth
 * - `swiss-card`: Architectural 12-col card + 4-cell 1px spec bar
 * - `cutout-showcase`: 7/5 dramatic hero + SVG Inverted-Corner Cutout Frame
 * - `centered-spotlight`: Grand centered symmetric editorial/creative spotlight
 */
export function PortfolioHero({
  portfolio,
  style,
  primarySectionHref,
  primarySectionLabel,
  compact = false,
}: PortfolioHeroProps) {
  const { lead, accent } = splitDisplayName(portfolio.display_name);
  const contacts = activePortfolioContacts(portfolio.contacts);
  const primaryContact = contacts[0] ?? null;
  const edu = portfolio.education;
  const hasEducation = Boolean(
    edu.program_name || edu.university_name || edu.semester || edu.gpa !== null,
  );
  const initials = initialsFromName(portfolio.display_name);
  const isSerifFont =
    portfolio.layout_config.font_pair === "editorial-serif" ||
    portfolio.layout_config.font_pair === "warm-creative";

  const academicStageLabel = edu.final_year
    ? "Tingkat akhir"
    : edu.semester
      ? `Semester ${edu.semester}`
      : "Mahasiswa aktif";

  if (style === "swiss-card") {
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
    if (specCells.length < 4) {
      specCells.push({ label: "Pengalaman", value: `${portfolio.experiences.length} peran` });
    }
    if (specCells.length < 4) {
      specCells.push({ label: "Keterampilan", value: `${portfolio.skills.length} keahlian` });
    }
    const visibleSpecCells = specCells.slice(0, 4);
    const specGridClass =
      visibleSpecCells.length <= 1
        ? "grid-cols-1"
        : visibleSpecCells.length === 2 || compact
          ? "grid-cols-2"
          : visibleSpecCells.length === 3
            ? "grid-cols-2 sm:grid-cols-3"
            : "grid-cols-2 sm:grid-cols-4";

    return (
      <header
        data-pf-section="hero"
        className={cn(
          "mx-auto max-w-5xl",
          compact ? "px-4 py-6" : "px-6 py-9 sm:px-10 sm:py-12",
        )}
      >
        <div className="overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] shadow-[var(--pf-shadow)]">
          <div className={cn("grid", compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12")}>
            <div
              className={cn(
                "flex flex-col justify-between gap-5 p-6",
                compact ? "" : "md:col-span-7 sm:p-8",
              )}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {portfolio.availability_label ? (
                    <span className="pf-chamfer-badge inline-flex items-center bg-[var(--pf-accent)] px-3 py-1 text-[11px] font-semibold text-[var(--pf-accent-ink)]">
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
                    "mt-5 font-bold leading-[1.02] tracking-[-0.03em] text-[var(--pf-ink)]",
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
                  href={primarySectionHref}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--pf-radius-pill)] bg-[var(--pf-ink)] px-4 text-xs font-semibold text-[var(--pf-bg)] transition-opacity hover:opacity-90"
                >
                  <span>{primarySectionLabel}</span>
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
                  <div className="absolute right-3 bottom-3 rounded-[var(--pf-radius-media)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]/95 px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--pf-ink)]">
                    {edu.program_name || "INTERNSYNC"}
                  </div>
                </div>
              ) : (
                <div className="pf-architect-grid relative flex h-full min-h-60 flex-col justify-between p-6">
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--pf-ink-soft)]">
                    <span>PROFIL // 01</span>
                    <span>RINGKASAN</span>
                  </div>

                  <div className="my-4 rounded-[var(--pf-radius-media)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-4 shadow-sm">
                    <div className="flex items-center gap-3">
                      <span
                        className="flex size-12 shrink-0 items-center justify-center rounded-[var(--pf-radius-media)] bg-[var(--pf-accent)] text-lg font-bold text-[var(--pf-accent-ink)]"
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
                        .map((skill) => (
                          <span
                            key={skill}
                            className="rounded-[4px] bg-[var(--pf-tag-bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--pf-tag-ink)]"
                          >
                            {skill}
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

          {visibleSpecCells.length > 0 ? (
            <dl className={cn("pf-swiss-grid grid border-x-0 border-b-0", specGridClass)}>
              {visibleSpecCells.map((cell) => (
                <div key={cell.label} className="pf-swiss-cell px-5 py-3.5">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[var(--pf-ink-soft)]">
                    {cell.label}
                  </dt>
                  <dd className="mt-1 text-xs font-semibold text-[var(--pf-ink)]">{cell.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </header>
    );
  }

  if (style === "cutout-showcase") {
    return (
      <header
        data-pf-section="hero"
        className={cn(
          "mx-auto max-w-5xl",
          compact ? "px-4 py-7" : "px-6 py-10 sm:px-10 sm:py-14",
        )}
      >
        <div
          className={cn(
            "grid items-center gap-8",
            compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12 md:gap-10",
          )}
        >
          <div className={cn("flex flex-col gap-5", compact ? "" : "md:col-span-7")}>
            <div className="flex flex-wrap items-center gap-3">
              {portfolio.availability_label ? (
                <span className="inline-flex items-center rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-3 py-1 text-xs font-semibold text-[var(--pf-accent)]">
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
                  "font-bold leading-[0.98] tracking-[-0.035em] text-[var(--pf-ink)]",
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
                    compact ? "text-xl" : "text-2xl sm:text-3xl",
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
                href={primarySectionHref}
                className="inline-flex min-h-11 items-center gap-2 rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent)] px-5 text-xs font-bold text-[var(--pf-accent-ink)] transition-opacity hover:opacity-90"
              >
                <span>{primarySectionLabel}</span>
                <ArrowDownRight className="size-4" aria-hidden="true" />
              </a>
              {primaryContact ? (
                <a
                  href={primaryContact.href}
                  target={primaryContact.key === "email" ? undefined : "_blank"}
                  rel={primaryContact.key === "email" ? undefined : "noopener noreferrer"}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-5 text-xs font-semibold text-[var(--pf-ink)] transition-colors hover:border-[var(--pf-accent)]"
                >
                  <span>{primaryContact.label}</span>
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>

          <div className={cn(compact ? "" : "md:col-span-5")}>
            <InvertedCutoutFrame
              cornerBg="var(--pf-bg)"
              className="aspect-[4/4.6] w-full shadow-[var(--pf-shadow)]"
              cornerSlot={
                <div className="flex items-center gap-2 rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent)] px-3.5 py-2 text-[11px] font-bold text-[var(--pf-accent-ink)]">
                  <GraduationCap className="size-3.5" aria-hidden="true" />
                  <span>{academicStageLabel}</span>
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
                    <line x1="24" y1="155" x2="276" y2="155" stroke="var(--pf-border)" />
                  </svg>

                  <div className="relative flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--pf-ink-soft)]">
                    <span>SOROTAN // 01</span>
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
                    <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
                      {edu.program_name || "Portofolio Mahasiswa"}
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
      </header>
    );
  }

  if (style === "centered-spotlight") {
    return (
      <header
        data-pf-section="hero"
        className={cn(
          "mx-auto max-w-4xl text-center",
          compact ? "px-5 py-8" : "px-6 py-12 sm:px-10 sm:py-16",
        )}
      >
        <div className="mx-auto flex flex-col items-center gap-5">
          {portfolio.avatar_data_url ? (
            <div className="size-28 overflow-hidden rounded-full border-2 border-[var(--pf-border-strong)] bg-[var(--pf-surface)] shadow-[var(--pf-shadow)] sm:size-32">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={portfolio.avatar_data_url}
                alt={`Potret ${portfolio.display_name}`}
                className="h-full w-full object-cover object-top"
              />
            </div>
          ) : (
            <span
              className="flex size-20 items-center justify-center rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] text-3xl text-[var(--pf-accent)] shadow-[var(--pf-shadow)]"
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              {initials}
            </span>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {portfolio.availability_label ? (
              <span className="rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent-soft)] px-3.5 py-1 text-xs font-semibold text-[var(--pf-accent)]">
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
              "max-w-[16ch] leading-[0.98] tracking-[-0.03em] text-[var(--pf-ink)]",
              compact ? "text-4xl" : "text-5xl sm:text-6xl lg:text-[68px]",
              !isSerifFont && "font-bold",
            )}
            style={{ fontFamily: "var(--pf-font-display)" }}
          >
            {isSerifFont ? (
              <>
                {lead}
                {accent ? (
                  <>
                    {" "}
                    <span className="italic text-[var(--pf-accent)]">{accent}</span>
                  </>
                ) : null}
              </>
            ) : (
              portfolio.display_name
            )}
          </h1>

          {portfolio.headline ? (
            <p className="max-w-2xl text-base font-medium leading-snug text-[var(--pf-ink)] sm:text-lg">
              {portfolio.headline}
            </p>
          ) : null}

          {portfolio.bio ? (
            <p className="max-w-[56ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
              {portfolio.bio}
            </p>
          ) : null}

          {hasEducation ? (
            <p className="font-mono text-xs text-[var(--pf-ink-soft)]">
              {[
                edu.program_name,
                edu.university_name,
                edu.final_year
                  ? "Tingkat akhir"
                  : edu.semester
                    ? `Semester ${edu.semester}`
                    : null,
                edu.gpa !== null ? `IPK ${formatGpaId(edu.gpa)}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <a
              href={primarySectionHref}
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent)] px-5 text-xs font-semibold text-[var(--pf-accent-ink)] transition-opacity hover:opacity-90"
            >
              <span>{primarySectionLabel}</span>
              <ArrowDownRight className="size-4" aria-hidden="true" />
            </a>
            {primaryContact ? (
              <a
                href={primaryContact.href}
                target={primaryContact.key === "email" ? undefined : "_blank"}
                rel={primaryContact.key === "email" ? undefined : "noopener noreferrer"}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-5 text-xs font-semibold text-[var(--pf-ink)]"
              >
                <span>{primaryContact.label}</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>
      </header>
    );
  }

  // Default: "split-arch" (7/5 Asymmetric Gallery Hero with Organic Arch Portrait)
  return (
    <header
      data-pf-section="hero"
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
        <div className={cn("flex flex-col gap-5", compact ? "" : "md:col-span-7")}>
          <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--pf-ink-soft)]">
            {portfolio.availability_label ? (
              <span className="inline-flex items-center rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent-soft)] px-3 py-1 font-sans text-[11px] font-semibold normal-case tracking-normal text-[var(--pf-accent)]">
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
              !isSerifFont && "font-bold",
            )}
            style={{ fontFamily: "var(--pf-font-display)" }}
          >
            {isSerifFont ? (
              <>
                {lead}
                {accent ? (
                  <>
                    {" "}
                    <span className="italic text-[var(--pf-accent)]">{accent}</span>
                  </>
                ) : null}
              </>
            ) : (
              portfolio.display_name
            )}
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
              href={primarySectionHref}
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--pf-radius-pill)] bg-[var(--pf-accent)] px-5 text-xs font-semibold text-[var(--pf-accent-ink)] transition-opacity hover:opacity-90"
            >
              <span>{primarySectionLabel}</span>
              <ArrowDownRight className="size-4" aria-hidden="true" />
            </a>
            {primaryContact ? (
              <a
                href={primaryContact.href}
                target={primaryContact.key === "email" ? undefined : "_blank"}
                rel={primaryContact.key === "email" ? undefined : "noopener noreferrer"}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-5 text-xs font-semibold text-[var(--pf-ink)] transition-colors hover:bg-[var(--pf-surface)]"
              >
                <span>{primaryContact.label}</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>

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

            {hasEducation ? (
              <div className="relative -mt-7 ml-3 mr-3 rounded-[var(--pf-radius-media)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-4 py-3 shadow-[var(--pf-shadow)]">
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
  );
}

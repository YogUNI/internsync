import { GraduationCap } from "lucide-react";

import type { PortfolioSkillsStyle, PublicPortfolioView } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

import { formatGpaId } from "../portfolio-primitives";

type PortfolioSkillsProps = {
  portfolio: PublicPortfolioView;
  style: PortfolioSkillsStyle;
  sectionNumber: string;
  compact?: boolean;
};

/**
 * Modular Portfolio Skills & Education Section (3 studio variants):
 * - `pills`: Clean rounded skill badges
 * - `matrix-grid`: Architectural 1px Swiss cell grid
 * - `minimal-list`: Structured typographic mono list without heavy boxes
 */
export function PortfolioSkills({
  portfolio,
  style,
  sectionNumber,
  compact = false,
}: PortfolioSkillsProps) {
  const skills = portfolio.skills;
  const edu = portfolio.education;
  const hasEducation = Boolean(
    edu.program_name || edu.university_name || edu.semester || edu.gpa !== null,
  );
  const isSerifFont =
    portfolio.layout_config.font_pair === "editorial-serif" ||
    portfolio.layout_config.font_pair === "warm-creative";

  return (
    <section
      id="pf-skills"
      data-pf-section="skills"
      aria-label="Keterampilan dan pendidikan"
      className="border-t border-[var(--pf-border-strong)] pt-10"
    >
      <div
        className={cn(
          "grid gap-8",
          compact || !hasEducation ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12",
        )}
      >
        <div className={cn(compact || !hasEducation ? "" : "md:col-span-8")}>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
            {sectionNumber} / Kapabilitas
          </p>
          <h2
            className={cn(
              "mt-1 leading-tight text-[var(--pf-ink)]",
              compact ? "text-2xl" : "text-3xl",
              !isSerifFont && "font-bold tracking-tight",
            )}
            style={{ fontFamily: "var(--pf-font-display)" }}
          >
            Keterampilan
          </h2>

          {skills.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--pf-ink-muted)]">
              Belum ada keterampilan ditambahkan.
            </p>
          ) : style === "matrix-grid" ? (
            <div
              className={cn(
                "pf-swiss-grid mt-5 grid overflow-hidden rounded-[var(--pf-radius-card)]",
                compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3",
              )}
            >
              {skills.map((skill, idx) => (
                <div
                  key={skill}
                  className="pf-swiss-cell pf-avoid-break flex items-center justify-between gap-2 px-3.5 py-3"
                >
                  <span className="truncate text-xs font-semibold text-[var(--pf-ink)]">
                    {skill}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-[var(--pf-ink-soft)]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                </div>
              ))}
            </div>
          ) : style === "minimal-list" ? (
            <ul className="mt-5 divide-y divide-[var(--pf-border)] border-y border-[var(--pf-border)]">
              {skills.map((skill, idx) => (
                <li
                  key={skill}
                  className="pf-avoid-break flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <span className="font-medium text-[var(--pf-ink)]">{skill}</span>
                  <span className="font-mono text-[10px] text-[var(--pf-ink-soft)]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            // Default: "pills"
            <div className="mt-5 flex flex-wrap gap-2">
              {skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--pf-ink)]"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>

        {hasEducation ? (
          <div className={cn(compact ? "" : "md:col-span-4")}>
            <div className="pf-avoid-break rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-5">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--pf-accent)]">
                <GraduationCap className="size-3.5" aria-hidden="true" />
                <span>Pendidikan</span>
              </div>
              {edu.program_name ? (
                <p className="mt-2.5 text-sm font-semibold text-[var(--pf-ink)]">
                  {edu.program_name}
                </p>
              ) : null}
              {edu.university_name ? (
                <p className="mt-0.5 text-xs text-[var(--pf-ink-muted)]">{edu.university_name}</p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-[var(--pf-border)] pt-3 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                {edu.final_year ? (
                  <span>Mahasiswa tingkat akhir</span>
                ) : edu.semester ? (
                  <span>Semester {edu.semester}</span>
                ) : null}
                {edu.gpa !== null ? <span>IPK {formatGpaId(edu.gpa)} / 4,00</span> : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

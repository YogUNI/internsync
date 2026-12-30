import type { PortfolioExperienceStyle, PublicPortfolioView } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

type PortfolioExperienceProps = {
  portfolio: PublicPortfolioView;
  style: PortfolioExperienceStyle;
  sectionNumber: string;
  compact?: boolean;
};

/**
 * Modular Portfolio Experience Section (3 studio variants):
 * - `ledger`: 1px editorial hairline ledger rows
 * - `timeline`: Vertical accent rail with chronological markers
 * - `cards`: Clean 2-column responsive experience summary cards
 */
export function PortfolioExperience({
  portfolio,
  style,
  sectionNumber,
  compact = false,
}: PortfolioExperienceProps) {
  const experiences = portfolio.experiences;
  const isSerifFont =
    portfolio.layout_config.font_pair === "editorial-serif" ||
    portfolio.layout_config.font_pair === "warm-creative";

  return (
    <section
      id="pf-experience"
      data-pf-section="experience"
      aria-label="Rekam pengalaman"
      className="border-t border-[var(--pf-border-strong)] pt-10"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
            {sectionNumber} / Perjalanan
          </p>
          <h2
            className={cn(
              "mt-1 leading-tight text-[var(--pf-ink)]",
              compact ? "text-2xl" : "text-3xl",
              !isSerifFont && "font-bold tracking-tight",
            )}
            style={{ fontFamily: "var(--pf-font-display)" }}
          >
            {isSerifFont ? (
              <>
                Rekam <span className="italic text-[var(--pf-accent)]">Pengalaman</span>
              </>
            ) : (
              "Riwayat Pengalaman"
            )}
          </h2>
        </div>
        {experiences.length > 0 ? (
          <span className="font-mono text-xs text-[var(--pf-ink-soft)]">
            {String(experiences.length).padStart(2, "0")} peran
          </span>
        ) : null}
      </div>

      {experiences.length === 0 ? (
        <div className="rounded-[var(--pf-radius-card)] border border-dashed border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-5 text-sm text-[var(--pf-ink-muted)]">
          Tambahkan pengalaman organisasi, proyek kuliah, atau kepanitiaan di tab Pengalaman.
        </div>
      ) : style === "timeline" ? (
        <ol className="space-y-6 border-l border-[var(--pf-border-strong)] pl-6">
          {experiences.map((exp, idx) => (
            <li key={`${exp.title}-${idx}`} className="pf-avoid-break relative">
              <span
                className="absolute -left-[29px] top-1.5 size-2.5 rounded-full border-2 border-[var(--pf-bg)] bg-[var(--pf-accent)]"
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
                <p className="mt-0.5 text-xs font-semibold text-[var(--pf-accent)]">
                  {exp.organization}
                </p>
              ) : null}
              {exp.highlight ? (
                <p className="mt-1.5 max-w-[65ch] text-xs leading-relaxed text-[var(--pf-ink-muted)]">
                  {exp.highlight}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      ) : style === "cards" ? (
        <div
          className={cn(
            "grid gap-4",
            compact || experiences.length === 1
              ? "grid-cols-1"
              : "grid-cols-1 md:grid-cols-2",
          )}
        >
          {experiences.map((exp, idx) => (
            <article
              key={`${exp.title}-${idx}`}
              className="pf-avoid-break flex flex-col justify-between gap-3 rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--pf-ink-soft)]">
                  <span className="text-[var(--pf-accent)]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  {exp.period ? <span>{exp.period}</span> : null}
                </div>
                <h3 className="mt-2 text-sm font-semibold text-[var(--pf-ink)]">{exp.title}</h3>
                {exp.organization ? (
                  <p className="mt-0.5 text-xs font-medium text-[var(--pf-accent)]">
                    {exp.organization}
                  </p>
                ) : null}
              </div>
              {exp.highlight ? (
                <p className="text-xs leading-relaxed text-[var(--pf-ink-muted)]">
                  {exp.highlight}
                </p>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        // Default: "ledger" (1px editorial hairline ledger)
        <ol className="divide-y divide-[var(--pf-border)] rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)]">
          {experiences.map((exp, idx) => (
            <li
              key={`${exp.title}-${idx}`}
              className={cn(
                "pf-avoid-break grid gap-2 p-4 sm:p-5",
                compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-12 sm:gap-4",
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
                <h3 className="text-sm font-semibold text-[var(--pf-ink)]">
                  {exp.title}
                  {exp.organization ? (
                    <span className="font-medium text-[var(--pf-accent)]">
                      {" "}
                      · {exp.organization}
                    </span>
                  ) : null}
                </h3>
                {exp.highlight ? (
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--pf-ink-muted)]">
                    {exp.highlight}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

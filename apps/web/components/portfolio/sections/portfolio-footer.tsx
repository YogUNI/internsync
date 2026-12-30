import { ArrowUpRight, Mail } from "lucide-react";

import {
  resolvePortfolioTemplate,
  type PortfolioFooterStyle,
  type PublicPortfolioView,
} from "@/lib/portfolio";
import { cn } from "@/lib/utils";

import { activePortfolioContacts, CurvedBandDivider } from "../portfolio-primitives";

type PortfolioFooterProps = {
  portfolio: PublicPortfolioView;
  style: PortfolioFooterStyle;
  sectionNumber: string;
  compact?: boolean;
  showInternsyncBadge?: boolean;
};

/**
 * Modular Portfolio Footer (3 studio variants):
 * - `inverted-curve`: SVG curved transition into surface-inverted closing band + oversized wordmark
 * - `card-cta`: Contained high-contrast closing card with contact actions
 * - `minimal-line`: Single-band hairline footer optimized for compact CV & PDF pages
 */
export function PortfolioFooter({
  portfolio,
  style,
  sectionNumber,
  compact = false,
  showInternsyncBadge = true,
}: PortfolioFooterProps) {
  const contacts = activePortfolioContacts(portfolio.contacts);
  const templateMeta = resolvePortfolioTemplate(portfolio.template_id);
  const isDarkTheme = templateMeta.surfaceTone === "dark";

  if (style === "minimal-line") {
    return (
      <footer
        id="pf-contact"
        data-pf-section="footer"
        className={cn(
          "pf-avoid-break mx-auto max-w-5xl border-t border-[var(--pf-border-strong)]",
          compact ? "px-5 py-6" : "px-6 py-8 sm:px-10",
        )}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--pf-accent)]">
              {sectionNumber} / Kontak
            </p>
            <p className="mt-1 text-sm font-semibold text-[var(--pf-ink)]">
              {portfolio.display_name}
            </p>
          </div>

          {contacts.length > 0 ? (
            <div className="flex flex-wrap items-center gap-3">
              {contacts.map((item) => (
                <a
                  key={item.key}
                  href={item.href}
                  target={item.key === "email" ? undefined : "_blank"}
                  rel={item.key === "email" ? undefined : "noopener noreferrer"}
                  className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[var(--pf-ink)] underline-offset-4 hover:text-[var(--pf-accent)] hover:underline"
                >
                  {item.key === "email" ? <Mail className="size-3.5" aria-hidden="true" /> : null}
                  <span>{item.label}</span>
                  {item.key !== "email" ? (
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  ) : null}
                </a>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--pf-ink-muted)]">
              Tambahkan tautan kontak publik di tab Kontak & Privasi.
            </p>
          )}
        </div>

        {showInternsyncBadge ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pf-border)] pt-4 font-mono text-[11px] text-[var(--pf-ink-soft)]">
            <span>Disusun lewat INTERNSYNC Auto-Portfolio · {templateMeta.name}</span>
            <span>/p/{portfolio.slug}</span>
          </div>
        ) : null}
      </footer>
    );
  }

  if (style === "card-cta") {
    return (
      <div
        className={cn(
          "mx-auto max-w-5xl",
          compact ? "px-4 pb-8" : "px-6 pb-12 sm:px-10",
        )}
      >
        <footer
          id="pf-contact"
          data-pf-section="footer"
          className={cn(
            "pf-avoid-break overflow-hidden rounded-[var(--pf-radius-card)] p-6 sm:p-8",
            isDarkTheme
              ? "pf-surface-card pf-hero-spotlight text-[var(--pf-ink)]"
              : "bg-[var(--pf-inverted-bg)] text-[var(--pf-inverted-ink)]",
          )}
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p
                className={cn(
                  "font-mono text-[11px] uppercase tracking-[0.16em]",
                  isDarkTheme ? "text-[var(--pf-accent)]" : "text-[var(--pf-inverted-muted)]",
                )}
              >
                {sectionNumber} / Kontak & Wawancara
              </p>
              <p
                className={cn(
                  "mt-2 max-w-md text-2xl font-bold tracking-tight sm:text-3xl",
                  isDarkTheme ? "text-[var(--pf-ink)]" : "text-[var(--pf-inverted-ink)]",
                )}
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                Tertarik mendiskusikan peluang magang bersama?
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
                        : isDarkTheme
                          ? "border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] text-[var(--pf-ink)]"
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
              <p
                className={cn(
                  "text-xs",
                  isDarkTheme ? "text-[var(--pf-ink-soft)]" : "text-[var(--pf-inverted-muted)]",
                )}
              >
                Tambahkan tautan kontak publik di tab Kontak & Privasi.
              </p>
            )}
          </div>

          {showInternsyncBadge ? (
            <div
              className={cn(
                "mt-7 flex flex-wrap items-center justify-between gap-2 border-t pt-4 font-mono text-[11px]",
                isDarkTheme
                  ? "border-[var(--pf-border)] text-[var(--pf-ink-soft)]"
                  : "border-[var(--pf-inverted-border)] text-[var(--pf-inverted-muted)]",
              )}
            >
              <span>INTERNSYNC Auto-Portfolio · {templateMeta.name}</span>
              <span>/p/{portfolio.slug}</span>
            </div>
          ) : null}
        </footer>
      </div>
    );
  }

  // Default: "inverted-curve" (Curved SVG transition into full-bleed inverted finale + wordmark)
  return (
    <div data-pf-section="footer">
      <CurvedBandDivider fill="var(--pf-inverted-bg)" />

      <footer
        id="pf-contact"
        className={cn(
          "pf-avoid-break bg-[var(--pf-inverted-bg)] text-[var(--pf-inverted-ink)]",
          compact ? "px-5 py-9" : "px-6 py-12 sm:px-10 sm:py-16",
        )}
      >
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-inverted-muted)]">
                {sectionNumber} / Mari Terhubung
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
              <p className="max-w-xs text-xs text-[var(--pf-inverted-muted)]">
                Tambahkan LinkedIn, GitHub, Behance, atau email kontak di tab Kontak & Privasi.
              </p>
            )}
          </div>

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
                <span>Disusun lewat INTERNSYNC Auto-Portfolio · {templateMeta.name}</span>
                <span>/p/{portfolio.slug}</span>
              </div>
            ) : null}
          </div>
        </div>
      </footer>
    </div>
  );
}

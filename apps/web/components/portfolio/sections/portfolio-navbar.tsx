import { ArrowUpRight } from "lucide-react";

import type { PortfolioNavbarStyle, PublicPortfolioView } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

import { activePortfolioContacts, initialsFromName } from "../portfolio-primitives";

export type PortfolioNavItem = {
  href: string;
  label: string;
};

type PortfolioNavbarProps = {
  portfolio: PublicPortfolioView;
  style: PortfolioNavbarStyle;
  navItems: readonly PortfolioNavItem[];
  compact?: boolean;
};

/**
 * Modular Portfolio Navbar (4 studio variants: minimal, floating-pill, centered, hidden).
 * Only links to sections that actually exist and are visible (zero dead links).
 */
export function PortfolioNavbar({
  portfolio,
  style,
  navItems,
  compact = false,
}: PortfolioNavbarProps) {
  if (style === "hidden") {
    return null;
  }

  const contacts = activePortfolioContacts(portfolio.contacts);
  const primaryContact = contacts[0] ?? null;
  const initials = initialsFromName(portfolio.display_name);
  const isSwiss = portfolio.template_id === "studio-grid";

  const contactButton = primaryContact ? (
    <a
      href={primaryContact.href}
      target={primaryContact.key === "email" ? undefined : "_blank"}
      rel={primaryContact.key === "email" ? undefined : "noopener noreferrer"}
      className={cn(
        "inline-flex min-h-9 items-center gap-1.5 rounded-[var(--pf-radius-pill)] px-4 text-xs font-semibold transition-opacity hover:opacity-85",
        portfolio.template_id === "editorial-atelier"
          ? "bg-[var(--pf-ink)] text-[var(--pf-bg)]"
          : "bg-[var(--pf-accent)] text-[var(--pf-accent-ink)]",
      )}
    >
      <span>Hubungi</span>
      <ArrowUpRight className="size-3.5" aria-hidden="true" />
    </a>
  ) : (
    <a
      href="#pf-contact"
      className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-3.5 text-xs font-semibold text-[var(--pf-ink)] transition-colors hover:bg-[var(--pf-surface)]"
    >
      Kontak
    </a>
  );

  if (style === "floating-pill") {
    return (
      <div
        className={cn(
          "mx-auto max-w-5xl",
          compact ? "px-4 pt-4" : "px-6 pt-5 sm:px-10 sm:pt-6",
        )}
      >
        <nav
          aria-label="Navigasi portofolio"
          className="pf-glass-bar flex flex-wrap items-center justify-between gap-3 rounded-full border border-[var(--pf-border-strong)] px-4 py-2"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--pf-accent)] text-xs font-bold text-[var(--pf-accent-ink)]"
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              {initials}
            </span>
            <span className="truncate font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--pf-ink)]">
              /p/{portfolio.slug}
            </span>
          </div>

          {!compact && navItems.length > 0 ? (
            <div className="hidden items-center gap-5 text-xs font-medium text-[var(--pf-ink-muted)] sm:flex">
              {navItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="transition-colors hover:text-[var(--pf-ink)]"
                >
                  {item.label}
                </a>
              ))}
            </div>
          ) : null}

          {contactButton}
        </nav>
      </div>
    );
  }

  if (style === "centered") {
    return (
      <div
        className={cn(
          "mx-auto max-w-5xl border-b border-[var(--pf-border)]",
          compact ? "px-5 py-4" : "px-6 py-5 sm:px-10 sm:py-6",
        )}
      >
        <nav
          aria-label="Navigasi portofolio"
          className="flex flex-col items-center gap-3 text-center"
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex size-9 items-center justify-center rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] text-sm font-semibold text-[var(--pf-accent)]"
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              {initials}
            </span>
            <span
              className="text-lg tracking-tight text-[var(--pf-ink)]"
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              {portfolio.display_name}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-[var(--pf-ink-muted)]">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="transition-colors hover:text-[var(--pf-accent)]"
              >
                {item.label}
              </a>
            ))}
            {primaryContact ? (
              <a
                href={primaryContact.href}
                target={primaryContact.key === "email" ? undefined : "_blank"}
                rel={primaryContact.key === "email" ? undefined : "noopener noreferrer"}
                className="inline-flex items-center gap-1 font-semibold text-[var(--pf-accent)] hover:underline"
              >
                <span>Hubungi</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </nav>
      </div>
    );
  }

  // Default: "minimal" (clean 1-row masthead)
  return (
    <div
      className={cn(
        "mx-auto max-w-5xl border-b border-[var(--pf-border)]",
        compact ? "px-5 py-3.5" : "px-6 py-4 sm:px-10 sm:py-5",
      )}
    >
      <nav
        aria-label="Navigasi portofolio"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center text-sm font-semibold",
              isSwiss
                ? "pf-chamfer-badge bg-[var(--pf-ink)] font-mono text-xs font-bold text-[var(--pf-bg)]"
                : "rounded-[var(--pf-radius-pill)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] text-[var(--pf-accent)]",
            )}
            style={isSwiss ? undefined : { fontFamily: "var(--pf-font-display)" }}
          >
            {initials}
          </span>
          <span className="truncate font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--pf-ink)]">
            {isSwiss ? `/p/${portfolio.slug}` : portfolio.display_name}
          </span>
        </div>

        {!compact && navItems.length > 0 ? (
          <div className="hidden items-center gap-6 text-xs font-medium text-[var(--pf-ink-muted)] sm:flex">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="transition-colors hover:text-[var(--pf-ink)]"
              >
                {item.label}
              </a>
            ))}
          </div>
        ) : null}

        {contactButton}
      </nav>
    </div>
  );
}

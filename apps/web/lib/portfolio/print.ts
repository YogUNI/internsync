/**
 * Print-first Vector PDF export helper for INTERNSYNC Auto-Portfolio (ADR 0017 / G3.3).
 * Uses native browser vector PDF printing with a clean filename-safe document title
 * so HR receives selectable text and clickable project links without server bloat.
 */

import type { PublicPortfolioView } from "./auto-fill";

export function buildPortfolioPdfTitle(
  portfolio: Pick<PublicPortfolioView, "slug" | "display_name">,
): string {
  const safeSlug = portfolio.slug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `portofolio-${safeSlug || "mahasiswa"}-internsync`;
}

export function triggerPortfolioVectorPdfPrint(
  portfolio: Pick<PublicPortfolioView, "slug" | "display_name">,
): boolean {
  if (typeof window === "undefined" || typeof window.print !== "function") {
    return false;
  }

  const previousTitle = document.title;
  const pdfTitle = buildPortfolioPdfTitle(portfolio);
  let restored = false;

  const restore = () => {
    if (restored) return;
    restored = true;
    document.title = previousTitle;
    window.removeEventListener("afterprint", restore);
  };

  document.title = pdfTitle;
  window.addEventListener("afterprint", restore, { once: true });

  // Fallback restore in case a browser does not fire `afterprint` reliably
  window.setTimeout(restore, 2500);
  window.print();
  return true;
}

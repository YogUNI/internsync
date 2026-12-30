import type { PublicPortfolioView } from "@/lib/portfolio";

import { EditorialAtelierView } from "./editorial-atelier-view";
import { MidnightCraftView } from "./midnight-craft-view";
import { StudioGridView } from "./studio-grid-view";

export type PortfolioRendererProps = {
  portfolio: PublicPortfolioView;
  /** Forces compact single-column layout when previewing Mobile frame inside desktop editor. */
  compact?: boolean;
  showInternsyncBadge?: boolean;
};

/**
 * Shared renderer for all 3 studio portfolio templates.
 * Used live in `/portofolio` Studio Split Preview (G3.2) and verbatim on
 * public `/p/[slug]` pages + vector PDF print layout (G3.3).
 */
export function PortfolioRenderer({
  portfolio,
  compact = false,
  showInternsyncBadge = true,
}: PortfolioRendererProps) {
  switch (portfolio.template_id) {
    case "studio-grid":
      return (
        <StudioGridView
          portfolio={portfolio}
          compact={compact}
          showInternsyncBadge={showInternsyncBadge}
        />
      );
    case "midnight-craft":
      return (
        <MidnightCraftView
          portfolio={portfolio}
          compact={compact}
          showInternsyncBadge={showInternsyncBadge}
        />
      );
    case "editorial-atelier":
    default:
      return (
        <EditorialAtelierView
          portfolio={portfolio}
          compact={compact}
          showInternsyncBadge={showInternsyncBadge}
        />
      );
  }
}

"use client";

import { Check, Palette } from "lucide-react";

import {
  PORTFOLIO_TEMPLATES,
  resolvePortfolioAccent,
  resolvePortfolioTemplate,
  type PortfolioAccentId,
  type PortfolioTemplateId,
} from "@/lib/portfolio";
import { cn } from "@/lib/utils";

type PortfolioThemePickerProps = {
  templateId: PortfolioTemplateId;
  accentTheme: PortfolioAccentId;
  onSelectTemplate: (templateId: PortfolioTemplateId, defaultAccent: PortfolioAccentId) => void;
  onSelectAccent: (accent: PortfolioAccentId) => void;
};

/**
 * Miniature architectural thumbnail styled strictly via `--pf-*` CSS tokens
 * from `design/portfolio-themes.css` (zero raw hex inside apps/web).
 */
function TemplateMiniThumb({
  templateId,
  accent,
}: {
  templateId: PortfolioTemplateId;
  accent: string;
}) {
  return (
    <div
      className="pf-canvas relative h-24 w-full overflow-hidden rounded-[12px] border border-[var(--pf-border)] p-3"
      data-pf-template={templateId}
      data-pf-accent={accent}
      aria-hidden="true"
    >
      {templateId === "editorial-atelier" ? (
        <div className="flex h-full flex-col justify-between">
          <div className="flex items-start justify-between gap-2 border-b border-[var(--pf-border)] pb-2">
            <div className="space-y-1">
              <div className="h-3 w-20 rounded-sm bg-[var(--pf-ink)]" />
              <div className="h-1.5 w-14 rounded-sm bg-[var(--pf-accent)]" />
            </div>
            <div className="pf-arch-frame h-8 w-6 border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]" />
          </div>
          <div className="grid grid-cols-12 items-center gap-2">
            <div className="col-span-4 h-6 rounded-[6px] bg-[var(--pf-surface)]" />
            <div className="col-span-8 space-y-1">
              <div className="h-2 w-16 rounded-sm bg-[var(--pf-ink)]/80" />
              <div className="h-1.5 w-24 rounded-sm bg-[var(--pf-ink-muted)]/50" />
            </div>
          </div>
        </div>
      ) : null}

      {templateId === "studio-grid" ? (
        <div className="flex h-full flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between border border-[var(--pf-border)] bg-[var(--pf-surface)] px-2 py-1.5">
            <div className="h-2.5 w-20 rounded-sm bg-[var(--pf-ink)]" />
            <div className="h-2.5 w-8 rounded-sm bg-[var(--pf-accent)]" />
          </div>
          <div className="pf-swiss-grid grid flex-1 grid-cols-3">
            <div className="pf-swiss-cell col-span-2 p-1.5">
              <div className="h-2 w-12 rounded-sm bg-[var(--pf-accent)]" />
              <div className="mt-1 h-1.5 w-16 rounded-sm bg-[var(--pf-ink-muted)]/60" />
            </div>
            <div className="pf-swiss-cell p-1.5">
              <div className="h-full w-full rounded-[3px] bg-[var(--pf-surface-alt)]" />
            </div>
          </div>
        </div>
      ) : null}

      {templateId === "midnight-craft" ? (
        <div className="pf-architect-grid flex h-full flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="h-3 w-20 rounded-sm bg-[var(--pf-ink)]" />
            <div className="h-3 w-10 rounded-full bg-[var(--pf-accent)]" />
          </div>
          <div className="rounded-[8px] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] p-2">
            <div className="flex items-center justify-between">
              <div className="h-2 w-16 rounded-sm bg-[var(--pf-ink)]/90" />
              <div className="h-2 w-6 rounded-full bg-[var(--pf-accent)]/80" />
            </div>
            <div className="mt-1.5 h-1.5 w-24 rounded-sm bg-[var(--pf-ink-muted)]/60" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PortfolioThemePicker({
  templateId,
  accentTheme,
  onSelectTemplate,
  onSelectAccent,
}: PortfolioThemePickerProps) {
  const activeTemplate = resolvePortfolioTemplate(templateId);
  const resolvedAccent = resolvePortfolioAccent(activeTemplate.id, accentTheme);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="font-head text-sm font-bold text-navy">
          Pilih arketipe desain portofolio
        </h2>
        <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
          Setiap template punya struktur tata letak, tipografi, dan nuansa studio yang berbeda.
          Pratinjau di kanan langsung berubah seketika.
        </p>
      </div>

      <div className="flex flex-col gap-3" role="radiogroup" aria-label="Pilihan template portofolio">
        {PORTFOLIO_TEMPLATES.map((template) => {
          const isSelected = template.id === activeTemplate.id;
          const previewAccent = isSelected ? resolvedAccent : template.defaultAccent;
          return (
            <button
              key={template.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectTemplate(template.id, template.defaultAccent)}
              className={cn(
                "group flex flex-col gap-3 rounded-[18px] border p-3.5 text-left transition-colors",
                isSelected
                  ? "border-action bg-cloud/65 ring-2 ring-action/20"
                  : "border-line bg-white hover:border-line-strong hover:bg-cloud/25",
              )}
            >
              <TemplateMiniThumb templateId={template.id} accent={previewAccent} />

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-head text-sm font-bold text-navy">
                      {template.name}
                    </span>
                    <span className="rounded-pill bg-cloud px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                      {template.surfaceTone === "dark" ? "Mode gelap" : "Mode terang"}
                    </span>
                  </div>
                  <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
                    {template.tagline}
                  </p>
                </div>
                <span
                  className={cn(
                    "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors",
                    isSelected
                      ? "border-action bg-action text-white"
                      : "border-line-strong bg-white text-transparent",
                  )}
                  aria-hidden="true"
                >
                  <Check className="size-3.5" />
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {template.bestFor.slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-pill border border-line bg-white px-2 py-0.5 font-body text-[11px] text-ink-muted"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Curated Accent Palette Selector for Active Template */}
      <div className="rounded-[18px] border border-line bg-white p-4">
        <div className="flex items-center gap-2">
          <Palette className="size-4 text-action" aria-hidden="true" />
          <h3 className="font-head text-xs font-bold text-navy">
            Palet warna untuk {activeTemplate.name}
          </h3>
        </div>
        <p className="mt-1 font-body text-xs text-ink-muted">
          Seluruh palet sudah dikalibrasi kontrasnya agar tetap nyaman dibaca HR di layar dan cetak PDF.
        </p>

        <div
          className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3"
          role="radiogroup"
          aria-label="Pilihan palet warna portofolio"
        >
          {activeTemplate.accents.map((preset) => {
            const active = preset.id === resolvedAccent;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSelectAccent(preset.id)}
                className={cn(
                  "flex min-h-11 flex-col gap-2 rounded-[14px] border p-3 text-left transition-colors",
                  active
                    ? "border-action bg-cloud/60 ring-2 ring-action/20"
                    : "border-line bg-white hover:border-line-strong",
                )}
              >
                <div
                  className="pf-canvas flex items-center gap-1.5 bg-transparent p-0"
                  data-pf-template={activeTemplate.id}
                  data-pf-accent={preset.id}
                  aria-hidden="true"
                >
                  <span className="pf-swatch-bg size-5 rounded-full border" />
                  <span className="pf-swatch-ink size-5 rounded-full" />
                  <span className="pf-swatch-accent size-5 rounded-full" />
                </div>
                <span className="font-body text-xs font-semibold text-navy">
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

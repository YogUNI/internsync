"use client";

import { RotateCcw } from "lucide-react";

import { Switch } from "@/components/ui/switch";
import {
  CORNER_STYLE_OPTIONS,
  EXPERIENCE_STYLE_OPTIONS,
  FONT_PAIR_OPTIONS,
  FOOTER_STYLE_OPTIONS,
  HERO_STYLE_OPTIONS,
  NAVBAR_STYLE_OPTIONS,
  PROJECTS_STYLE_OPTIONS,
  SKILLS_STYLE_OPTIONS,
  type PortfolioDesignPatch,
  type PortfolioLayoutConfig,
  type StyleOptionMeta,
} from "@/lib/portfolio";
import { cn } from "@/lib/utils";

type PortfolioLayoutCustomizerProps = {
  layout: PortfolioLayoutConfig;
  templateName: string;
  onApplyPatch: (patch: PortfolioDesignPatch, focusSection?: string) => void;
  onResetToTemplate: () => void;
};

function OptionGroup<T extends string>({
  title,
  hint,
  options,
  value,
  onSelect,
  columns = 2,
}: {
  title: string;
  hint?: string;
  options: readonly StyleOptionMeta<T>[];
  value: T;
  onSelect: (id: T) => void;
  columns?: 2 | 3;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <p className="font-head text-xs font-bold text-navy">{title}</p>
        {hint ? <span className="font-body text-[11px] text-ink-muted">{hint}</span> : null}
      </div>
      <div
        role="radiogroup"
        aria-label={title}
        className={cn(
          "grid gap-2",
          columns === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2",
        )}
      >
        {options.map((opt) => {
          const selected = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onSelect(opt.id)}
              className={cn(
                "flex min-h-11 flex-col items-start gap-0.5 rounded-[12px] border p-3 text-left transition-colors",
                selected
                  ? "border-action bg-tint ring-2 ring-action/20"
                  : "border-line bg-white hover:border-line-strong hover:bg-cloud/35",
              )}
            >
              <span className="font-body text-xs font-semibold text-navy">{opt.label}</span>
              <span className="font-body text-[11px] leading-snug text-ink-muted">
                {opt.description}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Tab "Tata Letak & Font" inside `/portofolio` Studio Editor (G3.4C / docs/17).
 * Gives students full modular control over every section style, font pair,
 * corner radius token, and marquee ribbon with live preview auto-scroll.
 */
export function PortfolioLayoutCustomizer({
  layout,
  templateName,
  onApplyPatch,
  onResetToTemplate,
}: PortfolioLayoutCustomizerProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-2 rounded-[14px] border border-line bg-cloud/35 p-3.5">
        <div className="min-w-0 flex-1">
          <p className="font-head text-xs font-bold text-navy">
            Kustomisasi Tata Letak & Tipografi
          </p>
          <p className="mt-0.5 font-body text-[11px] leading-relaxed text-ink-muted">
            Bebas padukan gaya navbar, hero, pasangan font, sudut kartu, hingga footer. Pratinjau di kanan langsung bergeser otomatis.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetToTemplate}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-pill border border-line-strong bg-white px-3 font-body text-[11px] font-semibold text-navy transition-colors hover:bg-cloud"
        >
          <RotateCcw className="size-3.5 text-action" aria-hidden="true" />
          <span>Bawaan {templateName}</span>
        </button>
      </div>

      <OptionGroup
        title="Gaya Navbar Atas"
        hint="Otomatis mengikuti section aktif"
        options={NAVBAR_STYLE_OPTIONS}
        value={layout.navbar_style}
        onSelect={(navbar_style) => onApplyPatch({ navbar_style }, "hero")}
      />

      <OptionGroup
        title="Bentuk Hero Utama"
        options={HERO_STYLE_OPTIONS}
        value={layout.hero_style}
        onSelect={(hero_style) => onApplyPatch({ hero_style }, "hero")}
      />

      <OptionGroup
        title="Pasangan Font"
        hint="Bebas ganti di tema apa pun"
        options={FONT_PAIR_OPTIONS}
        value={layout.font_pair}
        onSelect={(font_pair) => onApplyPatch({ font_pair }, "hero")}
      />

      <OptionGroup
        title="Gaya Sudut Kartu & Bingkai"
        options={CORNER_STYLE_OPTIONS}
        value={layout.corner_style}
        columns={3}
        onSelect={(corner_style) => onApplyPatch({ corner_style }, "hero")}
      />

      <OptionGroup
        title="Tampilan Proyek & Karya"
        options={PROJECTS_STYLE_OPTIONS}
        value={layout.projects_style}
        onSelect={(projects_style) => onApplyPatch({ projects_style }, "projects")}
      />

      <OptionGroup
        title="Tampilan Pengalaman"
        options={EXPERIENCE_STYLE_OPTIONS}
        value={layout.experience_style}
        columns={3}
        onSelect={(experience_style) => onApplyPatch({ experience_style }, "experience")}
      />

      <OptionGroup
        title="Tampilan Keterampilan"
        options={SKILLS_STYLE_OPTIONS}
        value={layout.skills_style}
        columns={3}
        onSelect={(skills_style) => onApplyPatch({ skills_style }, "skills")}
      />

      <OptionGroup
        title="Gaya Footer Penutup"
        options={FOOTER_STYLE_OPTIONS}
        value={layout.footer_style}
        columns={3}
        onSelect={(footer_style) => onApplyPatch({ footer_style }, "footer")}
      />

      {/* Marquee Ribbon Toggle */}
      <div className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-white p-3.5">
        <div className="min-w-0">
          <p className="font-body text-xs font-semibold text-navy">
            Pita keterampilan berjalan (Marquee)
          </p>
          <p className="mt-0.5 font-body text-[11px] text-ink-muted">
            Tampilkan pita bergerak halus di bawah hero. Otomatis disembunyikan saat cetak PDF.
          </p>
        </div>
        <Switch
          checked={layout.show_marquee}
          onCheckedChange={(checked) => onApplyPatch({ show_marquee: checked }, "hero")}
          aria-label="Aktifkan pita keterampilan berjalan"
        />
      </div>
    </div>
  );
}

import type { ReactNode } from "react";

import type { PublicPortfolioView } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

export function initialsFromName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "IS";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export function formatGpaId(gpa: number): string {
  return gpa.toFixed(2).replace(".", ",");
}

export type ActiveContactLink = {
  key: string;
  label: string;
  href: string;
};

export function activePortfolioContacts(
  contacts: PublicPortfolioView["contacts"],
): ActiveContactLink[] {
  const items: ActiveContactLink[] = [];
  if (contacts.email) {
    items.push({ key: "email", label: contacts.email, href: `mailto:${contacts.email}` });
  }
  if (contacts.linkedin) {
    items.push({ key: "linkedin", label: "LinkedIn", href: contacts.linkedin });
  }
  if (contacts.github) {
    items.push({ key: "github", label: "GitHub", href: contacts.github });
  }
  if (contacts.behance) {
    items.push({ key: "behance", label: "Behance", href: contacts.behance });
  }
  if (contacts.website) {
    items.push({ key: "website", label: "Website", href: contacts.website });
  }
  if (contacts.instagram) {
    items.push({ key: "instagram", label: "Instagram", href: contacts.instagram });
  }
  return items;
}

/**
 * Pixel-sharp SVG Inverted Rounded-Corner Fillet (Awwwards Concave Cutout).
 * Fill matches the surrounding canvas so corner tabs carve cleanly into media frames.
 */
export function ConcaveCorner({
  size = 20,
  fill = "var(--pf-bg)",
  position = "bottom-right",
}: {
  size?: number;
  fill?: string;
  position?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
}) {
  const rot = {
    "top-left": "rotate(0deg)",
    "top-right": "rotate(90deg)",
    "bottom-right": "rotate(180deg)",
    "bottom-left": "rotate(270deg)",
  }[position];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ transform: rot, display: "block", pointerEvents: "none" }}
    >
      <path d="M0 0H24C10.745 0 0 10.745 0 24V0Z" fill={fill} />
    </svg>
  );
}

/**
 * Inverted-Corner Cutout Frame (Awwwards signature shape):
 * nests a crisp cornerSlot cleanly into the bottom-right concave cutout of a visual frame.
 */
export function InvertedCutoutFrame({
  children,
  cornerSlot,
  cornerBg = "var(--pf-bg)",
  className,
}: {
  children: ReactNode;
  cornerSlot: ReactNode;
  cornerBg?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]",
        className,
      )}
    >
      {children}
      <div
        className="absolute right-0 bottom-0 rounded-tl-[20px] pt-2.5 pl-3"
        style={{ backgroundColor: cornerBg }}
      >
        <div className="pointer-events-none absolute -top-5 right-0">
          <ConcaveCorner size={20} fill={cornerBg} position="bottom-right" />
        </div>
        <div className="pointer-events-none absolute bottom-0 -left-5">
          <ConcaveCorner size={20} fill={cornerBg} position="bottom-right" />
        </div>
        {cornerSlot}
      </div>
    </div>
  );
}

/** Smooth curved SVG transition into a surface-inverted closing band. */
export function CurvedBandDivider({
  fill = "var(--pf-inverted-bg)",
}: {
  fill?: string;
}) {
  return (
    <div
      className="pointer-events-none relative -mb-px w-full overflow-hidden leading-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 64"
        preserveAspectRatio="none"
        className="block h-8 w-full sm:h-12"
      >
        <path d="M0,0 C380,64 1060,64 1440,0 L1440,64 L0,64 Z" fill={fill} />
      </svg>
    </div>
  );
}

/**
 * Kinetic skill & discipline ticker band (pauses on hover & reduced motion).
 */
export function SkillMarqueeRibbon({
  items,
  variant = "editorial",
}: {
  items: string[];
  variant?: "editorial" | "swiss" | "midnight";
}) {
  const safeItems =
    items.length > 0
      ? items
      : ["Portofolio Mahasiswa", "Siap Magang", "Studi Kasus Nyata", "Kolaborasi Tim"];

  const doubled = [...safeItems, ...safeItems, ...safeItems, ...safeItems];

  return (
    <div
      className={cn(
        "pf-print-hide w-full overflow-hidden border-y py-3 select-none",
        variant === "editorial" && "border-[var(--pf-border)] bg-[var(--pf-surface)]",
        variant === "swiss" && "border-[var(--pf-border)] bg-[var(--pf-inverted-bg)]",
        variant === "midnight" && "border-[var(--pf-border)] bg-[var(--pf-surface)]",
      )}
      aria-hidden="true"
    >
      <div className="pf-marquee-track items-center gap-6">
        {doubled.map((item, idx) => (
          <span
            key={`${item}-${idx}`}
            className={cn(
              "inline-flex shrink-0 items-center gap-6 whitespace-nowrap",
              variant === "editorial" &&
                "text-lg italic text-[var(--pf-ink)]",
              variant === "swiss" &&
                "font-mono text-xs font-medium uppercase tracking-[0.16em] text-[var(--pf-inverted-ink)]",
              variant === "midnight" &&
                "font-mono text-xs uppercase tracking-[0.16em] text-[var(--pf-ink-muted)]",
            )}
            style={
              variant === "editorial" ? { fontFamily: "var(--pf-font-display)" } : undefined
            }
          >
            <span>{item}</span>
            <span
              className="size-1.5 rounded-full bg-[var(--pf-accent)]"
              aria-hidden="true"
            />
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Gallery Mat-Board Artwork & Screenshot Frame for Editorial Atelier.
 * Renders museum crop marks + bespoke architectural SVG composition when no image is uploaded.
 */
export function EditorialProjectArtwork({
  index,
  title,
  role,
  period,
  coverDataUrl,
  tags,
}: {
  index: number;
  title: string;
  role: string;
  period: string;
  coverDataUrl?: string | null;
  tags: string[];
}) {
  const num = String(index + 1).padStart(2, "0");

  return (
    <div className="group relative overflow-hidden rounded-[var(--pf-radius-media)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-3 sm:p-4">
      {/* Subtle museum registration crop marks */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1.5 left-2 font-mono text-[10px] text-[var(--pf-ink-soft)]"
      >
        +
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1.5 right-2 font-mono text-[10px] text-[var(--pf-ink-soft)]"
      >
        FIG.{num}
      </span>

      <div className="relative mt-2 overflow-hidden rounded-[10px] border border-[var(--pf-border)] bg-[var(--pf-bg)]">
        {coverDataUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={coverDataUrl}
            alt={`Tampilan karya ${title}`}
            loading="lazy"
            decoding="async"
            className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <div className="pf-editorial-dots relative flex aspect-[16/10] flex-col justify-between overflow-hidden p-5">
            {/* Bespoke SVG Editorial Arch & Architectural Lines */}
            <svg
              viewBox="0 0 320 200"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <path
                d="M195 200V92C195 52 227 20 267 20C307 20 339 52 339 92V200"
                stroke="var(--pf-border-strong)"
                strokeWidth="1.2"
              />
              <circle
                cx="265"
                cy="96"
                r="48"
                stroke="var(--pf-accent)"
                strokeOpacity="0.35"
                strokeDasharray="3 4"
              />
              <line
                x1="0"
                y1="148"
                x2="320"
                y2="148"
                stroke="var(--pf-border)"
                strokeWidth="1"
              />
            </svg>

            <div className="relative flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--pf-ink-soft)]">
              <span>{role || "Studi Kasus"}</span>
              <span>{period || "2026"}</span>
            </div>

            <div className="relative">
              <span
                className="block text-5xl italic leading-none text-[var(--pf-accent)]/85"
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                {num}
              </span>
              <p
                className="mt-1 line-clamp-2 max-w-[20ch] text-xl leading-tight text-[var(--pf-ink)]"
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                {title || "Karya Pilihan"}
              </p>
            </div>

            {tags.length > 0 ? (
              <div className="relative flex flex-wrap gap-1.5">
                {tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-2 py-0.5 font-mono text-[10px] text-[var(--pf-ink-muted)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Crisp Swiss Product-Studio Browser Window Mockup for Studio Grid.
 */
export function BrowserMockupStage({
  index,
  slug,
  title,
  role,
  impact,
  coverDataUrl,
  tags,
  tall = false,
}: {
  index: number;
  slug: string;
  title: string;
  role: string;
  impact?: string;
  coverDataUrl?: string | null;
  tags: string[];
  tall?: boolean;
}) {
  const num = String(index + 1).padStart(2, "0");

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-[var(--pf-radius-media)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] shadow-[var(--pf-shadow)]">
      {/* Crisp Browser Window Chrome */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--pf-border)] bg-[var(--pf-surface-alt)] px-3 py-2">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="size-2 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]" />
          <span className="size-2 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]" />
          <span className="size-2 rounded-full bg-[var(--pf-accent)]" />
        </div>
        <span className="truncate rounded-[5px] border border-[var(--pf-border)] bg-[var(--pf-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--pf-ink-soft)]">
          /p/{slug}/karya-{num}
        </span>
      </div>

      {/* Viewport Content */}
      <div className={cn("relative flex-1 overflow-hidden", tall ? "min-h-56" : "aspect-[16/10]")}>
        {coverDataUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={coverDataUrl}
            alt={`Mockup tampilan ${title}`}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <div className="pf-architect-grid relative flex h-full min-h-44 flex-col justify-between bg-[var(--pf-bg)] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="pf-chamfer-badge bg-[var(--pf-accent)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--pf-accent-ink)]">
                CASE #{num}
              </span>
              <span className="font-mono text-[10px] text-[var(--pf-ink-soft)]">
                {role || "Proyek"}
              </span>
            </div>

            {/* Simulated clean UI wireframe card inside mockup */}
            <div className="my-3 rounded-[10px] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-3.5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--pf-accent)]">
                  Sorotan Karya
                </span>
                <span className="h-1.5 w-10 rounded-full bg-[var(--pf-accent-soft)]" />
              </div>
              <p
                className="mt-1.5 line-clamp-2 text-sm font-bold text-[var(--pf-ink)]"
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                {title || "Proyek Unggulan"}
              </p>
              {impact ? (
                <p className="mt-2 rounded-[6px] bg-[var(--pf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--pf-accent)]">
                  {impact}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-1">
              {(tags.length > 0 ? tags : ["Studi Kasus", "Portofolio"]).slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded-[4px] border border-[var(--pf-border)] bg-[var(--pf-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--pf-ink-muted)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Dramatic Obsidian Geometric Showcase Artwork for Midnight Craft when no cover is uploaded.
 */
export function MidnightOrbitalArtwork({
  index,
  title,
  role,
  period,
}: {
  index: number;
  title: string;
  role: string;
  period: string;
}) {
  const num = String(index + 1).padStart(2, "0");

  return (
    <div className="pf-architect-grid pf-hero-spotlight relative flex h-full min-h-56 flex-col justify-between overflow-hidden bg-[var(--pf-surface)] p-5">
      <svg
        viewBox="0 0 360 240"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <circle
          cx="265"
          cy="115"
          r="92"
          stroke="var(--pf-accent)"
          strokeOpacity="0.26"
          strokeWidth="1"
        />
        <circle
          cx="265"
          cy="115"
          r="58"
          stroke="var(--pf-border-strong)"
          strokeDasharray="4 4"
          strokeWidth="1"
        />
        <path
          d="M0 190 Q180 120 360 175"
          stroke="var(--pf-accent)"
          strokeOpacity="0.32"
          strokeWidth="1.2"
        />
      </svg>

      <div className="relative flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--pf-ink-soft)]">
        <span className="rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] px-2.5 py-0.5 text-[var(--pf-accent)]">
          WORK // {num}
        </span>
        <span>{period || "2026"}</span>
      </div>

      <div className="relative pb-6">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--pf-ink-soft)]">
          {role || "Featured Project"}
        </p>
        <p
          className="mt-1 line-clamp-2 max-w-[18ch] text-2xl italic leading-tight text-[var(--pf-ink)]"
          style={{ fontFamily: "var(--pf-font-serif)" }}
        >
          {title || "Karya Pilihan"}
        </p>
      </div>
    </div>
  );
}

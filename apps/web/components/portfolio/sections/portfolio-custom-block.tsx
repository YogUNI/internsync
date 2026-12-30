import { ArrowUpRight, Award, ImageIcon } from "lucide-react";

import type { PortfolioCustomBlock, PortfolioFontPair } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

type PortfolioCustomBlockProps = {
  block: PortfolioCustomBlock;
  fontPair: PortfolioFontPair;
  sectionNumber: string;
  compact?: boolean;
};

/**
 * Modular Portfolio Custom Block Renderer (5 student-friendly kinds for IT & Non-IT):
 * - `photo-grid`: 1-3 responsive captioned photo gallery (zero orphan slots)
 * - `photo-split`: 1 photo (left or right) paired with title & narrative
 * - `spotlight-banner`: Full-width 16:9 visual showcase + solid high-contrast caption panel
 * - `quote-manifesto`: Editorial display quote / personal work principle
 * - `achievements`: Certificates, awards, scholarships & competitions with optional photo + link
 */
export function PortfolioCustomBlockView({
  block,
  fontPair,
  sectionNumber,
  compact = false,
}: PortfolioCustomBlockProps) {
  const isSerifFont = fontPair === "editorial-serif" || fontPair === "warm-creative";
  const sectionLabel = block.title || block.eyebrow || "Bagian tambahan";

  if (block.kind === "quote-manifesto") {
    return (
      <section
        id={`pf-block-${block.id}`}
        data-pf-section={`block:${block.id}`}
        aria-label={sectionLabel}
        className="pf-avoid-break border-t border-[var(--pf-border-strong)] pt-10"
      >
        <div className="rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] px-6 py-8 sm:px-10 sm:py-11">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
            {sectionNumber} / {block.eyebrow || "Prinsip Kerja"}
          </p>
          <blockquote
            className={cn(
              "mt-4 max-w-[26ch] leading-[1.12] text-[var(--pf-ink)]",
              compact ? "text-2xl" : "text-3xl sm:text-4xl",
              isSerifFont ? "italic" : "font-bold tracking-tight",
            )}
            style={{ fontFamily: "var(--pf-font-display)" }}
          >
            &ldquo;{block.title || "Karya yang jelas selalu lahir dari empati dan bukti nyata."}&rdquo;
          </blockquote>
          {block.body ? (
            <p className="mt-4 max-w-[60ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
              {block.body}
            </p>
          ) : null}
        </div>
      </section>
    );
  }

  if (block.kind === "spotlight-banner") {
    const heroPhoto = block.images[0] ?? null;
    return (
      <section
        id={`pf-block-${block.id}`}
        data-pf-section={`block:${block.id}`}
        aria-label={sectionLabel}
        className="pf-avoid-break border-t border-[var(--pf-border-strong)] pt-10"
      >
        <div className="overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)] shadow-[var(--pf-shadow)]">
          {heroPhoto ? (
            <div className="aspect-[16/9] w-full overflow-hidden bg-[var(--pf-surface)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={heroPhoto.data_url}
                alt={heroPhoto.alt || block.title || "Foto sorotan portofolio"}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="pf-editorial-dots flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 bg-[var(--pf-surface)] p-6 text-center text-[var(--pf-ink-soft)]">
              <ImageIcon className="size-7 text-[var(--pf-accent)]" aria-hidden="true" />
              <p className="font-mono text-xs">Unggah 1 foto lebar (16:9) untuk banner ini</p>
            </div>
          )}

          {/* Dedicated solid caption band guarantees WCAG AA >= 4.5:1 regardless of photo brightness */}
          <div className="border-t border-[var(--pf-border)] bg-[var(--pf-surface-elevated)] p-5 sm:p-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
                {sectionNumber} / {block.eyebrow || "Sorotan"}
              </p>
              {heroPhoto?.caption ? (
                <span className="font-mono text-[11px] text-[var(--pf-ink-soft)]">
                  {heroPhoto.caption}
                </span>
              ) : null}
            </div>
            {block.title ? (
              <h2
                className={cn(
                  "mt-2 leading-tight text-[var(--pf-ink)]",
                  compact ? "text-2xl" : "text-2xl sm:text-3xl",
                  !isSerifFont && "font-bold tracking-tight",
                )}
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                {block.title}
              </h2>
            ) : null}
            {block.body ? (
              <p className="mt-2.5 max-w-[65ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                {block.body}
              </p>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  if (block.kind === "photo-split") {
    const splitPhoto = block.images[0] ?? null;
    const photoRight = !compact && block.align === "right";

    return (
      <section
        id={`pf-block-${block.id}`}
        data-pf-section={`block:${block.id}`}
        aria-label={sectionLabel}
        className="pf-avoid-break border-t border-[var(--pf-border-strong)] pt-10"
      >
        <div
          className={cn(
            "grid items-center gap-6",
            compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12 md:gap-8",
          )}
        >
          <div className={cn(compact ? "" : "md:col-span-6", photoRight ? "md:order-2" : "")}>
            <figure className="overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]">
              {splitPhoto ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={splitPhoto.data_url}
                    alt={splitPhoto.alt || block.title || "Foto cerita"}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover"
                  />
                  {splitPhoto.caption ? (
                    <figcaption className="border-t border-[var(--pf-border)] bg-[var(--pf-surface-elevated)] px-4 py-2.5 font-mono text-[11px] text-[var(--pf-ink-muted)]">
                      {splitPhoto.caption}
                    </figcaption>
                  ) : null}
                </>
              ) : (
                <div className="pf-editorial-dots flex aspect-[4/3] flex-col items-center justify-center gap-2 p-6 text-center text-[var(--pf-ink-soft)]">
                  <ImageIcon className="size-6 text-[var(--pf-accent)]" aria-hidden="true" />
                  <span className="font-mono text-xs">Unggah 1 foto di panel Susunan & Foto</span>
                </div>
              )}
            </figure>
          </div>

          <div
            className={cn(
              "flex flex-col gap-3",
              compact ? "" : "md:col-span-6",
              photoRight ? "md:order-1" : "",
            )}
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
              {sectionNumber} / {block.eyebrow || "Cerita"}
            </p>
            {block.title ? (
              <h2
                className={cn(
                  "leading-tight text-[var(--pf-ink)]",
                  compact ? "text-2xl" : "text-3xl",
                  !isSerifFont && "font-bold tracking-tight",
                )}
                style={{ fontFamily: "var(--pf-font-display)" }}
              >
                {block.title}
              </h2>
            ) : null}
            {block.body ? (
              <p className="max-w-[54ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
                {block.body}
              </p>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  if (block.kind === "achievements") {
    const items = block.achievements ?? [];
    return (
      <section
        id={`pf-block-${block.id}`}
        data-pf-section={`block:${block.id}`}
        aria-label={sectionLabel}
        className="border-t border-[var(--pf-border-strong)] pt-10"
      >
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
              {sectionNumber} / {block.eyebrow || "Prestasi & Sertifikat"}
            </p>
            <h2
              className={cn(
                "mt-1 leading-tight text-[var(--pf-ink)]",
                compact ? "text-2xl" : "text-3xl",
                !isSerifFont && "font-bold tracking-tight",
              )}
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              {block.title || "Sertifikat & Penghargaan"}
            </h2>
          </div>
          {items.length > 0 ? (
            <span className="font-mono text-xs text-[var(--pf-ink-soft)]">
              {String(items.length).padStart(2, "0")} pencapaian
            </span>
          ) : null}
        </div>

        {block.body ? (
          <p className="mb-5 max-w-[65ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
            {block.body}
          </p>
        ) : null}

        {items.length === 0 ? (
          <div className="rounded-[var(--pf-radius-card)] border border-dashed border-[var(--pf-border-strong)] bg-[var(--pf-surface)] p-5 text-sm text-[var(--pf-ink-muted)]">
            Tambahkan sertifikat pelatihan, beasiswa, atau prestasi lomba di panel Susunan & Foto.
          </div>
        ) : (
          <div
            className={cn(
              "grid gap-4",
              compact || items.length === 1 ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2",
            )}
          >
            {items.map((item) => (
              <article
                key={item.id}
                className="pf-avoid-break flex flex-col justify-between overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)]"
              >
                {item.image_data_url ? (
                  <div className="aspect-[16/10] w-full overflow-hidden border-b border-[var(--pf-border)] bg-[var(--pf-surface)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.image_data_url}
                      alt={`Sertifikat ${item.title}`}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : null}

                <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--pf-accent)]">
                        <Award className="size-3.5" aria-hidden="true" />
                        <span>{item.issuer || "Penghargaan"}</span>
                      </span>
                      {item.year ? (
                        <span className="font-mono text-[11px] text-[var(--pf-ink-soft)]">
                          {item.year}
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-2 text-sm font-semibold leading-snug text-[var(--pf-ink)]">
                      {item.title}
                    </h3>
                  </div>

                  {item.credential_url ? (
                    <div className="pt-1">
                      <a
                        href={item.credential_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--pf-accent)] hover:underline"
                      >
                        <span>Lihat bukti sertifikat</span>
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }

  // Default: "photo-grid" (1-3 responsive captioned photos with zero orphan columns)
  const photoCount = block.images.length;
  const gridColsClass =
    compact || photoCount <= 1
      ? "grid-cols-1"
      : photoCount === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-3";

  return (
    <section
      id={`pf-block-${block.id}`}
      data-pf-section={`block:${block.id}`}
      aria-label={sectionLabel}
      className="border-t border-[var(--pf-border-strong)] pt-10"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--pf-accent)]">
            {sectionNumber} / {block.eyebrow || "Galeri Foto"}
          </p>
          {block.title ? (
            <h2
              className={cn(
                "mt-1 leading-tight text-[var(--pf-ink)]",
                compact ? "text-2xl" : "text-3xl",
                !isSerifFont && "font-bold tracking-tight",
              )}
              style={{ fontFamily: "var(--pf-font-display)" }}
            >
              {block.title}
            </h2>
          ) : null}
        </div>
        {photoCount > 0 ? (
          <span className="font-mono text-xs text-[var(--pf-ink-soft)]">
            {String(photoCount).padStart(2, "0")} foto
          </span>
        ) : null}
      </div>

      {block.body ? (
        <p className="mb-5 max-w-[65ch] text-sm leading-relaxed text-[var(--pf-ink-muted)]">
          {block.body}
        </p>
      ) : null}

      {photoCount === 0 ? (
        <div className="pf-editorial-dots flex flex-col items-center justify-center gap-2 rounded-[var(--pf-radius-card)] border border-dashed border-[var(--pf-border-strong)] bg-[var(--pf-surface)] px-5 py-10 text-center text-[var(--pf-ink-soft)]">
          <ImageIcon className="size-6 text-[var(--pf-accent)]" aria-hidden="true" />
          <p className="text-xs font-medium text-[var(--pf-ink-muted)]">
            Unggah 1 sampai 3 foto di tab Susunan & Foto untuk mengisi galeri ini.
          </p>
        </div>
      ) : (
        <div className={cn("grid gap-4", gridColsClass)}>
          {block.images.map((img) => (
            <figure
              key={img.id}
              className="pf-avoid-break overflow-hidden rounded-[var(--pf-radius-card)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-elevated)]"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--pf-surface)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.data_url}
                  alt={img.alt || block.title || "Foto galeri"}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </div>
              {img.caption ? (
                <figcaption className="border-t border-[var(--pf-border)] px-3.5 py-2.5 text-xs text-[var(--pf-ink-muted)]">
                  {img.caption}
                </figcaption>
              ) : null}
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}

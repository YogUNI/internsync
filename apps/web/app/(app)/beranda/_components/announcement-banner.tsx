"use client";

import { AlertTriangle, ArrowRight, ExternalLink, Megaphone, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { cn } from "@/lib/utils";

const DISMISSED_KEY = "internsync_dismissed_announcements_v1";

export type PublicAnnouncement = {
  id: string;
  title: string;
  body: string;
  tone: string;
  cta_label: string | null;
  cta_href: string | null;
};

function readDismissed(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

function isSafeInternalHref(href: string | null): href is string {
  if (
    !href ||
    !href.startsWith("/") ||
    href.startsWith("//") ||
    href.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(href)
  ) {
    return false;
  }
  try {
    return new URL(href, "http://internsync.local").origin === "http://internsync.local";
  } catch {
    return false;
  }
}

function isSafeExternalHref(href: string | null): href is string {
  if (!href) return false;
  try {
    const parsed = new URL(href);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function AnnouncementBanner({
  items,
}: {
  items: PublicAnnouncement[];
}) {
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed());

  const visible = items.filter((item) => !dismissed.includes(item.id));
  if (visible.length === 0) return null;

  function handleDismiss(id: string) {
    setDismissed((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id].slice(-20);
      try {
        window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }

  return (
    <div
      data-testid="beranda-announcement-list"
      className="flex flex-col gap-2.5"
      aria-label="Pengumuman INTERNSYNC"
    >
      {visible.map((item) => {
        const isWarn = item.tone === "warn";
        const Icon = isWarn ? AlertTriangle : Megaphone;
        const internalHref = isSafeInternalHref(item.cta_href)
          ? item.cta_href
          : null;
        const externalHref =
          !internalHref && isSafeExternalHref(item.cta_href)
            ? item.cta_href
            : null;
        const ctaLabel = item.cta_label?.trim() || "Lihat detail";

        return (
          <aside
            key={item.id}
            data-testid="beranda-announcement-banner"
            className={cn(
              "flex flex-col gap-3 rounded-2xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5",
              isWarn
                ? "border-warn/35 bg-warn-bg/75 text-navy"
                : "border-line-strong bg-cloud/70 text-navy",
            )}
          >
            <div className="flex min-w-0 items-start gap-3">
              <span
                className={cn(
                  "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl",
                  isWarn
                    ? "bg-warn text-white"
                    : "bg-action text-white",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-head text-sm font-bold text-navy">
                  {item.title}
                </p>
                <p className="mt-0.5 font-body text-xs leading-relaxed text-ink-muted">
                  {item.body}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
              {internalHref ? (
                <Link
                  href={internalHref}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-navy px-3.5 font-body text-xs font-semibold text-white transition-colors hover:bg-navy-2"
                >
                  <span>{ctaLabel}</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              ) : externalHref ? (
                <a
                  href={externalHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-navy px-3.5 font-body text-xs font-semibold text-white transition-colors hover:bg-navy-2"
                >
                  <span>{ctaLabel}</span>
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              ) : null}

              <button
                type="button"
                aria-label={`Tutup pengumuman ${item.title}`}
                onClick={() => handleDismiss(item.id)}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-white/75 hover:text-navy"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </aside>
        );
      })}
    </div>
  );
}

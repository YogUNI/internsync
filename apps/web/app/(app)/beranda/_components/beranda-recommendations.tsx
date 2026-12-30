"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Compass,
  ExternalLink,
  FileSearch,
  MapPin,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchOpportunities,
  type OpportunityItem,
} from "@/lib/api/opportunities";
import { useAccessToken } from "@/lib/auth/use-access-token";
import {
  matchBadgeMeta,
  safeOpportunityUrl,
  saveBedahPrefill,
  workModeLabel,
} from "@/lib/opportunities/format";
import { cn } from "@/lib/utils";

export function BerandaRecommendations() {
  const router = useRouter();
  const { token, ready } = useAccessToken();

  const query = useQuery({
    queryKey: ["beranda-opportunities-top3", Boolean(token)],
    queryFn: ({ signal }) =>
      fetchOpportunities({ limit: 3, include_live: false }, token, signal),
    enabled: ready,
    staleTime: 120_000,
    retry: 0,
  });

  function handleBedah(item: OpportunityItem) {
    saveBedahPrefill(item);
    triggerRouteTransition();
    router.push("/bedah");
  }

  if (!ready || query.isLoading) {
    return (
      <section
        aria-label="Rekomendasi magang cocok profilmu"
        className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-5"
      >
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
      </section>
    );
  }

  const items = query.data?.items ?? [];
  if (query.error || items.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Rekomendasi magang cocok profilmu"
      data-testid="beranda-recommendations"
      className="flex flex-col gap-3.5 rounded-[20px] border border-line bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="size-4 shrink-0 text-action" aria-hidden="true" />
          <div>
            <h2 className="font-head text-base font-bold text-navy">
              {query.data?.profile_applied
                ? "3 Rekomendasi Cocok Profilmu"
                : "Peluang Magang Pilihan"}
            </h2>
          </div>
        </div>

        <Link
          href="/lowongan"
          className="inline-flex min-h-11 items-center gap-1 rounded-pill px-3 font-body text-xs font-semibold text-action transition-colors hover:bg-cloud"
        >
          Lihat semua ({query.data?.total ?? items.length})
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {items.map((item) => {
          const badge = item.match ? matchBadgeMeta(item.match) : null;
          const safeUrl = safeOpportunityUrl(item.source_url);
          return (
            <article
              key={item.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-cloud/25 p-3.5 transition-colors hover:border-line-strong hover:bg-cloud/45"
            >
              <div className="flex flex-col gap-1.5">
                {badge ? (
                  <span
                    className={cn(
                      "w-fit rounded-pill px-2.5 py-0.5 font-mono text-xs font-semibold",
                      badge.className,
                    )}
                  >
                    {badge.label}
                  </span>
                ) : (
                  <span className="font-mono text-xs text-ink-muted">
                    {item.source_platform}
                  </span>
                )}
                <h3 className="line-clamp-2 font-head text-sm font-bold text-navy">
                  {item.title}
                </h3>
                <p className="truncate font-body text-xs font-medium text-ink-muted">
                  {item.company}
                </p>
                <p className="inline-flex items-center gap-1 font-body text-xs text-ink-muted">
                  <MapPin className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {item.location} · {workModeLabel(item.work_mode)}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-t border-line/80 pt-2.5">
                <button
                  type="button"
                  onClick={() => handleBedah(item)}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-pill bg-action px-3 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover"
                >
                  <FileSearch className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Bedah</span>
                </button>
                {safeUrl ? (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Buka sumber resmi ${item.title}`}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-pill border border-line bg-white text-navy transition-colors hover:bg-cloud"
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

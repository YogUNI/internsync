import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { PortfolioRenderer } from "@/components/portfolio/portfolio-renderer";
import { Skeleton } from "@/components/ui/skeleton";
import {
  buildPortfolioMetadata,
  loadPublishedPortfolioBySlug,
} from "@/lib/portfolio/public-loader";

import { PublicPortfolioToolbar } from "./_components/public-portfolio-toolbar";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const portfolio = await loadPublishedPortfolioBySlug(slug);
  return buildPortfolioMetadata(portfolio);
}

async function PublicPortfolioContent({ params }: PageProps) {
  await connection();
  const { slug } = await params;
  const portfolio = await loadPublishedPortfolioBySlug(slug);

  if (!portfolio) {
    notFound();
  }

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <PublicPortfolioToolbar
        portfolio={{ slug: portfolio.slug, display_name: portfolio.display_name }}
      />
      <main className="flex-1">
        <PortfolioRenderer portfolio={portfolio} showInternsyncBadge />
      </main>
    </div>
  );
}

export default function PublicPortfolioPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <div
          className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 p-6 sm:p-10"
          aria-busy="true"
          aria-label="Memuat portofolio"
        >
          <Skeleton className="h-12 w-48 rounded-pill" />
          <Skeleton className="h-72 w-full rounded-[24px]" />
          <div className="grid gap-6 md:grid-cols-2">
            <Skeleton className="h-64 w-full rounded-[20px]" />
            <Skeleton className="h-64 w-full rounded-[20px]" />
          </div>
        </div>
      }
    >
      <PublicPortfolioContent params={params} />
    </Suspense>
  );
}

/**
 * Public cookie-free Supabase loader and OpenGraph metadata builder for `/p/[slug]`
 * (ADR 0017 / G3.3).
 *
 * Uses an anonymous (cookie-free) Supabase client so `/p/[slug]` strictly obeys
 * the public `anon` RLS policy (`is_published = true`) even if the owner happens
 * to be signed in on the same browser.
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Metadata } from "next";

import { supabaseEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

import { sanitizePublicPortfolio, type PublicPortfolioView } from "./auto-fill";
import { parsePortfolioRow, validatePortfolioSlug } from "./schema";

export async function loadPublishedPortfolioBySlug(
  rawSlug: string,
): Promise<PublicPortfolioView | null> {
  const checked = validatePortfolioSlug(rawSlug);
  if (!checked.valid) {
    return null;
  }

  const env = supabaseEnv();
  if (!env) {
    return null;
  }

  try {
    const supabase = createSupabaseClient<Database>(env.url, env.key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data, error } = await supabase.rpc(
      "get_published_portfolio_by_slug",
      { p_slug: checked.slug },
    );

    if (error || !data || typeof data !== "object" || Array.isArray(data)) {
      return null;
    }

    const row = data as Record<string, unknown>;
    if (row.is_published !== true) {
      return null;
    }

    const parsed = parsePortfolioRow(row);
    return sanitizePublicPortfolio(parsed);
  } catch {
    return null;
  }
}

export function buildPortfolioMetadata(
  portfolio: PublicPortfolioView | null,
): Metadata {
  if (!portfolio) {
    return {
      title: "Portofolio tidak ditemukan | INTERNSYNC",
      description:
        "Halaman portofolio ini belum dipublikasikan atau tautannya sudah berubah.",
      robots: { index: false, follow: false },
    };
  }

  const programSuffix = portfolio.education.program_name
    ? ` · ${portfolio.education.program_name}`
    : "";
  const title = `${portfolio.display_name} | Portofolio INTERNSYNC`;
  const rawDescription =
    portfolio.headline ||
    portfolio.bio ||
    `Portofolio magang ${portfolio.display_name}${programSuffix} yang disusun melalui INTERNSYNC.`;
  const description = rawDescription.slice(0, 160);

  return {
    title,
    description,
    openGraph: {
      type: "profile",
      locale: "id_ID",
      siteName: "INTERNSYNC",
      title,
      description,
      url: `/p/${portfolio.slug}`,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    robots: { index: true, follow: true },
  };
}

"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseEnv } from "@/lib/env";

import type { Database } from "./database.types";

let browserClient: SupabaseClient<Database> | undefined;

/**
 * Supabase client for Client Components. Keeps one instance per tab so realtime
 * and auth listeners are not duplicated.
 */
export function createClient(): SupabaseClient<Database> {
  if (browserClient) {
    return browserClient;
  }

  const env = supabaseEnv();
  if (!env) {
    throw new Error(
      "Supabase env belum diisi: set NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di apps/web/.env.local",
    );
  }

  browserClient = createBrowserClient<Database>(env.url, env.key);
  return browserClient;
}
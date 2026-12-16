export type SupabaseEnv = {
  url: string;
  key: string;
};

/**
 * Read the public Supabase env vars. Returns null when they are not configured
 * (for example a CI build that does not need a live Supabase).
 */
export function supabaseEnv(): SupabaseEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return null;
  }
  return { url, key };
}
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * Server-side guard for routes that need an account. Defers to request time so
 * `next build` never needs a live Supabase.
 */
export async function requireUser(nextPath: string) {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/masuk?next=${encodeURIComponent(nextPath)}`);
  }

  return user;
}
import { NextResponse, type NextRequest } from "next/server";

import { safeNextPath } from "@/lib/auth/next-path";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const rawNext = url.searchParams.get("next");
  const next = safeNextPath(rawNext, "/beranda");

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Send brand-new users without an explicit non-beranda destination straight to /mulai onboarding.
      const shouldCheckOnboarding = !rawNext || next === "/beranda";
      if (shouldCheckOnboarding && data.user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("user_id")
          .eq("user_id", data.user.id)
          .maybeSingle();
        if (!profile) {
          return NextResponse.redirect(new URL("/mulai", url.origin));
        }
      }
      return NextResponse.redirect(new URL(next, url.origin));
    }
  }

  return NextResponse.redirect(
    new URL("/masuk?error=link_tidak_valid", url.origin),
  );
}

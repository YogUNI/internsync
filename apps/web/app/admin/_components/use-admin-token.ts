"use client";

import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";

export function useAdminToken(): { token: string | null; ready: boolean } {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setToken(data.session?.access_token ?? null);
        setReady(true);
      })
      .catch(() => {
        if (!active) return;
        setToken(null);
        setReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setToken(session?.access_token ?? null);
      setReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return { token, ready };
}

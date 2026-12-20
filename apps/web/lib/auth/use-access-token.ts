"use client";

import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";

export type SessionToken = {
  token: string | null;
  ready: boolean;
};

/** Supabase access token for client-side API calls; never throws on missing env. */
export function useAccessToken(): SessionToken {
  const [state, setState] = useState<SessionToken>({ token: null, ready: false });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const supabase = createClient();
        const { data } = await supabase.auth.getSession();
        if (!cancelled) {
          setState({ token: data.session?.access_token ?? null, ready: true });
        }
        const { data: listener } = supabase.auth.onAuthStateChange(
          (_event, session) => {
            if (!cancelled) {
              setState({ token: session?.access_token ?? null, ready: true });
            }
          },
        );
        return () => listener.subscription.unsubscribe();
      } catch {
        if (!cancelled) setState({ token: null, ready: true });
        return undefined;
      }
    }

    const cleanup = load();
    return () => {
      cancelled = true;
      void cleanup.then((unsubscribe) => unsubscribe?.());
    };
  }, []);

  return state;
}
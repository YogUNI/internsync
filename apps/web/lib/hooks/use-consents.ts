"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import {
  latestConsents,
  type ConsentPurpose,
  type ConsentRow,
} from "@/lib/consents";
import { createClient } from "@/lib/supabase/client";

export const NO_CONSENTS: Record<ConsentPurpose, boolean> = {
  reminders: false,
  store_posting_text: false,
  store_practice_transcript: false,
};

export type ConsentsState = {
  consents: Record<ConsentPurpose, boolean>;
  /** True until the newest rows are known; gates default to off meanwhile. */
  loading: boolean;
};

/**
 * Latest consent per purpose for the signed-in user (docs/10 6.1).
 * Defaults to everything off: a gate never opens while the answer is unknown.
 */
export function useConsents(enabled: boolean): ConsentsState {
  const client = useMemo(() => {
    try {
      return createClient();
    } catch {
      return null;
    }
  }, []);

  const query = useQuery({
    queryKey: ["consents", "latest"],
    enabled: enabled && client !== null,
    retry: false,
    queryFn: async (): Promise<ConsentRow[]> => {
      if (!client) return [];
      const { data, error } = await client
        .from("consents")
        .select("purpose, granted, created_at")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  return {
    consents: query.data ? latestConsents(query.data) : NO_CONSENTS,
    loading: enabled && client !== null && query.isLoading,
  };
}
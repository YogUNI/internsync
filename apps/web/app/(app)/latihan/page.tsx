import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import type {
  PracticeScenario,
  PracticeStyle,
  PracticeSummary,
} from "@/lib/api/practice";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

import {
  PracticeRoomClient,
  type PostingOption,
  type PracticeHistoryItem,
} from "./_components/practice-room-client";

type SessionRow = {
  id: string;
  scenario: string;
  style: string;
  started_at: string;
  ended_at: string | null;
  posting_id: string | null;
  summary: unknown;
  postings: { title: string | null; company: string | null } | null;
};

type LatihanSearchParams = Promise<{ posting?: string | string[] }>;

async function LatihanContent({
  searchParams,
}: {
  searchParams: LatihanSearchParams;
}) {
  await requireUser("/latihan");

  const resolvedParams = await searchParams;
  const rawPosting = Array.isArray(resolvedParams.posting)
    ? resolvedParams.posting[0]
    : resolvedParams.posting;
  const requestedPostingId =
    typeof rawPosting === "string" ? rawPosting.trim() : "";

  let postings: PostingOption[] = [];
  let history: PracticeHistoryItem[] = [];
  let initialPostingId = "";

  try {
    const supabase = await createClient();
    const [{ data: postingRows }, { data: sessionRows }] = await Promise.all([
      supabase
        .from("postings")
        .select("id, title, company")
        .order("confirmed_at", { ascending: false })
        .limit(12),
      supabase
        .from("practice_sessions")
        .select(
          "id, scenario, style, started_at, ended_at, posting_id, summary, postings(title, company)",
        )
        .not("ended_at", "is", null)
        .order("started_at", { ascending: false })
        .limit(10),
    ]);

    if (Array.isArray(postingRows)) {
      postings = postingRows.map((row) => ({
        id: String(row.id),
        title: row.title ?? null,
        company: row.company ?? null,
      }));
    }

    if (requestedPostingId) {
      const existing = postings.find((item) => item.id === requestedPostingId);
      if (existing) {
        initialPostingId = existing.id;
      } else {
        const { data: linkedPosting } = await supabase
          .from("postings")
          .select("id, title, company")
          .eq("id", requestedPostingId)
          .maybeSingle();
        if (linkedPosting) {
          const item: PostingOption = {
            id: String(linkedPosting.id),
            title: linkedPosting.title ?? null,
            company: linkedPosting.company ?? null,
          };
          postings = [item, ...postings];
          initialPostingId = item.id;
        }
      }
    }

    if (Array.isArray(sessionRows)) {
      history = (sessionRows as unknown as SessionRow[])
        .filter((row) => row.summary && typeof row.summary === "object")
        .map((row) => ({
          id: String(row.id),
          scenario: (row.scenario === "presentasi" || row.scenario === "sidang"
            ? "presentasi"
            : "wawancara") as PracticeScenario,
          style: row.style as PracticeStyle,
          startedAt: String(row.started_at),
          endedAt: row.ended_at ? String(row.ended_at) : null,
          postingId: row.posting_id ? String(row.posting_id) : null,
          postingTitle: row.postings?.title ?? null,
          postingCompany: row.postings?.company ?? null,
          summary: row.summary as unknown as PracticeSummary,
        }));
    }
  } catch {
    postings = [];
    history = [];
    initialPostingId = "";
  }

  return (
    <PracticeRoomClient
      postings={postings}
      history={history}
      initialPostingId={initialPostingId}
    />
  );
}

export default function LatihanPage({
  searchParams,
}: {
  searchParams: LatihanSearchParams;
}) {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-busy="true"
          aria-label="Memuat ruang latihan"
          className="flex flex-col gap-5"
        >
          <Skeleton className="h-40 w-full rounded-[32px]" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-36 w-full rounded-[24px]" />
            <Skeleton className="h-36 w-full rounded-[24px]" />
          </div>
        </div>
      }
    >
      <LatihanContent searchParams={searchParams} />
    </Suspense>
  );
}

import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

import {
  PracticeRoomClient,
  type PostingOption,
  type PracticeHistoryItem,
} from "./_components/practice-room-client";
import type { PracticeScenario, PracticeStyle, PracticeSummary } from "@/lib/api/practice";

async function LatihanContent() {
  await requireUser("/latihan");

  let postings: PostingOption[] = [];
  let history: PracticeHistoryItem[] = [];
  try {
    const supabase = await createClient();
    const [{ data: postingRows }, { data: sessionRows }] = await Promise.all([
      supabase
        .from("postings")
        .select("id, title, company")
        .order("confirmed_at", { ascending: false })
        .limit(10),
      supabase
        .from("practice_sessions")
        .select("id, scenario, style, started_at, ended_at, summary")
        .not("ended_at", "is", null)
        .order("started_at", { ascending: false })
        .limit(5),
    ]);
    if (Array.isArray(postingRows)) {
      postings = postingRows.map((row) => ({
        id: String(row.id),
        title: row.title ?? null,
        company: row.company ?? null,
      }));
    }
    if (Array.isArray(sessionRows)) {
      history = sessionRows
        .filter((row) => row.summary && typeof row.summary === "object")
        .map((row) => ({
          id: String(row.id),
          scenario: row.scenario as PracticeScenario,
          style: row.style as PracticeStyle,
          startedAt: String(row.started_at),
          summary: row.summary as unknown as PracticeSummary,
        }));
    }
  } catch {
    postings = [];
    history = [];
  }

  return <PracticeRoomClient postings={postings} history={history} />;
}

export default function LatihanPage() {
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
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-36 w-full rounded-[24px]" />
            <Skeleton className="h-36 w-full rounded-[24px]" />
            <Skeleton className="h-36 w-full rounded-[24px]" />
          </div>
        </div>
      }
    >
      <LatihanContent />
    </Suspense>
  );
}

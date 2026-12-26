import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

import {
  PracticeRoomClient,
  type PostingOption,
} from "./_components/practice-room-client";

async function LatihanContent() {
  await requireUser("/latihan");

  let postings: PostingOption[] = [];
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("postings")
      .select("id, title, company")
      .order("confirmed_at", { ascending: false })
      .limit(10);
    if (Array.isArray(data)) {
      postings = data.map((row) => ({
        id: String(row.id),
        title: row.title ?? null,
        company: row.company ?? null,
      }));
    }
  } catch {
    postings = [];
  }

  return <PracticeRoomClient postings={postings} />;
}

export default function LatihanPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-5">
          <Skeleton className="h-36 w-full rounded-lg" />
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-36 w-full rounded-lg" />
            <Skeleton className="h-36 w-full rounded-lg" />
            <Skeleton className="h-36 w-full rounded-lg" />
          </div>
        </div>
      }
    >
      <LatihanContent />
    </Suspense>
  );
}

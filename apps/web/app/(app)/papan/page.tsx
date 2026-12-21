import { Suspense } from "react";

import type { BoardCard } from "@/components/domain/application-card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ApplicationStatus } from "@/lib/applications/status";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

import { PapanClient } from "./papan-client";

type Row = {
  id: string;
  status: string;
  deadline: string | null;
  posting_id: string;
  postings: { title: string; company: string | null; deadline: string | null } | null;
  tasks: { status: string }[] | null;
};

function toCard(row: Row): BoardCard {
  const tasks = row.tasks ?? [];
  return {
    id: row.id,
    postingId: row.posting_id,
    title: row.postings?.title ?? "Lowongan",
    company: row.postings?.company ?? null,
    deadline: row.deadline ?? row.postings?.deadline ?? null,
    status: row.status as ApplicationStatus,
    done: tasks.filter((task) => task.status === "done").length,
    total: tasks.length,
  };
}

async function PapanContent() {
  await requireUser("/papan");
  const supabase = await createClient();
  const { data } = await supabase
    .from("applications")
    .select(
      "id, status, deadline, posting_id, postings(title, company, deadline), tasks(status)",
    )
    .order("updated_at", { ascending: false });

  const cards = ((data ?? []) as unknown as Row[]).map(toCard);
  return <PapanClient initial={cards} />;
}

export default function PapanPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-3">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-48 w-full" />
        </div>
      }
    >
      <PapanContent />
    </Suspense>
  );
}
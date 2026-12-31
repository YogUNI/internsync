import { Suspense } from "react";

import type { BoardCard } from "@/components/domain/application-card";
import {
  extractEligibilityCompareMeta,
  extractPostingCompareMeta,
  type EligibilityCompareMeta,
} from "@/lib/applications/compare";
import type { ApplicationStatus } from "@/lib/applications/status";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

import { PapanSkeleton } from "./_components/papan-skeleton";
import { PapanClient } from "./papan-client";

type Row = {
  id: string;
  status: string;
  deadline: string | null;
  notes: string | null;
  posting_id: string;
  postings: {
    title: string;
    company: string | null;
    deadline: string | null;
    requirements: unknown;
    extraction_id: string | null;
  } | null;
  tasks: { status: string }[] | null;
};

type EligibilityRow = {
  posting_id: string;
  result: unknown;
};

function toCard(
  row: Row,
  eligibilityByPosting: Map<string, EligibilityCompareMeta>,
): BoardCard {
  const tasks = row.tasks ?? [];
  const postingMeta = extractPostingCompareMeta(row.postings?.requirements);
  const eligibility = eligibilityByPosting.get(row.posting_id);
  return {
    id: row.id,
    postingId: row.posting_id,
    extractionId: row.postings?.extraction_id ?? null,
    title: row.postings?.title ?? "Lowongan",
    company: row.postings?.company ?? null,
    deadline: row.deadline ?? row.postings?.deadline ?? null,
    notes: row.notes ?? null,
    workMode: postingMeta.workMode,
    durationMonths: postingMeta.durationMonths,
    location: postingMeta.location,
    eligibilityOverall: eligibility?.eligibilityOverall ?? null,
    skillScore: eligibility?.skillScore ?? null,
    hasSkillCriteria: eligibility?.hasSkillCriteria ?? false,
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
      "id, status, deadline, notes, posting_id, postings(title, company, deadline, requirements, extraction_id), tasks(status)",
    )
    .order("updated_at", { ascending: false });

  const rows = (data ?? []) as unknown as Row[];
  const postingIds = Array.from(new Set(rows.map((row) => row.posting_id)));
  const eligibilityByPosting = new Map<string, EligibilityCompareMeta>();

  if (postingIds.length > 0) {
    const { data: runs } = await supabase
      .from("eligibility_runs")
      .select("posting_id, result, created_at")
      .in("posting_id", postingIds)
      .order("created_at", { ascending: false });

    for (const run of (runs ?? []) as unknown as EligibilityRow[]) {
      if (!eligibilityByPosting.has(run.posting_id)) {
        eligibilityByPosting.set(
          run.posting_id,
          extractEligibilityCompareMeta(run.result),
        );
      }
    }
  }

  const cards = rows.map((row) => toCard(row, eligibilityByPosting));
  return <PapanClient initial={cards} />;
}

export default function PapanPage() {
  return (
    <Suspense fallback={<PapanSkeleton />}>
      <PapanContent />
    </Suspense>
  );
}

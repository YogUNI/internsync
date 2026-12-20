import { Suspense } from "react";
import { connection } from "next/server";

import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/require-user";

import { EligibilityClient } from "./eligibility-client";

async function KelayakanContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // Runs at request time: it needs the visitor's session token.
  await connection();
  await requireUser(`/kelayakan/${id}`);
  return <EligibilityClient postingId={id} />;
}

export default function KelayakanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      }
    >
      <KelayakanContent params={params} />
    </Suspense>
  );
}
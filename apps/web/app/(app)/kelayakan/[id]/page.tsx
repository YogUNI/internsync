import { Suspense } from "react";
import { connection } from "next/server";

import { requireUser } from "@/lib/auth/require-user";

import { EligibilitySkeleton } from "./_components/eligibility-skeleton";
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
    <Suspense fallback={<EligibilitySkeleton />}>
      <KelayakanContent params={params} />
    </Suspense>
  );
}

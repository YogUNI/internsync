import { Suspense } from "react";
import { connection } from "next/server";

import { requireUser } from "@/lib/auth/require-user";

import { PetaSkeleton } from "./_components/peta-skeleton";
import { PetaClient } from "./peta-client";

async function PetaContent({
  params,
}: {
  params: Promise<{ postingId: string }>;
}) {
  await connection();
  const { postingId } = await params;
  await requireUser(`/peta/${postingId}`);

  return <PetaClient postingId={postingId} />;
}

export default function PetaPage({
  params,
}: {
  params: Promise<{ postingId: string }>;
}) {
  return (
    <Suspense fallback={<PetaSkeleton />}>
      <PetaContent params={params} />
    </Suspense>
  );
}

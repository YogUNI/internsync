import { Suspense } from "react";
import { connection } from "next/server";

import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/require-user";

import { PetaClient } from "./peta-client";

async function PetaContent({ params }: { params: Promise<{ postingId: string }> }) {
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
    <Suspense
      fallback={
        <div className="flex flex-col gap-3">
          <Skeleton className="h-8 w-60" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      }
    >
      <PetaContent params={params} />
    </Suspense>
  );
}
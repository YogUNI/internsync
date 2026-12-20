import { Suspense } from "react";
import { connection } from "next/server";

import { Skeleton } from "@/components/ui/skeleton";

import HasilClient from "./hasil-client";

async function HasilContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The sheet needs the user's session and this tab's pasted text.
  await connection();
  return <HasilClient id={id} />;
}

export default function HasilPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-3">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 w-full" />
        </div>
      }
    >
      <HasilContent params={params} />
    </Suspense>
  );
}
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/require-user";

import { LatihanPreview } from "./_components/latihan-preview";

async function LatihanContent() {
  await requireUser("/latihan");
  return <LatihanPreview />;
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

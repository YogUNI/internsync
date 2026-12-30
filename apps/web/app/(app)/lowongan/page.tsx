import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import { LowonganClient } from "./_components/lowongan-client";

export default function LowonganPage() {
  return (
    <Suspense
      fallback={
        <div
          className="flex flex-col gap-6"
          aria-busy="true"
          aria-label="Memuat halaman Eksplor Magang"
        >
          <Skeleton className="h-44 w-full rounded-[24px]" />
          <Skeleton className="h-28 w-full rounded-[20px]" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-56 w-full rounded-[20px]" />
            <Skeleton className="h-56 w-full rounded-[20px]" />
          </div>
        </div>
      }
    >
      <LowonganClient />
    </Suspense>
  );
}

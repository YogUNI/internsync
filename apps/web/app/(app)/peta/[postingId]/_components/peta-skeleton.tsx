import { Skeleton } from "@/components/ui/skeleton";

export function PetaSkeleton() {
  return (
    <div
      className="flex flex-col gap-5"
      aria-busy="true"
      aria-label="Menyusun peta persiapan"
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="hidden h-6 w-72 sm:block" />
      </div>

      <div className="rounded-lg bg-navy/10 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-5 w-44" />
          </div>
          <Skeleton className="h-24 w-64 rounded-md" />
        </div>
      </div>

      <Skeleton className="h-28 w-full rounded-lg" />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Skeleton className="h-80 w-full rounded-lg" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-48 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}

import { Skeleton } from "@/components/ui/skeleton";

export function PapanSkeleton() {
  return (
    <div
      role="status"
      className="flex flex-col gap-5"
      aria-busy="true"
      aria-label="Memuat papan lamaran"
    >
      <div className="rounded-[28px] bg-navy/10 p-6 sm:rounded-[32px] sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2.5">
            <Skeleton className="h-4 w-40 rounded-pill" />
            <Skeleton className="h-9 w-56 rounded-xl" />
            <Skeleton className="h-5 w-72 rounded-lg" />
          </div>
          <Skeleton className="h-28 w-76 rounded-2xl" />
        </div>
      </div>

      <Skeleton className="h-14 w-full rounded-pill" />

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-64 w-full rounded-[22px]" />
        ))}
      </div>
    </div>
  );
}

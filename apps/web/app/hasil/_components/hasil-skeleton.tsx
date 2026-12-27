import { Skeleton } from "@/components/ui/skeleton";

export function HasilSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat lembar bedah"
      className="flex flex-col gap-5"
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-9 w-40 rounded-pill" />
        <Skeleton className="hidden h-10 w-80 rounded-pill sm:block" />
      </div>

      <div className="rounded-[28px] bg-navy/10 p-6 sm:rounded-[32px] sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2.5">
            <Skeleton className="h-4 w-48 rounded-pill" />
            <Skeleton className="h-10 w-72 rounded-xl" />
            <Skeleton className="h-5 w-48 rounded-lg" />
          </div>
          <Skeleton className="h-24 w-72 rounded-2xl" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[44%_56%]">
        <Skeleton className="h-96 w-full rounded-[24px]" />
        <div className="flex flex-col gap-3.5">
          <Skeleton className="h-12 w-full rounded-pill" />
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

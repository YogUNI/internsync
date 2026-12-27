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
        <Skeleton className="h-6 w-36" />
        <Skeleton className="hidden h-6 w-72 sm:block" />
      </div>

      <div className="rounded-lg bg-navy/10 p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-5 w-44" />
          </div>
          <Skeleton className="h-20 w-56 rounded-md" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[44%_56%]">
        <Skeleton className="h-80 w-full rounded-lg" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-11 w-full rounded-md" />
          <Skeleton className="h-32 w-full rounded-md" />
          <Skeleton className="h-32 w-full rounded-md" />
          <Skeleton className="h-24 w-full rounded-md" />
        </div>
      </div>
    </div>
  );
}

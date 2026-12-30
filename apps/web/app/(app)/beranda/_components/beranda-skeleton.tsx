import { Skeleton } from "@/components/ui/skeleton";

export function BerandaSkeleton() {
  return (
    <div
      className="flex flex-col gap-6"
      aria-busy="true"
      aria-label="Memuat beranda"
    >
      <div className="flex flex-col gap-3 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-11 w-28 rounded-pill" />
          <Skeleton className="h-11 w-28 rounded-pill" />
          <Skeleton className="h-11 w-28 rounded-pill" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Skeleton className="h-32 w-full rounded-[18px]" />
        <Skeleton className="h-32 w-full rounded-[18px]" />
        <Skeleton className="h-32 w-full rounded-[18px]" />
        <Skeleton className="h-32 w-full rounded-[18px]" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
        <div className="flex flex-col gap-5">
          <Skeleton className="h-52 w-full rounded-[20px]" />
          <Skeleton className="h-44 w-full rounded-[20px]" />
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-44 w-full rounded-[20px]" />
          <Skeleton className="h-52 w-full rounded-[20px]" />
        </div>
      </div>
    </div>
  );
}

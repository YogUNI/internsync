import { Skeleton } from "@/components/ui/skeleton";

export function AkunSkeleton() {
  return (
    <div
      role="status"
      className="flex flex-col gap-6"
      aria-busy="true"
      aria-label="Memuat halaman akun"
    >
      <div className="rounded-[28px] bg-navy/10 p-6 sm:rounded-[32px] sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Skeleton className="size-16 rounded-full" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-40 rounded-pill" />
              <Skeleton className="h-8 w-56 rounded-xl" />
              <Skeleton className="h-4 w-48 rounded-lg" />
            </div>
          </div>
          <Skeleton className="h-24 w-72 rounded-2xl" />
        </div>
      </div>

      <Skeleton className="h-12 w-96 max-w-full rounded-pill" />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-5">
          <Skeleton className="h-64 w-full rounded-[24px]" />
          <Skeleton className="h-80 w-full rounded-[24px]" />
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-48 w-full rounded-[24px]" />
          <Skeleton className="h-44 w-full rounded-[24px]" />
        </div>
      </div>
    </div>
  );
}

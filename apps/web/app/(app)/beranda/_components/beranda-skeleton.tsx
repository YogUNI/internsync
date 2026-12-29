import { Skeleton } from "@/components/ui/skeleton";

export function BerandaSkeleton() {
  return (
    <div
      className="flex flex-col gap-6"
      aria-busy="true"
      aria-label="Memuat beranda"
    >
      <Skeleton className="h-44 w-full rounded-[26px]" />
      <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
        <div className="flex flex-col gap-5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Skeleton className="h-44 w-full rounded-[20px]" />
            <Skeleton className="h-44 w-full rounded-[20px]" />
            <Skeleton className="h-44 w-full rounded-[20px]" />
            <Skeleton className="h-44 w-full rounded-[20px]" />
          </div>
          <Skeleton className="h-40 w-full rounded-[20px]" />
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-72 w-full rounded-[20px]" />
          <Skeleton className="h-36 w-full rounded-[20px]" />
        </div>
      </div>
    </div>
  );
}

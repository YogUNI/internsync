import { Skeleton } from "@/components/ui/skeleton";

export function BerandaSkeleton() {
  return (
    <div
      className="flex flex-col gap-6"
      aria-busy="true"
      aria-label="Memuat beranda"
    >
      <Skeleton className="h-28 w-full rounded-[24px]" />
      <Skeleton className="h-36 w-full rounded-[24px]" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-44 w-full rounded-[20px]" />
        <Skeleton className="h-44 w-full rounded-[20px]" />
        <Skeleton className="h-44 w-full rounded-[20px]" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        <Skeleton className="h-56 w-full rounded-[20px]" />
        <Skeleton className="h-56 w-full rounded-[20px]" />
      </div>
    </div>
  );
}

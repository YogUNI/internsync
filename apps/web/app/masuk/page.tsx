import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import { MasukForm } from "./masuk-form";
import { MasukStage } from "./masuk-stage";

export default function MasukPage() {
  return (
    <MasukStage>
      <Suspense
        fallback={
          <div className="flex flex-col gap-3.5">
            <Skeleton className="h-12 w-full rounded-pill" />
            <Skeleton className="h-7 w-48 rounded-lg" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-pill" />
          </div>
        }
      >
        <MasukForm />
      </Suspense>
    </MasukStage>
  );
}

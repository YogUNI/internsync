import { Suspense } from "react";
import { connection } from "next/server";

import { HasilSkeleton } from "../_components/hasil-skeleton";

import HasilClient from "./hasil-client";

async function HasilContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The sheet needs the user's session and this tab's pasted text.
  await connection();
  return <HasilClient id={id} />;
}

export default function HasilPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<HasilSkeleton />}>
      <HasilContent params={params} />
    </Suspense>
  );
}

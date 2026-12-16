import { Suspense } from "react";

import { authCopy } from "@/lib/copy/auth";

import { MasukForm } from "./masuk-form";

export default function MasukPage() {
  return (
    <main className="flex flex-1 flex-col items-start justify-center gap-6 px-6 py-12 sm:px-10">
      <div className="flex max-w-md flex-col gap-2">
        <p className="font-mono text-xs tracking-wide text-ink-muted">
          {authCopy.eyebrow}
        </p>
        <h1 className="font-head text-3xl text-navy">{authCopy.title}</h1>
        <p className="font-body text-base text-ink-muted">{authCopy.intro}</p>
      </div>
      <Suspense
        fallback={
          <p className="w-full max-w-md font-body text-sm text-ink-muted">
            Menyiapkan formulir…
          </p>
        }
      >
        <MasukForm />
      </Suspense>
    </main>
  );
}
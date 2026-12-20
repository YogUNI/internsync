"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft, UserRound } from "lucide-react";

import { EmptyState } from "@/components/domain/empty-state";
import { ErrorState } from "@/components/domain/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { runEligibility } from "@/lib/api/client";
import { problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { profileIsEmpty } from "@/lib/eligibility/view";

import { EligibilityLedger } from "./_components/eligibility-ledger";

export function EligibilityClient({ postingId }: { postingId: string }) {
  const { token, ready } = useAccessToken();

  const query = useQuery({
    queryKey: ["eligibility", postingId, token],
    queryFn: ({ signal }) => runEligibility(postingId, token as string, signal),
    enabled: ready && Boolean(token),
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });

  if (!ready) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!token) {
    return (
      <ErrorState
        title="Masuk dulu, ya"
        description="Kelayakan dihitung dari profilmu, jadi perlu akun. Masuk, lalu buka lagi halaman ini."
        action={
          <Link
            href={`/masuk?next=${encodeURIComponent(`/kelayakan/${postingId}`)}`}
            className="inline-flex min-h-11 items-center rounded-md bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
          >
            Masuk
          </Link>
        }
      />
    );
  }

  if (query.isLoading) {
    return (
      <div className="flex flex-col gap-3" aria-live="polite">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
        <p className="font-body text-sm text-ink-muted">Memeriksa syarat…</p>
      </div>
    );
  }

  if (query.error) {
    return (
      <ErrorState
        title="Belum bisa memeriksa"
        description={problemMessage(query.error)}
        action={
          <Button type="button" variant="outline" onClick={() => query.refetch()}>
            Coba lagi
          </Button>
        }
      />
    );
  }

  if (!query.data) return null;

  if (profileIsEmpty(query.data)) {
    return (
      <EmptyState
        icon={UserRound}
        title="Profilmu masih kosong"
        description="Program studi, semester, IPK, keterampilan, dan dokumen dipakai untuk memeriksa syarat. Isi seperlunya dulu, ya."
        action={
          <Link
            href="/mulai"
            className="inline-flex min-h-11 items-center rounded-md bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
          >
            Isi profil
          </Link>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/papan"
        className="inline-flex min-h-11 w-fit items-center gap-1 font-body text-sm font-semibold text-action hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Papan lamaran
      </Link>
      <EligibilityLedger run={query.data} postingId={postingId} />
    </div>
  );
}
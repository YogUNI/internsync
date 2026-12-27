"use client";

import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ErrorState } from "@/components/domain/error-state";
import { FeedbackPrompt } from "@/components/domain/feedback-prompt";
import { Button } from "@/components/ui/button";
import { runEligibility } from "@/lib/api/client";
import { problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { profileIsEmpty } from "@/lib/eligibility/view";
import { createClient } from "@/lib/supabase/client";

import {
  EligibilityLedger,
  type PostingMeta,
} from "./_components/eligibility-ledger";
import { EligibilitySkeleton } from "./_components/eligibility-skeleton";

const PROFILE_ITEMS = [
  "Program studi",
  "Semester aktif",
  "IPK terakhir",
  "Keterampilan",
  "Dokumen siap",
] as const;

export function EligibilityClient({ postingId }: { postingId: string }) {
  const { token, ready } = useAccessToken();
  const [posting, setPosting] = useState<PostingMeta | null>(null);

  const query = useQuery({
    queryKey: ["eligibility", postingId, token],
    queryFn: ({ signal }) => runEligibility(postingId, token as string, signal),
    enabled: ready && Boolean(token),
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!ready || !token) return;
    let cancelled = false;
    const supabase = createClient();
    void supabase
      .from("postings")
      .select("title, company, deadline, extraction_id")
      .eq("id", postingId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data) {
          setPosting({
            title: data.title,
            company: data.company,
            deadline: data.deadline,
            extractionId: data.extraction_id,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [postingId, ready, token]);

  if (!ready || query.isLoading) {
    return <EligibilitySkeleton />;
  }

  if (!token) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-lg border border-line bg-white p-8 text-center shadow-card">
        <Image
          src="/images/mascot/owl-vault.jpg"
          alt="Maskot menjaga akses hasil kelayakan akun"
          width={112}
          height={112}
          className="size-28 rounded-lg border border-line object-cover"
        />
        <div className="flex flex-col gap-1.5">
          <h1 className="font-head text-xl text-navy">Masuk dulu, ya</h1>
          <p className="font-body text-sm leading-relaxed text-ink-muted">
            Kelayakan dihitung dari profilmu, jadi perlu akun. Masuk, lalu buka
            lagi halaman ini.
          </p>
        </div>
        <Link
          href={`/masuk?next=${encodeURIComponent(`/kelayakan/${postingId}`)}`}
          className="inline-flex min-h-11 items-center rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
        >
          Masuk ke akun
        </Link>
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
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-lg border border-line bg-white p-8 text-center shadow-card">
        <Image
          src="/images/mascot/owl-think.jpg"
          alt="Maskot menunggu profil diisi untuk memeriksa kelayakan"
          width={112}
          height={112}
          className="size-28 rounded-lg border border-line object-cover"
        />
        <div className="flex flex-col gap-1.5">
          <h1 className="font-head text-xl text-navy">Profilmu masih kosong</h1>
          <p className="font-body text-sm leading-relaxed text-ink-muted">
            Program studi, semester, IPK, keterampilan, dan dokumen dipakai
            untuk memeriksa syarat secara deterministik. Isi seperlunya dulu, ya.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {PROFILE_ITEMS.map((item) => (
            <span
              key={item}
              className="rounded-pill border border-line bg-cloud px-3 py-1 font-body text-xs font-medium text-navy"
            >
              {item}
            </span>
          ))}
        </div>
        <Link
          href="/mulai"
          className="inline-flex min-h-11 items-center rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
        >
          Isi profil
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <EligibilityLedger
        run={query.data}
        postingId={postingId}
        posting={posting}
        onRecheck={() => void query.refetch()}
        rechecking={query.isFetching}
      />
      <FeedbackPrompt
        targetType="eligibility"
        targetId={postingId}
        token={token}
        heading="Apakah hasil pemeriksaan kelayakan ini jelas?"
      />
    </div>
  );
}

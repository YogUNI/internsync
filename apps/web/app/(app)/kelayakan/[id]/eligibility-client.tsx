"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Mascot } from "@/components/brand/mascot";
import { ErrorState } from "@/components/domain/error-state";
import { FeedbackPrompt } from "@/components/domain/feedback-prompt";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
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
  const { show } = useToast();
  const [posting, setPosting] = useState<PostingMeta | null>(null);
  const [justRechecked, setJustRechecked] = useState(false);

  const query = useQuery({
    queryKey: ["eligibility", postingId, token],
    queryFn: ({ signal }) => runEligibility(postingId, token as string, signal),
    enabled: ready && Boolean(token),
    retry: false,
    staleTime: 0,
    refetchOnMount: "always",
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

  async function handleRecheck() {
    const result = await query.refetch();
    if (!result.error) {
      setJustRechecked(true);
      show("Hasil kelayakan diperbarui dari profil terkinimu.");
    }
  }

  if (!ready || query.isLoading) {
    return <EligibilitySkeleton />;
  }

  if (!token) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-lg border border-line bg-white p-8 text-center shadow-card">
        <Mascot
          pose="kind"
          alt="Maskot INTERNSYNC menjaga akses hasil kelayakan akun"
          size={128}
          className="w-28"
        />
        <div className="flex flex-col gap-1.5">
          <h1 className="font-head text-xl text-navy">Masuk dulu, ya</h1>
          <p className="font-body text-sm leading-relaxed text-ink-muted">
            Kelayakan dihitung dari profilmu, jadi perlu akun. Masuk, lalu buka
            lagi halaman ini.
          </p>
        </div>
        <Button asChild variant="primary">
          <Link href={`/masuk?next=${encodeURIComponent(`/kelayakan/${postingId}`)}`}>
            Masuk ke akun
          </Link>
        </Button>
      </div>
    );
  }

  if (query.error) {
    return (
      <ErrorState
        title="Belum bisa memeriksa"
        description={problemMessage(query.error)}
        action={
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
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
        <Mascot
          pose="curious"
          alt="Maskot INTERNSYNC menunggu profil diisi untuk memeriksa kelayakan"
          size={128}
          className="w-28"
        />
        <div className="flex flex-col gap-1.5">
          <h1 className="font-head text-xl text-navy">Profilmu masih kosong</h1>
          <p className="font-body text-sm leading-relaxed text-ink-muted">
            Program studi, semester, IPK, keterampilan, dan dokumen dipakai
            untuk memeriksa kecocokan profilmu dengan syarat lowongan. Isi
            seperlunya dulu, ya.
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
          href="/akun#edit-profil"
          className="inline-flex min-h-11 items-center rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
        >
          Lengkapi profil
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 pb-28 lg:pb-24">
      <EligibilityLedger
        run={query.data}
        postingId={postingId}
        posting={posting}
        onRecheck={() => void handleRecheck()}
        rechecking={query.isFetching}
        justRechecked={justRechecked}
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

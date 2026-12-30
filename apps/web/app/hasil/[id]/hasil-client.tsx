"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Shield } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Mascot } from "@/components/brand/mascot";
import { ErrorState } from "@/components/domain/error-state";
import { FeedbackPrompt } from "@/components/domain/feedback-prompt";
import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import {
  confirmExtraction,
  fetchExtraction,
  type Correction,
  type RequirementsResult,
} from "@/lib/api/client";
import type { ValidJobType } from "@/lib/api/fields";
import { problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { sourceTextPayload } from "@/lib/consents";
import {
  clearSourceMeta,
  consumeFreshExtraction,
  readSourceMeta,
  type SourceMeta,
  type SourceMode,
} from "@/lib/extraction/session-store";
import { useConsents } from "@/lib/hooks/use-consents";

import { HasilSkeleton } from "../_components/hasil-skeleton";
import { HasilView } from "../_components/hasil-view";

export default function HasilClient({ id }: { id: string }) {
  const router = useRouter();
  const { token, ready } = useAccessToken();
  const { show } = useToast();
  const { consents } = useConsents(ready && Boolean(token));
  const [sourceMeta, setSourceMeta] = useState<SourceMeta | undefined>(undefined);
  const [justExtracted, setJustExtracted] = useState(false);

  useEffect(() => {
    if (!id) return;
    const rafId = window.requestAnimationFrame(() => {
      setSourceMeta(readSourceMeta(id));
      if (consumeFreshExtraction(id)) {
        setJustExtracted(true);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [id]);

  const query = useQuery({
    queryKey: ["extraction", id, token],
    queryFn: () => fetchExtraction(id, token as string),
    enabled: ready && Boolean(token) && Boolean(id),
    retry: false,
  });

  const confirm = useMutation({
    mutationFn: ({
      corrections,
      jobType,
      shareToCommunity,
    }: {
      corrections: Correction[];
      jobType: ValidJobType;
      shareToCommunity: boolean;
    }) =>
      confirmExtraction(
        id,
        {
          corrections,
          job_type: jobType,
          source_text: sourceTextPayload(
            consents.store_posting_text,
            sourceMeta?.mode === "image" ? undefined : sourceMeta?.rawText,
          ),
          share_to_community: shareToCommunity,
        },
        token as string,
      ),
    onSuccess: (data) => {
      clearSourceMeta(id);
      show(
        data.shared_to_community
          ? "Lowongan tersimpan dan dibagikan ke Eksplor Magang. Lanjut cek kelayakanmu."
          : "Lowongan tersimpan. Lanjut cek kelayakanmu.",
      );
      triggerRouteTransition();
      router.push(`/kelayakan/${data.posting_id}`);
    },
  });

  if (!ready || query.isLoading) {
    return <HasilSkeleton />;
  }

  if (!token) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-lg border border-line bg-white p-8 text-center shadow-card">
        <Mascot
          pose="kind"
          alt="Maskot INTERNSYNC menjaga akses lembar bedah akun"
          size={128}
          className="w-28"
        />
        <div className="flex flex-col gap-1.5">
          <h1 className="font-head text-xl text-navy">Masuk dulu, ya</h1>
          <p className="font-body text-sm leading-relaxed text-ink-muted">
            Lembar bedah ini tersimpan di akunmu. Masuk untuk membuka,
            mengoreksi, dan lanjut cek kelayakan.
          </p>
        </div>
        <Button asChild variant="primary">
          <Link href={`/masuk?next=${encodeURIComponent(`/hasil/${id}`)}`}>
            Masuk ke akun
          </Link>
        </Button>
      </div>
    );
  }

  if (query.error) {
    return (
      <ErrorState
        title="Tidak bisa membuka hasil"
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

  const extraction = query.data.extraction;
  const result = (extraction.result ?? {}) as RequirementsResult;
  const effectiveSourceMode: SourceMode =
    sourceMeta?.mode ??
    (extraction.source_type === "image" || extraction.source_type === "url"
      ? extraction.source_type
      : "text");
  const effectiveSourceText =
    effectiveSourceMode === "image" ? undefined : sourceMeta?.rawText;
  const effectiveSourceUrl =
    sourceMeta?.sourceUrl ??
    (effectiveSourceMode === "url" ? (extraction.source_ref ?? undefined) : undefined);

  const consentNotice =
    effectiveSourceText && !consents.store_posting_text ? (
      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-white/90 px-4 py-3 shadow-card">
        <Shield
          className="mt-0.5 size-4 shrink-0 text-action"
          aria-hidden="true"
        />
        <p className="font-body text-xs leading-relaxed text-ink-muted">
          Teks lowongan tidak disimpan ke akunmu karena izin “Simpan teks
          lowongan” sedang mati.{" "}
          <Link href="/akun" className="font-semibold text-action underline">
            Nyalakan di halaman Akun
          </Link>{" "}
          kalau mau menyimpannya.
        </p>
      </div>
    ) : null;

  return (
    <>
      <HasilView
        result={result}
        sourceText={effectiveSourceText}
        sourceMode={effectiveSourceMode}
        sourceUrl={effectiveSourceUrl}
        posterDataUrl={sourceMeta?.posterDataUrl}
        posterName={sourceMeta?.posterName}
        postingId={query.data.posting_id ?? undefined}
        pipelineVersion={extraction.pipeline_version}
        costUsd={extraction.cost_usd}
        latencyMs={extraction.latency_ms}
        signedIn
        signInHref={`/masuk?next=${encodeURIComponent(`/hasil/${id}`)}`}
        confirming={confirm.isPending}
        confirmed={extraction.status === "confirmed"}
        justExtracted={justExtracted}
        notice={consentNotice}
        onConfirm={async (corrections, jobType, shareToCommunity) => {
          await confirm.mutateAsync({ corrections, jobType, shareToCommunity });
        }}
      />
      {confirm.error ? (
        <div className="mt-4">
          <ErrorState
            title="Belum tersimpan"
            description={problemMessage(confirm.error)}
          />
        </div>
      ) : null}
      <div className="mt-4 mb-24 sm:mb-20">
        <FeedbackPrompt
          targetType="extraction"
          targetId={id}
          token={token}
          heading="Apakah hasil pembacaan lowongan ini akurat?"
        />
      </div>
    </>
  );
}

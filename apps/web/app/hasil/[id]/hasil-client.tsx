"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ErrorState } from "@/components/domain/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import {
  confirmExtraction,
  fetchExtraction,
  type Correction,
  type RequirementsResult,
} from "@/lib/api/client";
import { problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { sourceTextPayload } from "@/lib/consents";
import {
  clearSourceText,
  readSourceText,
} from "@/lib/extraction/session-store";
import { useConsents } from "@/lib/hooks/use-consents";

import { HasilView } from "../_components/hasil-view";

export default function HasilClient({ id }: { id: string }) {
  const router = useRouter();
  const { token, ready } = useAccessToken();
  const { show } = useToast();
  const { consents } = useConsents(ready && Boolean(token));
  const [sourceText, setSourceText] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (id) {
      // sessionStorage only exists after hydration; this is a one-shot read.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSourceText(readSourceText(id));
    }
  }, [id]);

  const query = useQuery({
    queryKey: ["extraction", id, token],
    queryFn: () => fetchExtraction(id, token as string),
    enabled: ready && Boolean(token) && Boolean(id),
    retry: false,
  });

  const confirm = useMutation({
    mutationFn: (corrections: Correction[]) =>
      confirmExtraction(
        id,
        {
          corrections,
          job_type: "tidak_jelas",
          source_text: sourceTextPayload(consents.store_posting_text, sourceText),
        },
        token as string,
      ),
    onSuccess: (data) => {
      clearSourceText(id);
      show("Lowongan tersimpan. Lanjut cek kelayakanmu.");
      router.push(`/kelayakan/${data.posting_id}`);
    },
  });

  if (!ready || query.isLoading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!token) {
    return (
      <ErrorState
        title="Masuk dulu, ya"
        description="Lembar bedah ini tersimpan di akunmu. Masuk untuk membuka dan mengoreksinya."
        action={
          <Link
            href={`/masuk?next=${encodeURIComponent(`/hasil/${id}`)}`}
            className="inline-flex min-h-11 items-center rounded-md bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
          >
            Masuk
          </Link>
        }
      />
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

  return (
    <>
      {sourceText && !consents.store_posting_text ? (
        <p className="mx-auto mb-3 max-w-5xl rounded-lg border border-line bg-cloud px-4 py-3 font-body text-xs text-ink-muted">
          Teks lowongan tidak disimpan ke akunmu karena izin “Simpan teks
          lowongan” mati.{" "}
          <Link href="/akun" className="text-action underline">
            Nyalakan di halaman Akun
          </Link>{" "}
          kalau mau menyimpannya.
        </p>
      ) : null}
      <HasilView
        result={result}
        sourceText={sourceText}
        pipelineVersion={extraction.pipeline_version}
        costUsd={extraction.cost_usd}
        latencyMs={extraction.latency_ms}
        signedIn
        signInHref={`/masuk?next=${encodeURIComponent(`/hasil/${id}`)}`}
        confirming={confirm.isPending}
        confirmed={extraction.status === "confirmed"}
        onConfirm={async (corrections) => {
          await confirm.mutateAsync(corrections);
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
    </>
  );
}
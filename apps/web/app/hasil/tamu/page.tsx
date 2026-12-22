"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { FileSearch } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/domain/empty-state";
import { ErrorState } from "@/components/domain/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import {
  confirmGuestExtraction,
  type Correction,
} from "@/lib/api/client";
import { problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { sourceTextPayload } from "@/lib/consents";
import {
  clearGuestExtraction,
  readGuestExtraction,
  type GuestExtraction,
} from "@/lib/extraction/session-store";
import { useConsents } from "@/lib/hooks/use-consents";

import { HasilView } from "../_components/hasil-view";

const SIGN_IN = `/masuk?next=${encodeURIComponent("/hasil/tamu")}`;

export default function GuestHasilPage() {
  const [data, setData] = useState<GuestExtraction | null | undefined>(undefined);
  const { token, ready } = useAccessToken();
  const { consents } = useConsents(ready && Boolean(token));
  const router = useRouter();
  const { show } = useToast();

  useEffect(() => {
    // sessionStorage only exists after hydration; this is a one-shot read.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData(readGuestExtraction());
  }, []);

  const confirm = useMutation({
    mutationFn: (corrections: Correction[]) =>
      confirmGuestExtraction(
        {
          ticket: data?.ticket ?? "",
          corrections,
          job_type: "tidak_jelas",
          source_text: sourceTextPayload(consents.store_posting_text, data?.text),
        },
        token as string,
      ),
    onSuccess: (data) => {
      clearGuestExtraction();
      show("Tersimpan. Lanjut cek kelayakanmu.");
      router.push(`/kelayakan/${data.posting_id}`);
    },
  });

  if (data === undefined || !ready) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (data === null) {
    return (
      <EmptyState
        icon={FileSearch}
        title="Tidak ada hasil di tab ini"
        description="Hasil untuk tamu hanya disimpan di tab ini. Tempel lowongan lagi dari beranda untuk memulai."
        action={
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-md bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
          >
            Kembali ke beranda
          </Link>
        }
      />
    );
  }

  return (
    <>
      <HasilView
        result={data.result}
        sourceText={data.text}
        pipelineVersion={data.pipeline_version}
        signedIn={Boolean(token)}
        signInHref={SIGN_IN}
        confirming={confirm.isPending}
        confirmed={false}
        onConfirm={async (corrections) => {
          await confirm.mutateAsync(corrections);
        }}
      />
      {!token ? (
        <p className="mx-auto mt-2 max-w-5xl font-body text-xs text-ink-muted">
          Hasil ini hanya ada di tab ini dan hilang kalau tab ditutup. Masuk
          untuk menyimpannya ke papan lamaranmu.
        </p>
      ) : null}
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
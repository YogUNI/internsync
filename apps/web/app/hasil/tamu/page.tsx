"use client";

import { useMutation } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Mascot } from "@/components/brand/mascot";
import { ErrorState } from "@/components/domain/error-state";
import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import {
  confirmGuestExtraction,
  confirmManualExtraction,
  type Correction,
} from "@/lib/api/client";
import type { ValidJobType } from "@/lib/api/fields";
import { problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { sourceTextPayload } from "@/lib/consents";
import {
  clearGuestExtraction,
  consumeFreshExtraction,
  readGuestExtraction,
  saveGuestDraft,
  type GuestExtraction,
} from "@/lib/extraction/session-store";
import { useConsents } from "@/lib/hooks/use-consents";

import { HasilSkeleton } from "../_components/hasil-skeleton";
import { HasilView } from "../_components/hasil-view";

const SIGN_IN = `/masuk?next=${encodeURIComponent("/hasil/tamu")}`;

export default function GuestHasilPage() {
  const [data, setData] = useState<GuestExtraction | null | undefined>(
    undefined,
  );
  const [justExtracted, setJustExtracted] = useState(false);
  const { token, ready } = useAccessToken();
  const { consents } = useConsents(ready && Boolean(token));
  const router = useRouter();
  const { show } = useToast();

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      setData(readGuestExtraction());
      if (consumeFreshExtraction("tamu")) {
        setJustExtracted(true);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const confirm = useMutation({
    mutationFn: ({
      corrections,
      jobType,
      shareToCommunity,
    }: {
      corrections: Correction[];
      jobType: ValidJobType;
      shareToCommunity: boolean;
    }) => {
      const common = {
        corrections,
        job_type: jobType,
        source_text: sourceTextPayload(
          consents.store_posting_text,
          data?.sourceMode === "image" ? undefined : data?.text || undefined,
        ),
        share_to_community: shareToCommunity,
      };
      if (data?.ticket === "manual-fallback") {
        return confirmManualExtraction(common, token as string);
      }
      return confirmGuestExtraction(
        {
          ticket: data?.ticket ?? "",
          ...common,
        },
        token as string,
      );
    },
    onSuccess: (confirmed) => {
      clearGuestExtraction();
      show(
        confirmed.shared_to_community
          ? "Tersimpan dan dibagikan ke Eksplor Magang. Lanjut cek kelayakanmu."
          : "Tersimpan. Lanjut cek kelayakanmu.",
      );
      triggerRouteTransition();
      router.push(`/kelayakan/${confirmed.posting_id}`);
    },
  });

  if (data === undefined || !ready) {
    return <HasilSkeleton />;
  }

  if (data === null) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-lg border border-line bg-white p-8 text-center shadow-card">
        <Mascot
          pose="curious"
          alt="Maskot INTERNSYNC menunggu teks lowongan untuk dibedah"
          size={128}
          className="w-28"
        />
        <div className="flex flex-col gap-1.5">
          <h1 className="font-head text-xl text-navy">
            Belum ada hasil di tab ini
          </h1>
          <p className="font-body text-sm leading-relaxed text-ink-muted">
            Hasil mode tamu hanya tersimpan sementara di tab browser ini. Tempel
            lowongan di beranda untuk mulai membedah syaratnya.
          </p>
        </div>
        <Button asChild variant="primary">
          <Link href="/">Tempel lowongan di beranda</Link>
        </Button>
      </div>
    );
  }

  const guestNotice = !token ? (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-white/90 px-4 py-3 shadow-card">
      <div className="flex items-start gap-2.5">
        <Clock
          className="mt-0.5 size-4 shrink-0 text-action"
          aria-hidden="true"
        />
        <p className="font-body text-xs leading-relaxed text-ink-muted">
          Mode tamu: hasil ini hanya ada di tab ini selama 60 menit dan hilang
          kalau tab ditutup. Masuk untuk menyimpannya dan lanjut cek kelayakan.
        </p>
      </div>
      <Link
        href={SIGN_IN}
        className="inline-flex min-h-11 items-center rounded-pill px-3.5 font-body text-xs font-semibold text-action transition-colors hover:bg-cloud"
      >
        Masuk sekarang
      </Link>
    </div>
  ) : null;

  return (
    <>
      <HasilView
        result={data.result}
        sourceText={data.sourceMode === "image" ? undefined : data.text || undefined}
        sourceMode={data.sourceMode ?? "text"}
        sourceUrl={data.sourceUrl}
        posterDataUrl={data.posterDataUrl}
        posterName={data.posterName}
        pipelineVersion={data.pipeline_version}
        signedIn={Boolean(token)}
        signInHref={SIGN_IN}
        confirming={confirm.isPending}
        confirmed={false}
        justExtracted={justExtracted}
        notice={guestNotice}
        initialDraft={data.draft}
        onDraftChange={saveGuestDraft}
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
    </>
  );
}

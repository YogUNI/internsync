"use client";

import { useMutation } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ErrorState } from "@/components/domain/error-state";
import { useToast } from "@/components/ui/toast";
import {
  confirmGuestExtraction,
  type Correction,
} from "@/lib/api/client";
import type { ValidJobType } from "@/lib/api/fields";
import { problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { sourceTextPayload } from "@/lib/consents";
import {
  clearGuestExtraction,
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
    mutationFn: ({
      corrections,
      jobType,
    }: {
      corrections: Correction[];
      jobType: ValidJobType;
    }) =>
      confirmGuestExtraction(
        {
          ticket: data?.ticket ?? "",
          corrections,
          job_type: jobType,
          source_text: sourceTextPayload(consents.store_posting_text, data?.text),
        },
        token as string,
      ),
    onSuccess: (confirmed) => {
      clearGuestExtraction();
      show("Tersimpan. Lanjut cek kelayakanmu.");
      router.push(`/kelayakan/${confirmed.posting_id}`);
    },
  });

  if (data === undefined || !ready) {
    return <HasilSkeleton />;
  }

  if (data === null) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-lg border border-line bg-white p-8 text-center shadow-card">
        <Image
          src="/images/mascot/owl-think.jpg"
          alt="Maskot menunggu teks lowongan untuk dibedah"
          width={112}
          height={112}
          className="size-28 rounded-lg border border-line object-cover"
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
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
        >
          Tempel lowongan di beranda
        </Link>
      </div>
    );
  }

  const guestNotice = !token ? (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-white px-4 py-3">
      <div className="flex items-start gap-2.5">
        <Clock
          className="mt-0.5 size-4 shrink-0 text-blue"
          aria-hidden="true"
        />
        <p className="font-body text-xs leading-relaxed text-ink-muted">
          Mode tamu: hasil ini hanya ada di tab ini selama 60 menit dan hilang
          kalau tab ditutup. Masuk untuk menyimpannya dan lanjut cek kelayakan.
        </p>
      </div>
      <Link
        href={SIGN_IN}
        className="inline-flex min-h-11 items-center rounded-sm px-3 font-body text-xs font-semibold text-action transition-colors hover:bg-cloud"
      >
        Masuk sekarang
      </Link>
    </div>
  ) : null;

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
        notice={guestNotice}
        initialDraft={data.draft}
        onDraftChange={saveGuestDraft}
        onConfirm={async (corrections, jobType) => {
          await confirm.mutateAsync({ corrections, jobType });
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

"use client";

import { useMutation } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { ErrorState } from "@/components/domain/error-state";
import { PasteBox } from "@/components/domain/paste-box";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { createExtraction, isGuestResponse } from "@/lib/api/client";
import { canFillManually, problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { SAMPLE_POSTING_TEXT } from "@/lib/copy/landing";
import {
  saveGuestExtraction,
  saveSourceText,
} from "@/lib/extraction/session-store";

const MIN_LENGTH = 40;
const MAX_LENGTH = 30_000;

export function S0Workbench() {
  const [text, setText] = useState("");
  const router = useRouter();
  const { token } = useAccessToken();
  const { show } = useToast();

  const mutation = useMutation({
    mutationFn: (source: string) => createExtraction(source, token),
    onSuccess: (response, source) => {
      if (isGuestResponse(response)) {
        saveGuestExtraction(response, source);
        router.push("/hasil/tamu");
        return;
      }
      saveSourceText(response.id, source);
      router.push(`/hasil/${response.id}`);
    },
  });

  const reading = mutation.isPending;
  const canSubmit =
    text.trim().length >= MIN_LENGTH && text.length <= MAX_LENGTH && !reading;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    mutation.mutate(text);
  }

  function handleFillSample() {
    setText(SAMPLE_POSTING_TEXT);
    show("Contoh lowongan PR Intern dimuat. Klik Baca lowongan untuk mencoba.");
  }

  return (
    <form
      id="tempel-lowongan"
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4 shadow-card sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-xs text-ink-muted">
          Teks lowongan magang (ID / EN)
        </span>
        <button
          type="button"
          onClick={handleFillSample}
          disabled={reading}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2.5 font-body text-xs font-semibold text-action transition-colors hover:bg-cloud active:scale-[0.98] disabled:opacity-50"
        >
          <FileText className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Isi contoh lowongan
        </button>
      </div>

      <PasteBox
        value={text}
        onChange={setText}
        maxLength={MAX_LENGTH}
        label="Lowongan"
        placeholder="Tempel teks lowongan di sini. Sertakan syarat dan tenggatnya bila ada…"
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
        <Button
          type="submit"
          disabled={!canSubmit}
          aria-busy={reading}
          className="min-w-40 active:scale-[0.98]"
        >
          {reading ? "Membaca…" : "Baca lowongan"}
        </Button>

        <button
          type="button"
          onClick={() => show("Unggah poster segera hadir.")}
          className="min-h-11 font-body text-sm text-ink-muted underline underline-offset-4 hover:text-navy"
        >
          atau unggah poster (segera hadir)
        </button>
      </div>

      <div aria-live="polite" className="min-h-5">
        {reading ? (
          <div className="flex flex-col gap-1">
            <div className="h-1 w-full overflow-hidden rounded-pill bg-line">
              <div className="h-full w-1/2 animate-pulse rounded-pill bg-blue" />
            </div>
            <p className="font-body text-xs text-ink-muted">
              Membaca syarat lowongan… biasanya beberapa detik.
            </p>
          </div>
        ) : (
          <p className="font-body text-xs text-ink-muted">
            Minimal {MIN_LENGTH} karakter. Tanpa akun, hasil tetap bisa dicoba
            selama 60 menit dan teks tidak disimpan tanpa izinmu.
          </p>
        )}
      </div>

      {mutation.error ? (
        <ErrorState
          title="Belum berhasil dibaca"
          description={problemMessage(mutation.error)}
          action={
            canFillManually(mutation.error) ? (
              <p className="font-body text-sm text-ink">
                Sementara ini kamu bisa mencatat syaratnya sendiri setelah masuk
                ke akunmu.
              </p>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => mutation.mutate(text)}
                disabled={!canSubmit}
              >
                Coba lagi
              </Button>
            )
          }
        />
      ) : null}
    </form>
  );
}

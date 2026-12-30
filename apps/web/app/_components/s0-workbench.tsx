"use client";

import { useMutation } from "@tanstack/react-query";
import { FileText, Image as ImageIcon, Link2, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";

import { ErrorState } from "@/components/domain/error-state";
import { PasteBox } from "@/components/domain/paste-box";
import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import {
  createExtraction,
  createExtractionFromImage,
  createExtractionFromUrl,
  isGuestResponse,
  type PosterMime,
} from "@/lib/api/client";
import { canFillManually, problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { SAMPLE_POSTING_TEXT } from "@/lib/copy/landing";
import { preparePosterImage } from "@/lib/extraction/compress-image";
import {
  markFreshExtraction,
  saveGuestExtraction,
  saveManualGuestExtraction,
  saveSourceMeta,
  type SourceMeta,
} from "@/lib/extraction/session-store";
import {
  clearBedahPrefill,
  readBedahPrefill,
  type BedahPrefill,
} from "@/lib/opportunities/format";
import { cn } from "@/lib/utils";

const MIN_LENGTH = 40;
const MAX_LENGTH = 30_000;

type InputMode = "text" | "url" | "image";

type Submission =
  | { mode: "text"; text: string }
  | { mode: "url"; url: string }
  | { mode: "image"; base64: string; mime: PosterMime; fileName: string };

export function S0Workbench({ signedIn }: { signedIn?: boolean } = {}) {
  const [mode, setMode] = useState<InputMode>("text");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [poster, setPoster] = useState<{
    base64: string;
    mime: PosterMime;
    name: string;
    sizeKb: number;
    originalSizeKb: number;
    compressed: boolean;
  } | null>(null);
  const [compressingPoster, setCompressingPoster] = useState(false);
  const [posterError, setPosterError] = useState<string | null>(null);
  const [prefillBanner, setPrefillBanner] = useState<BedahPrefill | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const prefill = readBedahPrefill();
    if (!prefill) return;
    const rafId = window.requestAnimationFrame(() => {
      clearBedahPrefill();
      setMode("text");
      setText(prefill.text);
      setPrefillBanner(prefill);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const router = useRouter();
  const { token } = useAccessToken();
  const { show } = useToast();

  const mutation = useMutation({
    mutationFn: (payload: Submission) => {
      if (payload.mode === "url") {
        return createExtractionFromUrl(payload.url, token);
      }
      if (payload.mode === "image") {
        return createExtractionFromImage(payload.base64, payload.mime, token);
      }
      return createExtraction(payload.text, token);
    },
    onSuccess: (response, payload) => {
      const sourceMeta: SourceMeta =
        payload.mode === "text"
          ? { mode: "text", rawText: payload.text }
          : payload.mode === "url"
            ? {
                mode: "url",
                rawText: response.extracted_text ?? undefined,
                sourceUrl: payload.url,
              }
            : {
                mode: "image",
                posterDataUrl: `data:${payload.mime};base64,${payload.base64}`,
                posterName: payload.fileName,
              };
      if (isGuestResponse(response)) {
        saveGuestExtraction(response, sourceMeta);
        markFreshExtraction("tamu");
        triggerRouteTransition();
        router.push("/hasil/tamu");
        return;
      }
      saveSourceMeta(response.id, sourceMeta);
      markFreshExtraction(response.id);
      triggerRouteTransition();
      router.push(`/hasil/${response.id}`);
    },
  });

  const reading = mutation.isPending;
  const trimmedUrl = url.trim();
  const validUrl =
    /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmedUrl) &&
    trimmedUrl.length <= 2048;

  const canSubmit =
    !reading &&
    !compressingPoster &&
    (mode === "text"
      ? text.trim().length >= MIN_LENGTH && text.length <= MAX_LENGTH
      : mode === "url"
        ? validUrl
        : poster !== null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    if (mode === "text") {
      mutation.mutate({ mode: "text", text });
    } else if (mode === "url") {
      mutation.mutate({ mode: "url", url: trimmedUrl });
    } else if (poster) {
      mutation.mutate({
        mode: "image",
        base64: poster.base64,
        mime: poster.mime,
        fileName: poster.name,
      });
    }
  }

  function handleFillSample() {
    setMode("text");
    setText(SAMPLE_POSTING_TEXT);
    show("Contoh lowongan PR Intern dimuat. Klik Baca lowongan untuk mencoba.");
  }

  async function handlePosterChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPosterError(null);
    if (!file) return;
    setCompressingPoster(true);
    try {
      const prepared = await preparePosterImage(file);
      setPoster(prepared);
      if (prepared.compressed) {
        show(
          `Poster diperkecil lokal dari ${prepared.originalSizeKb} KB ke ${prepared.sizeKb} KB.`,
        );
      }
    } catch (err) {
      setPoster(null);
      setPosterError(
        err instanceof Error ? err.message : "Gagal membaca berkas poster. Coba pilih ulang.",
      );
    } finally {
      setCompressingPoster(false);
    }
  }

  function handleManualFallback() {
    const fallbackText =
      mode === "text" ? text : mode === "url" ? trimmedUrl : (poster?.name ?? "");
    saveManualGuestExtraction(fallbackText);
    router.push("/hasil/tamu");
  }

  const tabs: { key: InputMode; label: string; icon: typeof FileText }[] = [
    { key: "text", label: "Tempel teks", icon: FileText },
    { key: "url", label: "Tautan publik", icon: Link2 },
    { key: "image", label: "Unggah poster", icon: ImageIcon },
  ];

  return (
    <form
      id="tempel-lowongan"
      onSubmit={handleSubmit}
      className="flex scroll-mt-28 flex-col gap-3 rounded-lg border border-line bg-white p-4 shadow-card sm:p-5"
    >
      {prefillBanner ? (
        <div
          role="status"
          data-testid="bedah-prefill-banner"
          className="flex items-start justify-between gap-3 rounded-xl border border-action/30 bg-cloud/60 px-4 py-3"
        >
          <p className="font-body text-xs leading-relaxed text-navy">
            <span className="font-semibold">Siap dibedah dari Eksplor Magang:</span>{" "}
            {prefillBanner.title}
            {prefillBanner.company ? ` (${prefillBanner.company})` : ""}. Cek teks
            di bawah lalu tekan tombol <span className="font-semibold">Baca lowongan</span>.
          </p>
          <button
            type="button"
            onClick={() => setPrefillBanner(null)}
            aria-label="Tutup pemberitahuan prefill"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-pill text-ink-muted hover:bg-white hover:text-navy"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Cara memasukkan lowongan"
          className="inline-flex flex-wrap gap-1 rounded-sm border border-line bg-cloud p-1"
        >
          {tabs.map(({ key, label, icon: Icon }) => {
            const active = mode === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={reading}
                onClick={() => {
                  setMode(key);
                  setPosterError(null);
                  mutation.reset();
                }}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-sm px-3 font-body text-xs font-semibold transition-colors",
                  active
                    ? "bg-white text-navy shadow-card"
                    : "text-ink-muted hover:text-navy",
                )}
              >
                <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>

        {mode === "text" ? (
          <button
            type="button"
            onClick={handleFillSample}
            disabled={reading}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2.5 font-body text-xs font-semibold text-action transition-colors hover:bg-cloud active:scale-[0.98] disabled:opacity-50"
          >
            <FileText className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Isi contoh lowongan
          </button>
        ) : null}
      </div>

      {mode === "text" ? (
        <PasteBox
          value={text}
          onChange={setText}
          maxLength={MAX_LENGTH}
          label="Lowongan"
          placeholder="Tempel teks lowongan di sini. Sertakan syarat dan tenggatnya bila ada…"
        />
      ) : null}

      {mode === "url" ? (
        <div className="flex flex-col gap-2">
          <label
            htmlFor="posting-url"
            className="font-body text-sm font-medium text-ink"
          >
            Tautan halaman lowongan publik
          </label>
          <input
            id="posting-url"
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://perusahaan.id/karir/magang-data-analyst"
            className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
          />
          <p className="font-body text-xs text-ink-muted">
            Berfungsi untuk halaman karir publik tanpa login. Untuk Instagram
            atau LinkedIn yang butuh login, salin teksnya atau unggah posternya.
          </p>
        </div>
      ) : null}

      {mode === "image" ? (
        <div className="flex flex-col gap-2">
          <input
            ref={fileInputRef}
            id="poster-upload"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Pilih berkas poster lowongan (PNG, JPG, atau WebP)"
            onChange={handlePosterChange}
            className="sr-only"
          />
          {poster ? (
            <div className="flex items-center justify-between gap-3 rounded-sm border border-blue/40 bg-cloud px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <ImageIcon
                  className="size-5 shrink-0 text-action"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate font-body text-sm font-semibold text-navy">
                    {poster.name}
                  </p>
                  <p className="font-mono text-xs text-ink-muted">
                    {poster.mime.replace("image/", "").toUpperCase()} ·{" "}
                    {poster.sizeKb} KB
                    {poster.compressed
                      ? ` (diperkecil lokal dari ${poster.originalSizeKb} KB)`
                      : ""}
                    {" · tidak disimpan ke server"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPoster(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                aria-label="Hapus poster terpilih"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-ink-muted hover:bg-white hover:text-navy"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-sm border-2 border-dashed border-line-strong bg-cloud/60 px-4 py-6 text-center transition-colors hover:border-blue hover:bg-cloud"
            >
              <Upload
                className="size-6 text-action"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="font-body text-sm font-semibold text-navy">
                {compressingPoster
                  ? "Memperkecil foto poster secara lokal…"
                  : "Pilih poster lowongan (PNG, JPG, WebP)"}
              </span>
              <span className="font-body text-xs text-ink-muted">
                Foto kamera HP di atas 5 MB otomatis diperkecil secara lokal di browser sebelum dibaca.
              </span>
            </button>
          )}
          {posterError ? (
            <p role="alert" className="font-body text-xs font-medium text-danger">
              {posterError}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
        <Button
          type="submit"
          disabled={!canSubmit}
          aria-busy={reading}
          className="min-w-40 active:scale-[0.98]"
        >
          {reading
            ? "Membaca…"
            : mode === "image"
              ? "Baca poster"
              : mode === "url"
                ? "Baca tautan"
                : "Baca lowongan"}
        </Button>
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
            {mode === "text"
              ? signedIn || Boolean(token)
                ? `Minimal ${MIN_LENGTH} karakter. Hasil bedah tersimpan di akunmu; teks asli tidak disimpan kecuali izinnya kamu nyalakan di Akun.`
                : `Minimal ${MIN_LENGTH} karakter. Tanpa akun, hasil tetap bisa dicoba selama 60 menit dan teks tidak disimpan tanpa izinmu.`
              : mode === "url"
                ? "Tautan diambil secara aman tanpa scraping; tidak menyimpan data pribadi."
                : "Poster dibaca untuk mengekstrak syaratnya dan tidak disimpan permanen."}
          </p>
        )}
      </div>

      {mutation.error ? (
        <ErrorState
          title="Belum berhasil dibaca"
          description={problemMessage(mutation.error)}
          action={
            canFillManually(mutation.error) ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleManualFallback}
                >
                  Isi manual di Lembar Bedah
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (mode === "text") mutation.mutate({ mode: "text", text });
                  else if (mode === "url")
                    mutation.mutate({ mode: "url", url: trimmedUrl });
                  else if (poster)
                    mutation.mutate({
                      mode: "image",
                      base64: poster.base64,
                      mime: poster.mime,
                      fileName: poster.name,
                    });
                }}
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

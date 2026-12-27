"use client";

import {
  CheckCircle2,
  FileUp,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useRef, useState } from "react";

import {
  parseCvText,
  type ParsedCvProfile,
} from "@/lib/profile/cv-parser";
import {
  CvPdfError,
  extractPdfTextLocally,
} from "@/lib/profile/extract-pdf";

export function CvImportCard({
  onApply,
  extractText = extractPdfTextLocally,
}: {
  onApply: (parsed: ParsedCvProfile) => void;
  extractText?: (file: File) => Promise<string>;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedCvProfile | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setReading(true);
    setError(null);
    setApplied(false);
    setPreview(null);
    setFileName(file.name);

    try {
      const rawText = await extractText(file);
      const parsed = parseCvText(rawText);
      if (parsed.matchedCount === 0) {
        setError(
          "Tidak ada informasi prodi, IPK, keterampilan, atau pengalaman yang terbaca jelas dari CV ini. Kamu tetap bisa mengisi manual di bawah.",
        );
        return;
      }
      setPreview(parsed);
    } catch (err) {
      if (err instanceof CvPdfError) {
        setError(err.message);
      } else {
        setError(
          "CV PDF belum bisa dibaca di browser ini. Coba ekspor ulang sebagai PDF teks atau isi profil secara manual.",
        );
      }
    } finally {
      setReading(false);
    }
  }

  function handleApply() {
    if (!preview) return;
    onApply(preview);
    setPreview(null);
    setApplied(true);
  }

  return (
    <section
      aria-label="Isi profil otomatis dari CV PDF"
      className="flex flex-col gap-3 rounded-lg border border-blue/35 bg-cloud/45 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-navy text-sky">
            <Sparkles className="size-5" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="font-head text-base text-navy">
              Isi otomatis dari CV (PDF)
            </h2>
            <p className="font-body text-xs leading-relaxed text-ink-muted">
              Unggah CV PDF-mu untuk mengisi cepat program studi, IPK,
              keterampilan, minat, dokumen, dan riwayat pengalaman.
            </p>
            <p className="inline-flex items-center gap-1.5 font-mono text-xs text-ok">
              <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
              100% lokal di perangkatmu · CV tidak dikirim ke AI & tidak disimpan
              di server
            </p>
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          aria-label="Pilih berkas CV PDF"
          onChange={(event) => void handleFileChange(event)}
          className="sr-only"
        />
        <button
          type="button"
          disabled={reading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-sm bg-navy px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-navy-2 disabled:opacity-60"
        >
          {reading ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Membaca CV…
            </>
          ) : (
            <>
              <FileUp className="size-4 text-sky" aria-hidden="true" />
              Pilih CV (PDF)
            </>
          )}
        </button>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-sm border border-danger/30 bg-danger-bg px-3 py-2.5 font-body text-xs font-medium text-danger"
        >
          {error}
        </p>
      ) : null}

      {applied ? (
        <p
          role="status"
          data-testid="cv-import-applied"
          className="inline-flex items-center gap-2 rounded-sm border border-ok/30 bg-ok-bg px-3 py-2.5 font-body text-xs font-medium text-ok"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          Data dari {fileName ?? "CV"} sudah diterapkan ke formulir. Periksa
          ulang lalu klik Simpan.
        </p>
      ) : null}

      {preview ? (
        <div
          data-testid="cv-import-preview"
          className="flex flex-col gap-3 rounded-md border border-line bg-white p-4 shadow-card"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
            <p className="font-head text-sm text-navy">
              Hasil baca lokal ({fileName})
            </p>
            <button
              type="button"
              onClick={() => setPreview(null)}
              aria-label="Tutup pratinjau CV"
              className="inline-flex size-11 items-center justify-center rounded-sm text-ink-muted hover:bg-cloud hover:text-navy"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <dl className="grid gap-2 font-body text-xs sm:grid-cols-2">
            {preview.programName ? (
              <div>
                <dt className="text-ink-muted">Program studi</dt>
                <dd className="font-semibold text-navy">{preview.programName}</dd>
              </div>
            ) : null}
            {preview.semester || preview.finalYear ? (
              <div>
                <dt className="text-ink-muted">Semester / tingkat</dt>
                <dd className="font-semibold text-navy">
                  {preview.semester ? `Semester ${preview.semester}` : ""}
                  {preview.semester && preview.finalYear ? " · " : ""}
                  {preview.finalYear ? "Tingkat akhir" : ""}
                </dd>
              </div>
            ) : null}
            {preview.gpa ? (
              <div>
                <dt className="text-ink-muted">IPK</dt>
                <dd className="font-mono font-semibold text-navy">
                  {preview.gpa}
                </dd>
              </div>
            ) : null}
            {preview.skills.length > 0 ? (
              <div>
                <dt className="text-ink-muted">
                  Keterampilan ({preview.skills.length})
                </dt>
                <dd className="font-semibold text-navy">
                  {preview.skills.slice(0, 6).join(", ")}
                  {preview.skills.length > 6 ? "…" : ""}
                </dd>
              </div>
            ) : null}
            {preview.interests.length > 0 ? (
              <div>
                <dt className="text-ink-muted">Minat bidang</dt>
                <dd className="font-semibold text-navy">
                  {preview.interests.join(", ")}
                </dd>
              </div>
            ) : null}
            {preview.experiences.length > 0 ? (
              <div>
                <dt className="text-ink-muted">Pengalaman & proyek</dt>
                <dd className="font-semibold text-navy">
                  {preview.experiences.length} riwayat terdeteksi
                </dd>
              </div>
            ) : null}
          </dl>

          <p className="font-body text-xs text-ink-muted">
            Identitas pribadi (nama, email, HP, alamat) sengaja diabaikan. Kamu
            masih bisa mengubah semua bidang setelah diterapkan.
          </p>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="inline-flex min-h-11 items-center rounded-sm border border-line bg-white px-4 font-body text-xs font-semibold text-navy hover:bg-cloud"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-sm bg-action px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover"
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              Terapkan ke profil
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

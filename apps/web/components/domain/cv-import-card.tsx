"use client";

import {
  Briefcase,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  ShieldCheck,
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
  const [rawSnippet, setRawSnippet] = useState<string | null>(null);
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
    setRawSnippet(null);
    setFileName(file.name);

    try {
      const rawText = await extractText(file);
      const parsed = parseCvText(rawText);
      setRawSnippet(rawText.slice(0, 2000));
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
      className="flex flex-col gap-3.5 rounded-[24px] border border-line-strong/80 bg-cloud/55 p-4 shadow-card sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-navy text-sky shadow-card">
            <FileText className="size-5" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="font-head text-base font-bold text-navy">
              Isi otomatis dari CV (PDF)
            </h2>
            <p className="font-body text-xs leading-relaxed text-ink-muted">
              Mendukung CV 1 kolom maupun 2 kolom (Canva, ATS, Word, Google
              Docs) untuk mengisi prodi, semester, IPK, keterampilan, minat, dan
              pengalamanmu.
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
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-pill bg-navy px-5 font-body text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-navy-2 active:translate-y-0 disabled:opacity-60"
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
          className="rounded-xl border border-danger/30 bg-danger-bg px-3.5 py-2.5 font-body text-xs font-medium text-danger"
        >
          {error}
        </p>
      ) : null}

      {applied ? (
        <p
          role="status"
          data-testid="cv-import-applied"
          className="inline-flex items-center gap-2 rounded-xl border border-ok/30 bg-ok-bg px-3.5 py-2.5 font-body text-xs font-medium text-ok"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          Data dari {fileName ?? "CV"} sudah diterapkan ke formulir. Periksa
          ulang tiap langkah lalu klik Simpan.
        </p>
      ) : null}

      {preview ? (
        <div
          data-testid="cv-import-preview"
          className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-4 shadow-card sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
            <div className="flex flex-col gap-0.5">
              <p className="font-head text-sm font-bold text-navy">
                Hasil baca lokal ({fileName})
              </p>
              <p className="font-body text-xs text-ink-muted">
                Periksa hasil tangkapan di bawah sebelum diterapkan ke profil.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreview(null)}
              aria-label="Tutup pratinjau CV"
              className="inline-flex size-11 items-center justify-center rounded-pill text-ink-muted hover:bg-cloud hover:text-navy"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <dl className="grid gap-3 font-body text-xs sm:grid-cols-3">
            {preview.programName ? (
              <div className="rounded-xl bg-cloud/55 p-3">
                <dt className="text-ink-muted">Program studi</dt>
                <dd className="mt-0.5 font-head text-sm font-semibold text-navy">
                  {preview.programName}
                </dd>
              </div>
            ) : null}
            {preview.semester || preview.finalYear ? (
              <div className="rounded-xl bg-cloud/55 p-3">
                <dt className="text-ink-muted">Semester / tingkat</dt>
                <dd className="mt-0.5 font-head text-sm font-semibold text-navy">
                  {preview.semester ? `Semester ${preview.semester}` : ""}
                  {preview.semester && preview.finalYear ? " · " : ""}
                  {preview.finalYear ? "Tingkat akhir" : ""}
                </dd>
                {preview.semesterEstimated && preview.semesterNote ? (
                  <p className="mt-0.5 font-mono text-xs text-ink-muted">
                    ({preview.semesterNote})
                  </p>
                ) : null}
              </div>
            ) : null}
            {preview.gpa ? (
              <div className="rounded-xl bg-cloud/55 p-3">
                <dt className="text-ink-muted">IPK</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-navy">
                  <span>{preview.gpa}</span>
                  <span className="font-normal text-ink-muted"> / 4,00</span>
                </dd>
              </div>
            ) : null}
          </dl>

          {preview.skills.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <p className="font-body text-xs font-medium text-ink-muted">
                Keterampilan terdeteksi ({preview.skills.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {preview.skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-pill border border-line bg-cloud px-2.5 py-1 font-body text-xs font-medium text-navy"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {preview.interests.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <p className="font-body text-xs font-medium text-ink-muted">
                Minat bidang
              </p>
              <div className="flex flex-wrap gap-1.5">
                {preview.interests.map((item) => (
                  <span
                    key={item}
                    className="rounded-pill border border-line bg-white px-2.5 py-1 font-body text-xs font-medium text-ink-muted"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {preview.experiences.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="inline-flex items-center gap-1.5 font-body text-xs font-medium text-ink-muted">
                <Briefcase className="size-3.5 text-action" aria-hidden="true" />
                Pengalaman & proyek ({preview.experiences.length} riwayat
                terdeteksi)
              </p>
              <ul className="flex flex-col gap-1.5">
                {preview.experiences.map((exp, idx) => (
                  <li
                    key={`${exp.title}-${idx}`}
                    className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-line bg-cloud/35 px-3 py-2 font-body text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-navy">
                        {exp.title}
                      </span>
                      {exp.organization ? (
                        <span className="text-ink-muted">
                          {" "}
                          · {exp.organization}
                        </span>
                      ) : null}
                    </div>
                    {exp.period ? (
                      <span className="shrink-0 font-mono text-xs text-ink-muted">
                        {exp.period}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {rawSnippet ? (
            <details className="rounded-xl border border-line bg-cloud/30 px-3 py-2 text-xs text-ink-muted">
              <summary className="cursor-pointer font-medium text-navy">
                Lihat teks hasil pembacaan PDF (lokal)
              </summary>
              <pre className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-ink-muted">
                {rawSnippet}
              </pre>
            </details>
          ) : null}

          <p className="font-body text-xs text-ink-muted">
            Identitas pribadi (nama, email, HP, alamat) sengaja diabaikan. Kamu
            masih bisa mengubah semua bidang setelah diterapkan.
          </p>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="inline-flex min-h-11 items-center rounded-pill border border-line bg-white px-4 font-body text-xs font-semibold text-navy hover:bg-cloud"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-action px-5 font-body text-xs font-semibold text-white transition-all hover:bg-action-hover active:scale-[0.98]"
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

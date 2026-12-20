"use client";

import Link from "next/link";
import { Check, Pencil, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";

import { EvidenceText, type Highlight } from "@/components/domain/evidence-text";
import { StatusChip } from "@/components/domain/status-chip";
import { Button } from "@/components/ui/button";
import type { Correction, RequirementsResult } from "@/lib/api/client";
import {
  DATE_FIELDS,
  LIST_FIELDS,
  MAX_CORRECTIONS,
  NUMBER_FIELDS,
  buildCorrections,
  displayValue,
  fieldEntries,
  inputValueOf,
  parseInput,
  quoteOf,
  statusMeta,
  type FieldName,
} from "@/lib/api/fields";
import { cn } from "@/lib/utils";

export function HasilView({
  result,
  sourceText,
  pipelineVersion,
  costUsd,
  latencyMs,
  signedIn,
  signInHref,
  onConfirm,
  confirming,
  confirmed,
}: {
  result: RequirementsResult;
  sourceText?: string;
  pipelineVersion: string;
  costUsd?: number;
  latencyMs?: number | null;
  signedIn: boolean;
  signInHref: string;
  onConfirm: (corrections: Correction[]) => Promise<void>;
  confirming: boolean;
  confirmed: boolean;
}) {
  const [draft, setDraft] = useState<Partial<Record<FieldName, unknown>>>({});
  const [editing, setEditing] = useState<FieldName | null>(null);
  const [raw, setRaw] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [tab, setTab] = useState<"syarat" | "teks">("syarat");
  const [error, setError] = useState<string | null>(null);

  const entries = useMemo(() => fieldEntries(result), [result]);
  const corrections = useMemo(
    () => buildCorrections(result, draft),
    [result, draft],
  );

  const highlights = useMemo<Highlight[]>(() => {
    if (!sourceText) return [];
    const seen = new Set<string>();
    const spans: Highlight[] = [];
    for (const { name, field } of entries) {
      for (const evidence of field.evidence ?? []) {
        const quote = evidence.quote ?? "";
        if (!quote.trim() || seen.has(`${name}:${quote}`)) continue;
        let start = evidence.start ?? -1;
        let end = evidence.end ?? -1;
        if (
          start < 0 ||
          end <= start ||
          end > sourceText.length ||
          sourceText.slice(start, end) !== quote
        ) {
          const found = sourceText.indexOf(quote);
          if (found < 0) continue;
          start = found;
          end = found + quote.length;
        }
        seen.add(`${name}:${quote}`);
        spans.push({ id: name, start, end });
      }
    }
    return spans;
  }, [entries, sourceText]);

  function startEdit(name: FieldName) {
    const current =
      name in draft ? { value: draft[name] } : { value: result[name]?.value };
    setEditing(name);
    setRaw(inputValueOf(name, current));
    setError(null);
  }

  function saveEdit() {
    if (!editing) return;
    const parsed = parseInput(editing, raw);
    if (
      (editing === "deadline" || editing === "start_date") &&
      parsed !== null &&
      !/^\d{4}-\d{2}-\d{2}$/.test(String(parsed))
    ) {
      setError("Pakai format tanggal YYYY-MM-DD, ya.");
      return;
    }
    setDraft((current) => ({ ...current, [editing]: parsed }));
    setEditing(null);
    setRaw("");
    setError(null);
  }

  function resetDraft() {
    setDraft({});
    setEditing(null);
    setError(null);
  }

  function fieldFor(name: FieldName) {
    const original = result[name] ?? {};
    if (!(name in draft)) return original;
    const value = draft[name] ?? null;
    return {
      ...original,
      value,
      status: value === null ? "tidak_disebutkan" : "ditemukan",
    } as typeof original;
  }

  const syaratPanel = (
    <div className="flex flex-col gap-3">
      {draft && Object.keys(draft).length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-cloud px-4 py-3">
          <p className="font-body text-sm text-ink">
            {Object.keys(draft).length} bidang kamu ubah. Perubahan dikirim saat
            kamu menekan Konfirmasi.
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={resetDraft}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Batalkan ubahan
          </Button>
        </div>
      ) : null}

      {entries.map(({ name, label, field }) => {
        const effective = fieldFor(name);
        const meta = statusMeta(effective.status);
        const quote = quoteOf(field);
        const edited = name in draft;

        return (
          <article
            key={name}
            data-testid="field-card"
            onMouseEnter={() => setActive(name)}
            onFocus={() => setActive(name)}
            className={cn(
              "flex flex-col gap-2 rounded-lg border bg-white p-4",
              active === name ? "border-blue" : "border-line",
            )}
          >
            <header className="flex items-start justify-between gap-2">
              <p className="font-mono text-xs tracking-wide text-ink-muted">
                {label}
              </p>
              <div className="flex items-center gap-2">
                {edited ? (
                  <span className="font-body text-xs font-semibold text-action">
                    Diubah
                  </span>
                ) : null}
                <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
              </div>
            </header>

            {editing === name ? (
              <div className="flex flex-col gap-2">
                <label className="sr-only" htmlFor={`edit-${name}`}>
                  Nilai baru untuk {label}
                </label>
                <input
                  id={`edit-${name}`}
                  type={
                    DATE_FIELDS.has(name)
                      ? "date"
                      : NUMBER_FIELDS.has(name)
                        ? "number"
                        : "text"
                  }
                  inputMode={NUMBER_FIELDS.has(name) ? "decimal" : undefined}
                  step={name === "min_gpa" ? "0.01" : undefined}
                  value={raw}
                  onChange={(event) => setRaw(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      saveEdit();
                    }
                    if (event.key === "Escape") setEditing(null);
                  }}
                  className="min-h-11 w-full rounded-md border border-line-strong bg-white px-3 font-body text-base text-ink"
                />
                <p className="font-body text-xs text-ink-muted">
                  {LIST_FIELDS.has(name)
                    ? "Pisahkan dengan koma. Kosongkan untuk menghapus."
                    : "Kosongkan untuk menandai tidak disebutkan."}
                </p>
                {error ? (
                  <p role="alert" className="font-body text-xs text-danger">
                    {error}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" onClick={saveEdit}>
                    <Check className="size-4" aria-hidden="true" />
                    Simpan
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditing(null);
                      setError(null);
                    }}
                  >
                    Batal
                  </Button>
                </div>
              </div>
            ) : (
              <p className="font-head text-lg leading-snug text-navy">
                {displayValue(effective)}
              </p>
            )}

            {quote ? (
              <button
                type="button"
                onClick={() => {
                  setActive(name);
                  setTab("teks");
                }}
                className="min-h-11 rounded-md border-l-2 border-sky pl-3 text-left font-body text-sm text-ink-muted hover:text-navy"
              >
                “{quote}”
              </button>
            ) : null}

            {editing !== name ? (
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => startEdit(name)}
                  aria-label={`Ubah ${label}`}
                  className="px-2"
                >
                  <Pencil className="size-4" aria-hidden="true" />
                  Ubah
                </Button>
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );

  const teksPanel = sourceText ? (
    <div className="rounded-lg border border-line bg-white p-4">
      <p className="mb-2 font-mono text-xs tracking-wide text-ink-muted">
        Teks yang kamu tempel
      </p>
      <EvidenceText
        text={sourceText}
        highlights={highlights}
        activeId={active}
        onHighlightFocus={setActive}
      />
    </div>
  ) : (
    <div className="rounded-lg border border-dashed border-line-strong bg-white p-4">
      <p className="font-body text-sm text-ink-muted">
        Teks sumber tidak tersimpan di server. Tempel ulang lowongan yang sama
        untuk melihat sorotan kutipan.
      </p>
    </div>
  );

  return (
    <section className="flex flex-col gap-4 pb-28">
      <header className="flex flex-col gap-1">
        <p className="font-mono text-xs tracking-wide text-ink-muted">
          Lembar bedah · pipeline {pipelineVersion}
          {typeof costUsd === "number" ? ` · $${costUsd.toFixed(4)}` : ""}
          {latencyMs ? ` · ${latencyMs} ms` : ""}
        </p>
        <h1 className="font-head text-3xl text-navy">
          {displayValue(result.position ?? {}) === "—"
            ? "Hasil baca lowongan"
            : displayValue(result.position)}
        </h1>
        <p className="max-w-prose font-body text-sm text-ink-muted">
          Periksa tiap bidang. Kutipan di kanan adalah bukti dari teksmu; klik
          kutipan untuk menyorotnya.
        </p>
      </header>

      <div className="flex gap-2 lg:hidden" role="tablist" aria-label="Tampilan">
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "syarat"}
          variant={tab === "syarat" ? "primary" : "outline"}
          onClick={() => setTab("syarat")}
        >
          Syarat
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "teks"}
          variant={tab === "teks" ? "primary" : "outline"}
          onClick={() => setTab("teks")}
          disabled={!sourceText}
        >
          Teks
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[55%_45%]">
        <div className={cn("min-w-0", tab === "teks" ? "hidden lg:block" : "")}>
          {syaratPanel}
        </div>
        <div className={cn("min-w-0", tab === "syarat" ? "hidden lg:block" : "")}>
          <div className="lg:sticky lg:top-6">{teksPanel}</div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-16 z-40 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:bottom-0">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <p className="font-body text-xs text-ink-muted" aria-live="polite">
            {corrections.length > 0
              ? `${corrections.length} koreksi siap disimpan.`
              : "Tidak ada koreksi. Kamu bisa langsung konfirmasi."}
          </p>
          {confirmed ? (
            <Link
              href="/papan"
              className="inline-flex min-h-11 items-center rounded-md bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
            >
              Lihat papan lamaran
            </Link>
          ) : signedIn ? (
            <Button
              type="button"
              onClick={() => void onConfirm(corrections)}
              disabled={confirming || corrections.length > MAX_CORRECTIONS}
              aria-busy={confirming}
            >
              {confirming ? "Menyimpan…" : "Konfirmasi hasil"}
            </Button>
          ) : (
            <Link
              href={signInHref}
              className="inline-flex min-h-11 items-center rounded-md bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
            >
              Masuk untuk menyimpan
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
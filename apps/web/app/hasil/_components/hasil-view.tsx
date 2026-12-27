"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileText,
  MapPin,
  Pencil,
  Quote,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { EvidenceText, type Highlight } from "@/components/domain/evidence-text";
import { StatusChip } from "@/components/domain/status-chip";
import { Button } from "@/components/ui/button";
import type { Correction, FieldView, RequirementsResult } from "@/lib/api/client";
import {
  DATE_FIELDS,
  FIELD_GROUPS,
  FIELD_LABELS,
  LIST_FIELDS,
  MAX_CORRECTIONS,
  NUMBER_FIELDS,
  PROGRAM_TYPE_LABELS,
  buildCorrections,
  effectiveJobType,
  fieldEntries,
  formatFieldValue,
  inputValueOf,
  listItemsOf,
  parseInput,
  quoteOf,
  statusMeta,
  summarizeFields,
  type FieldName,
  type ValidJobType,
} from "@/lib/api/fields";
import { cn } from "@/lib/utils";

type FilterKey = "all" | "ditemukan" | "ambigu" | "tidak_disebutkan";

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
  notice,
  initialDraft,
  onDraftChange,
}: {
  result: RequirementsResult;
  sourceText?: string;
  pipelineVersion: string;
  costUsd?: number;
  latencyMs?: number | null;
  signedIn: boolean;
  signInHref: string;
  onConfirm: (corrections: Correction[], jobType: ValidJobType) => Promise<void>;
  confirming: boolean;
  confirmed: boolean;
  notice?: ReactNode;
  initialDraft?: Partial<Record<FieldName, unknown>>;
  onDraftChange?: (draft: Partial<Record<FieldName, unknown>>) => void;
}) {
  const [draft, setDraft] = useState<Partial<Record<FieldName, unknown>>>(
    () => initialDraft ?? {},
  );
  const [editing, setEditing] = useState<FieldName | null>(null);
  const [raw, setRaw] = useState("");
  const [active, setActive] = useState<FieldName | null>(null);
  const [tab, setTab] = useState<"syarat" | "teks">("syarat");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<FieldName | null>(null);

  const sourcePanelRef = useRef<HTMLDivElement | null>(null);
  const cardsPanelRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    onDraftChange?.(draft);
  }, [draft, onDraftChange]);

  const entries = useMemo(() => fieldEntries(result), [result]);
  const entryMap = useMemo(
    () => new Map(entries.map((entry) => [entry.name, entry])),
    [entries],
  );
  const corrections = useMemo(
    () => buildCorrections(result, draft),
    [result, draft],
  );
  const summary = useMemo(() => summarizeFields(result, draft), [result, draft]);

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
    return spans.sort((a, b) => a.start - b.start);
  }, [entries, sourceText]);

  const orderedHighlightIds = useMemo<FieldName[]>(() => {
    const seen = new Set<FieldName>();
    const ids: FieldName[] = [];
    for (const span of highlights) {
      const id = span.id as FieldName;
      if (!seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
    return ids;
  }, [highlights]);

  function effectiveField(name: FieldName): FieldView {
    const original = result[name] ?? { status: "tidak_disebutkan" as const };
    if (!(name in draft)) return original;
    const value = draft[name] ?? null;
    return {
      ...original,
      value,
      status: value === null ? "tidak_disebutkan" : "ditemukan",
    };
  }

  function isFieldEdited(name: FieldName): boolean {
    if (!(name in draft)) return false;
    const original = result[name]?.value ?? null;
    const next = draft[name] === "" ? null : (draft[name] ?? null);
    return JSON.stringify(original) !== JSON.stringify(next);
  }

  function scrollMarkIntoView(name: FieldName) {
    const mark = sourcePanelRef.current?.querySelector<HTMLElement>(
      `mark[data-highlight-id="${name}"]`,
    );
    mark?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }

  function scrollCardIntoView(name: FieldName) {
    const card = cardsPanelRef.current?.querySelector<HTMLElement>(
      `[data-field="${name}"]`,
    );
    card?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }

  function activateFromCardQuote(name: FieldName) {
    setActive(name);
    setTab("teks");
    scrollMarkIntoView(name);
  }

  function activateFromHighlightClick(id: string) {
    const name = id as FieldName;
    setActive(name);
    const status = effectiveField(name).status ?? "tidak_disebutkan";
    if (filter !== "all" && filter !== status) {
      setFilter("all");
    }
    window.requestAnimationFrame(() => {
      scrollCardIntoView(name);
    });
  }

  function stepHighlight(direction: -1 | 1) {
    if (orderedHighlightIds.length === 0) return;
    const currentIndex = active ? orderedHighlightIds.indexOf(active) : -1;
    const nextIndex =
      currentIndex < 0
        ? direction === 1
          ? 0
          : orderedHighlightIds.length - 1
        : (currentIndex + direction + orderedHighlightIds.length) %
          orderedHighlightIds.length;
    const nextId = orderedHighlightIds[nextIndex];
    setActive(nextId);
    scrollMarkIntoView(nextId);
  }

  function startEdit(name: FieldName) {
    const current =
      name in draft ? { value: draft[name] } : { value: result[name]?.value };
    setEditing(name);
    setRaw(inputValueOf(name, current));
    setError(null);
    setActive(name);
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

  function undoField(name: FieldName) {
    setDraft((current) => {
      const next = { ...current };
      delete next[name];
      return next;
    });
    if (editing === name) {
      setEditing(null);
      setError(null);
    }
  }

  function resetDraft() {
    setDraft({});
    setEditing(null);
    setError(null);
  }

  function copyFieldValue(name: FieldName) {
    const formatted = formatFieldValue(name, effectiveField(name));
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(formatted).catch(() => {});
    }
    setCopiedField(name);
    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedField((current) => (current === name ? null : current));
    }, 1800);
  }

  const positionField = effectiveField("position");
  const companyField = effectiveField("company");
  const locationField = effectiveField("location");
  const workModeField = effectiveField("work_mode");
  const durationField = effectiveField("duration_months");
  const deadlineField = effectiveField("deadline");

  const headline =
    positionField.value && String(positionField.value).trim()
      ? formatFieldValue("position", positionField)
      : "Hasil baca lowongan";
  const companyName =
    companyField.value && String(companyField.value).trim()
      ? formatFieldValue("company", companyField)
      : null;

  const snapshotPills = [
    locationField.value
      ? {
          key: "location",
          Icon: MapPin,
          label: formatFieldValue("location", locationField),
          highlight: false,
        }
      : null,
    workModeField.value
      ? {
          key: "work_mode",
          Icon: Briefcase,
          label: formatFieldValue("work_mode", workModeField),
          highlight: false,
        }
      : null,
    durationField.value
      ? {
          key: "duration_months",
          Icon: Clock,
          label: formatFieldValue("duration_months", durationField),
          highlight: false,
        }
      : null,
    deadlineField.value
      ? {
          key: "deadline",
          Icon: Calendar,
          label: `Tenggat ${formatFieldValue("deadline", deadlineField)}`,
          highlight: true,
        }
      : null,
  ].filter(Boolean) as {
    key: string;
    Icon: typeof MapPin;
    label: string;
    highlight: boolean;
  }[];

  const coveragePct = Math.round((summary.found / summary.total) * 100);
  const activeHighlightIndex = active
    ? orderedHighlightIds.indexOf(active)
    : -1;

  const filterOptions: {
    key: FilterKey;
    label: string;
    count: number;
    warn?: boolean;
  }[] = [
    { key: "all", label: "Semua", count: summary.total },
    { key: "ditemukan", label: "Ditemukan", count: summary.found },
    {
      key: "ambigu",
      label: "Perlu dicek",
      count: summary.ambiguous,
      warn: summary.ambiguous > 0,
    },
    {
      key: "tidak_disebutkan",
      label: "Belum disebutkan",
      count: summary.missing,
    },
  ];

  const visibleGroups = FIELD_GROUPS.map((group) => {
    const items = group.fields
      .map((name) => entryMap.get(name))
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
      .filter(({ name }) => {
        if (filter === "all") return true;
        const status = effectiveField(name).status ?? "tidak_disebutkan";
        return status === filter;
      });
    return { ...group, items };
  }).filter((group) => group.items.length > 0);

  const teksPanel = sourceText ? (
    <div
      ref={sourcePanelRef}
      className="overflow-hidden rounded-lg border border-line bg-white shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-cloud/70 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <FileText
            className="size-4 shrink-0 text-action"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <p className="font-mono text-xs font-medium text-navy">
            Teks yang kamu tempel
          </p>
          <span className="rounded-pill bg-white px-2 py-0.5 font-mono text-xs text-ink-muted">
            {highlights.length} kutipan
          </span>
        </div>

        {orderedHighlightIds.length > 0 ? (
          <div className="flex items-center gap-1">
            <span className="mr-1 font-mono text-xs text-ink-muted">
              {activeHighlightIndex >= 0
                ? `${activeHighlightIndex + 1}/${orderedHighlightIds.length}`
                : `0/${orderedHighlightIds.length}`}
            </span>
            <button
              type="button"
              onClick={() => stepHighlight(-1)}
              aria-label="Kutipan sebelumnya"
              className="inline-flex size-11 items-center justify-center rounded-sm border border-line bg-white text-navy transition-colors hover:bg-cloud"
            >
              <ChevronUp className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => stepHighlight(1)}
              aria-label="Kutipan berikutnya"
              className="inline-flex size-11 items-center justify-center rounded-sm border border-line bg-white text-navy transition-colors hover:bg-cloud"
            >
              <ChevronDown className="size-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      <div className="paper-ruled max-h-[58vh] overflow-y-auto border-l-4 border-sky px-5 py-4">
        <EvidenceText
          text={sourceText}
          highlights={highlights}
          activeId={active}
          onHighlightFocus={(id) => setActive(id as FieldName)}
          onHighlightClick={activateFromHighlightClick}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-cloud/50 px-4 py-2.5">
        {active ? (
          <>
            <p className="min-w-0 font-body text-xs text-navy">
              <span className="font-mono text-ink-muted">Sorotan aktif: </span>
              <span className="font-semibold">{FIELD_LABELS[active]}</span>
              <span className="text-ink-muted"> · </span>
              <span className="break-words">
                {formatFieldValue(active, effectiveField(active))}
              </span>
            </p>
            <button
              type="button"
              onClick={() => {
                setTab("syarat");
                startEdit(active);
                window.requestAnimationFrame(() => scrollCardIntoView(active));
              }}
              className="inline-flex min-h-11 items-center gap-1 rounded-sm px-2.5 font-body text-xs font-semibold text-action transition-colors hover:bg-white"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              Ubah bidang ini
            </button>
          </>
        ) : (
          <p className="font-body text-xs text-ink-muted">
            Klik sorotan biru atau kutipan di kartu untuk mencocokkan bukti di
            teks asli.
          </p>
        )}
      </div>
    </div>
  ) : (
    <div className="flex flex-col items-start gap-4 rounded-lg border border-dashed border-line-strong bg-white p-5">
      <div className="flex items-center gap-3">
        <Image
          src="/images/mascot/owl-vault.jpg"
          alt="Maskot menjaga privasi teks lowongan"
          width={64}
          height={64}
          className="size-16 shrink-0 rounded-md border border-line object-cover"
        />
        <div>
          <p className="font-head text-sm text-navy">
            Teks sumber tidak disimpan di server
          </p>
          <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
            Kutipan tetap tercatat pada kartu di sebelah. Tempel ulang lowongan
            yang sama bila ingin melihat sorotan penuh, atau atur izin simpan di{" "}
            <Link href="/akun" className="font-semibold text-action underline">
              halaman Akun
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );

  const syaratPanel = (
    <div ref={cardsPanelRef} className="flex flex-col gap-5">
      <div
        role="group"
        aria-label="Saring bidang berdasarkan status"
        className="flex flex-wrap gap-2"
      >
        {filterOptions.map((option) => {
          const selected = filter === option.key;
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={selected}
              onClick={() => setFilter(option.key)}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                selected
                  ? "border-navy bg-navy text-white"
                  : option.warn
                    ? "border-warn/30 bg-warn-bg text-warn hover:border-warn"
                    : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-navy",
              )}
            >
              <span>{option.label}</span>
              <span
                className={cn(
                  "rounded-pill px-1.5 py-0.5 font-mono text-xs",
                  selected
                    ? "bg-navy-2 text-sky"
                    : option.warn
                      ? "bg-white/80 text-warn"
                      : "bg-cloud text-ink-muted",
                )}
              >
                {option.count}
              </span>
            </button>
          );
        })}
      </div>

      {summary.edited > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-blue/30 bg-white px-4 py-3 shadow-card">
          <p className="font-body text-sm text-navy">
            <span className="font-semibold">{summary.edited} bidang</span> kamu
            ubah. Perubahan disimpan saat kamu menekan Konfirmasi hasil.
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={resetDraft}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Batalkan semua
          </Button>
        </div>
      ) : null}

      {visibleGroups.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong bg-white p-5">
          <p className="font-head text-base text-navy">
            Tidak ada bidang di kategori ini
          </p>
          <p className="font-body text-sm text-ink-muted">
            Semua bidang sudah masuk kategori lain. Kamu bisa menampilkan ulang
            semua 17 bidang.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setFilter("all")}
          >
            Tampilkan semua bidang
          </Button>
        </div>
      ) : (
        visibleGroups.map((group) => (
          <section key={group.key} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-head text-base text-navy">
                    {group.title}
                  </h2>
                  <span className="rounded-pill bg-white px-2 py-0.5 font-mono text-xs text-ink-muted">
                    {group.items.length}
                  </span>
                </div>
                <p className="mt-0.5 font-body text-xs text-ink-muted">
                  {group.subtitle}
                </p>
              </div>
              {group.usedForEligibility ? (
                <span className="inline-flex items-center gap-1 rounded-pill bg-navy px-2.5 py-1 font-mono text-xs text-sky">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Dipakai cek kelayakan
                </span>
              ) : null}
            </div>

            <div className="flex flex-col gap-3">
              {group.items.map(({ name, label, field }) => {
                const effective = effectiveField(name);
                const status = effective.status ?? "tidak_disebutkan";
                const meta = statusMeta(status);
                const quote = quoteOf(field);
                const edited = isFieldEdited(name);
                const isEditingThis = editing === name;
                const isMissing = status === "tidak_disebutkan";
                const isAmbiguous = status === "ambigu";
                const isActive = active === name;
                const listItems = LIST_FIELDS.has(name)
                  ? listItemsOf(name, effective)
                  : null;
                const formatted = formatFieldValue(name, effective);

                return (
                  <article
                    key={name}
                    data-testid="field-card"
                    data-field={name}
                    data-status={status}
                    onMouseEnter={() => setActive(name)}
                    onFocus={() => setActive(name)}
                    className={cn(
                      "flex flex-col gap-2.5 rounded-md border p-4 transition-colors",
                      isMissing && !isEditingThis
                        ? "border-dashed border-line-strong bg-white/85"
                        : "bg-white shadow-card",
                      isActive
                        ? "border-blue ring-1 ring-blue/25"
                        : isAmbiguous && !isEditingThis
                          ? "border-warn/45 border-l-4 border-l-warn"
                          : !isMissing
                            ? "border-line"
                            : "",
                    )}
                  >
                    <header className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-mono text-xs tracking-wide text-ink-muted">
                        {label}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {edited ? (
                          <span className="rounded-pill bg-cloud px-2 py-0.5 font-body text-xs font-semibold text-action">
                            Diubah
                          </span>
                        ) : null}
                        <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                      </div>
                    </header>

                    {isEditingThis && !confirmed ? (
                      <div className="flex flex-col gap-2.5">
                        <label className="sr-only" htmlFor={`edit-${name}`}>
                          Nilai baru untuk {label}
                        </label>
                        {name === "work_mode" ? (
                          <select
                            id={`edit-${name}`}
                            value={raw}
                            onChange={(event) => setRaw(event.target.value)}
                            autoFocus
                            className="min-h-11 w-full rounded-sm border border-line-strong bg-white px-3 font-body text-base text-ink"
                          >
                            <option value="">Tidak disebutkan</option>
                            <option value="onsite">Onsite (WFO)</option>
                            <option value="hybrid">Hybrid</option>
                            <option value="remote">Remote (WFH)</option>
                          </select>
                        ) : name === "program_type" ? (
                          <select
                            id={`edit-${name}`}
                            value={raw}
                            onChange={(event) => setRaw(event.target.value)}
                            autoFocus
                            className="min-h-11 w-full rounded-sm border border-line-strong bg-white px-3 font-body text-base text-ink"
                          >
                            <option value="">Tidak disebutkan</option>
                            {Object.entries(PROGRAM_TYPE_LABELS).map(
                              ([val, textLabel]) => (
                                <option key={val} value={val}>
                                  {textLabel}
                                </option>
                              ),
                            )}
                          </select>
                        ) : (
                          <input
                            id={`edit-${name}`}
                            type={
                              DATE_FIELDS.has(name)
                                ? "date"
                                : NUMBER_FIELDS.has(name)
                                  ? "number"
                                  : "text"
                            }
                            inputMode={
                              NUMBER_FIELDS.has(name) ? "decimal" : undefined
                            }
                            step={name === "min_gpa" ? "0.01" : undefined}
                            value={raw}
                            onChange={(event) => setRaw(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                saveEdit();
                              }
                              if (event.key === "Escape") {
                                setEditing(null);
                                setError(null);
                              }
                            }}
                            autoFocus
                            className="min-h-11 w-full rounded-sm border border-line-strong bg-white px-3 font-body text-base text-ink"
                          />
                        )}
                        <p className="font-body text-xs text-ink-muted">
                          {LIST_FIELDS.has(name)
                            ? "Pisahkan dengan koma. Kosongkan untuk menandai belum disebutkan."
                            : name === "min_semester"
                              ? "Isi angka semester (mis. 5) atau tulis akhir. Kosongkan untuk menghapus."
                              : "Kosongkan untuk menandai tidak disebutkan."}
                        </p>
                        {error ? (
                          <p
                            role="alert"
                            className="font-body text-xs font-medium text-danger"
                          >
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
                    ) : isMissing ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="font-body text-sm text-ink-muted">
                          Tidak ada di lowongan. Isi sendiri bila kamu tahu.
                        </p>
                        {!confirmed ? (
                          <div className="flex items-center gap-1">
                            {edited ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => undoField(name)}
                                aria-label={`Urungkan ubahan ${label}`}
                              >
                                <RotateCcw className="size-4" aria-hidden="true" />
                                Urungkan
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => startEdit(name)}
                              aria-label={`Ubah ${label}`}
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                              Isi sendiri
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <>
                        {listItems ? (
                          <div className="flex flex-wrap gap-1.5">
                            {listItems.map((item) => (
                              <span
                                key={item}
                                className="rounded-pill border border-line bg-cloud px-2.5 py-1 font-body text-sm font-medium text-navy"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(name)}
                            title="Klik untuk mengubah di tempat"
                            className="min-h-11 w-fit max-w-full rounded-sm text-left font-head text-lg leading-snug break-words text-navy transition-colors hover:text-action"
                          >
                            {formatted}
                          </button>
                        )}

                        {isAmbiguous ? (
                          <div className="flex items-start gap-2 rounded-sm bg-warn-bg px-3 py-2 text-warn">
                            <AlertTriangle
                              className="mt-0.5 size-4 shrink-0"
                              aria-hidden="true"
                            />
                            <p className="font-body text-xs font-medium leading-relaxed">
                              Kami kurang yakin soal bagian ini. Cek dan
                              perbaiki bila perlu.
                            </p>
                          </div>
                        ) : null}

                        {quote ? (
                          <button
                            type="button"
                            onClick={() => activateFromCardQuote(name)}
                            className="flex min-h-11 items-start gap-2 rounded-sm border-l-2 border-sky bg-cloud/55 px-3 py-2 text-left font-mono text-xs leading-relaxed text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
                          >
                            <Quote
                              className="mt-0.5 size-3.5 shrink-0 text-blue"
                              aria-hidden="true"
                            />
                            <span className="break-words">“{quote}”</span>
                          </button>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => startEdit(name)}
                            aria-label={`Ubah ${label}`}
                            className="px-2.5 text-xs"
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => copyFieldValue(name)}
                            aria-label={`Salin ${label}`}
                            className="px-2.5 text-xs text-ink-muted hover:text-navy"
                          >
                            {copiedField === name ? (
                              <>
                                <Check
                                  className="size-3.5 text-ok"
                                  aria-hidden="true"
                                />
                                Tersalin
                              </>
                            ) : (
                              <>
                                <Copy className="size-3.5" aria-hidden="true" />
                                Salin
                              </>
                            )}
                          </Button>
                          {edited ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => undoField(name)}
                              aria-label={`Urungkan ubahan ${label}`}
                              className="px-2.5 text-xs text-action"
                            >
                              <RotateCcw
                                className="size-3.5"
                                aria-hidden="true"
                              />
                              Urungkan
                            </Button>
                          ) : null}
                        </div>
                      </>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-body text-sm font-medium text-ink-muted transition-colors hover:text-navy"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke beranda
        </Link>

        <ol
          aria-label="Tahap persiapan lamaran"
          className="hidden items-center gap-2 font-body text-xs sm:flex"
        >
          <li
            aria-current="step"
            className="inline-flex items-center gap-1.5 rounded-pill bg-navy px-3 py-1.5 font-semibold text-white"
          >
            <span className="font-mono text-sky">1</span>
            Lembar bedah
          </li>
          <li className="text-ink-muted" aria-hidden="true">
            →
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-white px-3 py-1.5 text-ink-muted">
            <span className="font-mono">2</span>
            Cek kelayakan
          </li>
          <li className="text-ink-muted" aria-hidden="true">
            →
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-white px-3 py-1.5 text-ink-muted">
            <span className="font-mono">3</span>
            Peta persiapan
          </li>
        </ol>

        <span className="rounded-pill bg-navy px-3 py-1 font-mono text-xs text-sky sm:hidden">
          Langkah 1 dari 3
        </span>
      </div>

      <header className="relative overflow-hidden rounded-lg bg-navy p-5 text-white shadow-card sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 size-4 border-t-2 border-r-2 border-sky/50"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-3 size-4 border-b-2 border-l-2 border-sky/50"
        />

        <div className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="font-mono text-xs tracking-wide text-sky">
              Lembar bedah · pipeline {pipelineVersion}
              {latencyMs ? ` · ${latencyMs} ms` : ""}
              {typeof costUsd === "number" && costUsd > 0
                ? ` · $${costUsd.toFixed(4)}`
                : ""}
            </p>
            <h1 className="font-head text-2xl leading-tight break-words text-white sm:text-3xl">
              {headline}
            </h1>
            {companyName ? (
              <p className="font-body text-base font-medium text-cloud">
                {companyName}
              </p>
            ) : null}

            {snapshotPills.length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-2">
                {snapshotPills.map(({ key, Icon, label, highlight }) => (
                  <span
                    key={key}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-pill px-3 py-1 font-body text-xs font-medium",
                      highlight
                        ? "bg-sky font-semibold text-navy"
                        : "border border-white/15 bg-navy-2 text-cloud",
                    )}
                  >
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    {label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-4 rounded-md border border-white/15 bg-navy-2 p-3.5 sm:min-w-72">
            <Image
              src="/images/mascot/hero-owl-dissect.jpg"
              alt="Maskot burung hantu membedah syarat lowongan"
              width={72}
              height={72}
              className="size-16 shrink-0 rounded-sm border border-white/15 object-cover sm:size-[72px]"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span
                  data-testid="hasil-coverage"
                  className="font-head text-lg text-white"
                >
                  {summary.found} / {summary.total}
                </span>
                <span className="font-mono text-xs text-sky">
                  {coveragePct}%
                </span>
              </div>
              <p className="font-body text-xs text-cloud">
                bidang terbaca dari lowongan
              </p>
              <div
                className="h-1.5 w-full overflow-hidden rounded-pill bg-navy"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-pill bg-sky transition-all duration-300"
                  style={{ width: `${coveragePct}%` }}
                />
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5 font-mono text-xs text-cloud">
                <span>{summary.ambiguous} perlu dicek</span>
                <span>{summary.missing} kosong</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {notice}

      <div
        className="grid grid-cols-2 gap-2 rounded-md border border-line bg-white p-1.5 lg:hidden"
        role="tablist"
        aria-label="Tampilan lembar bedah"
      >
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "syarat"}
          variant={tab === "syarat" ? "primary" : "ghost"}
          onClick={() => setTab("syarat")}
          className="w-full"
        >
          Syarat ({summary.total})
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "teks"}
          variant={tab === "teks" ? "primary" : "ghost"}
          onClick={() => setTab("teks")}
          disabled={!sourceText}
          className="w-full"
        >
          Teks asli ({highlights.length})
        </Button>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[44%_56%]">
        <div
          className={cn(
            "min-w-0 lg:sticky lg:top-20",
            tab === "syarat" ? "hidden lg:block" : "",
          )}
        >
          {teksPanel}
        </div>
        <div
          className={cn("min-w-0", tab === "teks" ? "hidden lg:block" : "")}
        >
          {syaratPanel}
        </div>
      </div>

      <p className="pt-2 text-center font-body text-xs text-ink-muted sm:hidden">
        Hasil ini alat bantu. Aturan resmi perusahaan dan kampusmu tetap yang
        berlaku.
      </p>

      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-white/95 px-4 py-2.5 shadow-float backdrop-blur sm:bottom-0 sm:px-6 sm:py-3">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <p
              className="font-body text-xs font-semibold text-navy"
              aria-live="polite"
            >
              {confirmed
                ? "Lembar bedah sudah dikonfirmasi."
                : corrections.length > 0
                  ? `${corrections.length} koreksi siap disimpan.`
                  : "Tidak ada koreksi. Kamu bisa langsung konfirmasi."}
            </p>
            <p className="hidden font-body text-xs text-ink-muted sm:block">
              Hasil ini alat bantu. Aturan resmi perusahaan dan kampusmu tetap
              yang berlaku.
            </p>
          </div>

          {confirmed ? (
            <Link
              href="/papan"
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
            >
              Lihat papan lamaran
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : signedIn ? (
            <Button
              type="button"
              onClick={() =>
                void onConfirm(corrections, effectiveJobType(result, draft))
              }
              disabled={confirming || corrections.length > MAX_CORRECTIONS}
              aria-busy={confirming}
              className="shrink-0 sm:min-w-44"
            >
              {confirming ? "Menyimpan…" : "Konfirmasi hasil"}
              {!confirming ? (
                <ArrowRight className="size-4" aria-hidden="true" />
              ) : null}
            </Button>
          ) : (
            <Link
              href={signInHref}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
            >
              Masuk untuk menyimpan
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

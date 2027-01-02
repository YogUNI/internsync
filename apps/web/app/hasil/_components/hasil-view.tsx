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
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  MapPin,
  Pencil,
  Quote,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Mascot } from "@/components/brand/mascot";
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
import type { SourceMode } from "@/lib/extraction/session-store";

type FilterKey = "all" | "ditemukan" | "ambigu" | "tidak_disebutkan";

const EASE_EDITORIAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

function safeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function HasilView({
  result,
  sourceText,
  sourceMode = "text",
  sourceUrl,
  posterDataUrl,
  posterName,
  postingId,
  pipelineVersion,
  costUsd,
  latencyMs,
  signedIn,
  signInHref,
  onConfirm,
  confirming,
  confirmed,
  justExtracted = false,
  notice,
  initialDraft,
  onDraftChange,
}: {
  result: RequirementsResult;
  sourceText?: string;
  sourceMode?: SourceMode;
  sourceUrl?: string;
  posterDataUrl?: string;
  posterName?: string;
  postingId?: string;
  pipelineVersion: string;
  costUsd?: number;
  latencyMs?: number | null;
  signedIn: boolean;
  signInHref: string;
  onConfirm: (
    corrections: Correction[],
    jobType: ValidJobType,
    shareToCommunity: boolean,
  ) => Promise<void>;
  confirming: boolean;
  confirmed: boolean;
  justExtracted?: boolean;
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
  const [heroPointerActive, setHeroPointerActive] = useState(false);
  const [celebrationDismissed, setCelebrationDismissed] = useState(false);
  const [shareToCommunity, setShareToCommunity] = useState(false);

  const showSuccessBanner = justExtracted && !celebrationDismissed && !confirmed;

  useEffect(() => {
    if (!showSuccessBanner) return;
    const timer = window.setTimeout(() => {
      setCelebrationDismissed(true);
    }, 7500);
    return () => window.clearTimeout(timer);
  }, [showSuccessBanner]);

  const reduced = useReducedMotion();
  const heroMouseX = useMotionValue(680);
  const heroMouseY = useMotionValue(110);
  const smoothHeroX = useSpring(heroMouseX, { stiffness: 180, damping: 28 });
  const smoothHeroY = useSpring(heroMouseY, { stiffness: 180, damping: 28 });
  const heroSpotlight = useMotionTemplate`radial-gradient(460px circle at ${smoothHeroX}px ${smoothHeroY}px, color-mix(in srgb, var(--sky) 18%, transparent) 0%, transparent 72%)`;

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
    if (confirmed) return;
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

  function handleHeroMouseMove(event: MouseEvent<HTMLElement>) {
    if (reduced) return;
    const rect = event.currentTarget.getBoundingClientRect();
    heroMouseX.set(event.clientX - rect.left);
    heroMouseY.set(event.clientY - rect.top);
    if (!heroPointerActive) setHeroPointerActive(true);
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

  const pillSpring = reduced
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 34 };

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

  const visibleGroups = FIELD_GROUPS.map((group, idx) => {
    const items = group.fields
      .map((name) => entryMap.get(name))
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
      .filter(({ name }) => {
        if (filter === "all") return true;
        const status = effectiveField(name).status ?? "tidak_disebutkan";
        return status === filter;
      });
    return { ...group, stepNumber: `0${idx + 1}`, items };
  }).filter((group) => group.items.length > 0);

  const safeUrl = safeExternalUrl(sourceUrl);
  const hasSourceVisual =
    sourceMode === "image" ? Boolean(posterDataUrl) : Boolean(sourceText);

  const teksPanel =
    sourceMode === "image" ? (
      posterDataUrl ? (
        <div
          ref={sourcePanelRef}
          className="overflow-hidden rounded-[24px] border border-line bg-white shadow-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-cloud/60 px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              <ImageIcon
                className="size-4 shrink-0 text-action"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <p className="font-mono text-xs font-medium text-navy">
                Poster lowongan
              </p>
              {posterName ? (
                <span className="max-w-[180px] truncate rounded-pill border border-line bg-white px-2.5 py-0.5 font-mono text-xs text-ink-muted">
                  {posterName}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex max-h-[58vh] items-center justify-center overflow-auto bg-cloud/25 p-4">
            {/* Local browser data URL preview — never uploaded to storage */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterDataUrl}
              alt={
                posterName
                  ? `Pratinjau poster ${posterName}`
                  : "Pratinjau poster lowongan magang"
              }
              className="max-h-[52vh] w-auto max-w-full rounded-xl border border-line object-contain shadow-card"
            />
          </div>

          <div className="border-t border-line bg-cloud/55 px-4 py-3 sm:px-5">
            <p className="font-body text-xs text-ink-muted">
              Pratinjau poster hanya tersimpan sementara di browsermu dan tidak
              diunggah ke penyimpanan server.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-[24px] border border-dashed border-line-strong bg-white p-5 shadow-card">
          <div className="flex items-center gap-3.5">
            <Mascot
              pose="kind"
              alt="Maskot INTERNSYNC menjaga privasi gambar poster"
              size={72}
              className="w-16 shrink-0"
            />
            <div>
              <p className="font-head text-sm font-semibold text-navy">
                Gambar poster tidak disimpan di server
              </p>
              <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
                Seluruh syarat dan kutipan teks yang terbaca dari poster tetap
                tersimpan rapi pada kartu di sebelah.
              </p>
            </div>
          </div>
        </div>
      )
    ) : sourceText ? (
      <div
        ref={sourcePanelRef}
        className="overflow-hidden rounded-[24px] border border-line bg-white shadow-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-cloud/60 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {sourceMode === "url" ? (
              <Link2
                className="size-4 shrink-0 text-action"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            ) : (
              <FileText
                className="size-4 shrink-0 text-action"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            )}
            <p className="font-mono text-xs font-medium text-navy">
              {sourceMode === "url"
                ? "Teks dari tautan publik"
                : "Teks yang kamu tempel"}
            </p>
            <span className="rounded-pill border border-line bg-white px-2.5 py-0.5 font-mono text-xs text-ink-muted">
              {highlights.length} kutipan
            </span>
            {safeUrl ? (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-8 max-w-[200px] items-center gap-1 truncate rounded-pill border border-line bg-white px-2.5 font-mono text-xs text-action transition-colors hover:border-action/40 hover:bg-cloud/40"
              >
                <span className="truncate">
                  {new URL(safeUrl).hostname.replace(/^www\./, "")}
                </span>
                <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
              </a>
            ) : null}
          </div>

          {orderedHighlightIds.length > 0 ? (
            <div className="flex items-center gap-1.5">
              <span className="mr-0.5 font-mono text-xs text-ink-muted">
                {activeHighlightIndex >= 0
                  ? `${activeHighlightIndex + 1}/${orderedHighlightIds.length}`
                  : `0/${orderedHighlightIds.length}`}
              </span>
              <button
                type="button"
                onClick={() => stepHighlight(-1)}
                aria-label="Kutipan sebelumnya"
                className="inline-flex size-11 items-center justify-center rounded-pill border border-line bg-white text-navy transition-colors hover:border-line-strong hover:bg-cloud"
              >
                <ChevronUp className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => stepHighlight(1)}
                aria-label="Kutipan berikutnya"
                className="inline-flex size-11 items-center justify-center rounded-pill border border-line bg-white text-navy transition-colors hover:border-line-strong hover:bg-cloud"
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-cloud/55 px-4 py-3 sm:px-5">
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
                className="inline-flex min-h-11 items-center gap-1 rounded-pill px-3 font-body text-xs font-semibold text-action transition-colors hover:bg-white"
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
      <div className="flex flex-col items-start gap-4 rounded-[24px] border border-dashed border-line-strong bg-white p-5 shadow-card">
        <div className="flex items-center gap-3.5">
          <Mascot
            pose="kind"
            alt="Maskot INTERNSYNC menjaga privasi teks lowongan"
            size={72}
            className="w-16 shrink-0"
          />
          <div>
            <p className="font-head text-sm font-semibold text-navy">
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
    <div ref={cardsPanelRef} className="flex flex-col gap-6">
      {/* Animated fresh-extraction celebration banner right above Ringkasan posisi */}
      <AnimatePresence>
        {showSuccessBanner ? (
          <motion.div
            key="hasil-success-banner"
            role="status"
            aria-live="polite"
            data-testid="hasil-success-banner"
            initial={
              reduced
                ? { opacity: 1, y: 0, scale: 1 }
                : { opacity: 0, y: -10, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, y: -8, scale: 0.98 }
            }
            transition={
              reduced
                ? { duration: 0 }
                : { duration: 0.35, ease: EASE_EDITORIAL }
            }
            className="relative overflow-hidden rounded-2xl border border-ok/35 bg-white p-4 shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="relative mt-0.5 flex size-9 shrink-0 items-center justify-center">
                  {!reduced ? (
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.7, opacity: 0.65 }}
                      animate={{ scale: 1.55, opacity: 0 }}
                      transition={{ duration: 0.75, ease: "easeOut" }}
                      className="pointer-events-none absolute inset-0 rounded-full bg-ok/30"
                    />
                  ) : null}
                  <motion.span
                    initial={reduced ? { scale: 1 } : { scale: 0.5 }}
                    animate={{ scale: 1 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 460, damping: 22 }
                    }
                    className="relative flex size-9 items-center justify-center rounded-full bg-ok text-white"
                  >
                    <Check className="size-4" strokeWidth={2.5} aria-hidden="true" />
                  </motion.span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <p className="font-head text-sm font-bold text-navy sm:text-base">
                    Lowongan berhasil dibedah!
                  </p>
                  <p className="font-body text-xs leading-relaxed text-ink-muted sm:text-sm">
                    {summary.found} dari {summary.total} syarat terbaca beserta
                    kutipannya. Cek ringkasan di bawah lalu tekan Konfirmasi
                    hasil.
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Tutup pemberitahuan berhasil"
                onClick={() => setCelebrationDismissed(true)}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-pill text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {!reduced ? (
              <motion.div
                aria-hidden="true"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: 7.5, ease: "linear" }}
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] origin-left bg-ok"
              />
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Sculpted segmented pill filter tray matching Landing Page 4-stage tabs */}
      <div
        role="group"
        aria-label="Saring bidang berdasarkan status"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-line bg-white/95 p-1.5 shadow-card sm:w-fit sm:rounded-pill"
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
                "relative inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3.5 font-body text-xs font-semibold transition-colors duration-200",
                selected
                  ? "text-white"
                  : option.warn
                    ? "bg-warn-bg text-warn hover:bg-warn-bg/80"
                    : "text-ink-muted hover:text-navy",
              )}
            >
              {selected ? (
                <motion.span
                  layoutId="hasil-filter-active-pill"
                  transition={pillSpring}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-pill bg-navy shadow-card"
                />
              ) : null}
              <span className="relative z-10">{option.label}</span>
              <span
                className={cn(
                  "relative z-10 rounded-pill px-1.5 py-0.5 font-mono text-xs",
                  selected
                    ? "bg-navy-2 text-sky"
                    : option.warn
                      ? "bg-white/85 text-warn"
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
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-action/30 bg-white px-4 py-3 shadow-card">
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
        <div className="flex flex-col items-start gap-3 rounded-[24px] border border-dashed border-line-strong bg-white p-6">
          <p className="font-head text-base font-semibold text-navy">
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
          <section key={group.key} className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-7 w-9 shrink-0 items-center justify-center rounded-pill border border-line bg-white font-mono text-xs font-medium text-action">
                  {group.stepNumber}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-head text-lg font-semibold tracking-tight text-navy">
                      {group.title}
                    </h2>
                    <span className="rounded-pill border border-line bg-white px-2 py-0.5 font-mono text-xs text-ink-muted">
                      {group.items.length}
                    </span>
                  </div>
                  <p className="mt-0.5 font-body text-xs text-ink-muted">
                    {group.subtitle}
                  </p>
                </div>
              </div>
              {group.usedForEligibility ? (
                <span className="inline-flex items-center gap-1.5 rounded-pill bg-navy px-3 py-1 font-mono text-xs text-sky">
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
                      "flex flex-col gap-2.5 rounded-2xl border p-4 transition-all duration-200 sm:p-5",
                      isMissing && !isEditingThis
                        ? "border-dashed border-line-strong bg-white/80"
                        : "bg-white shadow-card",
                      isActive
                        ? "border-action/65 ring-2 ring-action/15"
                        : isAmbiguous && !isEditingThis
                          ? "border-warn/45 border-l-4 border-l-warn"
                          : !isMissing
                            ? "border-line hover:border-line-strong"
                            : "",
                    )}
                  >
                    <header className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-mono text-xs font-medium tracking-wide text-ink-muted">
                        {label}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {edited ? (
                          <span className="rounded-pill bg-cloud px-2.5 py-0.5 font-body text-xs font-semibold text-action">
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
                            className="min-h-11 w-full rounded-md border border-line-strong bg-white px-3 font-body text-base text-ink"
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
                            className="min-h-11 w-full rounded-md border border-line-strong bg-white px-3 font-body text-base text-ink"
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
                            className="min-h-11 w-full rounded-md border border-line-strong bg-white px-3 font-body text-base text-ink"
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
                              aria-label={`Isi sendiri ${label}`}
                              className="rounded-pill"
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
                                className="rounded-pill border border-line bg-cloud px-3 py-1 font-body text-sm font-medium text-navy"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        ) : confirmed ? (
                          <p className="w-fit max-w-full font-head text-lg font-semibold leading-snug break-words text-navy">
                            {formatted}
                          </p>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(name)}
                            title="Klik untuk mengubah di tempat"
                            className="min-h-11 w-fit max-w-full rounded-sm text-left font-head text-lg font-semibold leading-snug break-words text-navy transition-colors hover:text-action"
                          >
                            {formatted}
                          </button>
                        )}

                        {isAmbiguous ? (
                          <div className="flex items-start gap-2 rounded-xl bg-warn-bg px-3.5 py-2.5 text-warn">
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
                            className="flex min-h-11 items-start gap-2 rounded-xl border-l-2 border-sky bg-cloud/55 px-3.5 py-2.5 text-left font-mono text-xs leading-relaxed text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
                          >
                            <Quote
                              className="mt-0.5 size-3.5 shrink-0 text-action"
                              aria-hidden="true"
                            />
                            <span className="break-words">“{quote}”</span>
                          </button>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {!confirmed ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => startEdit(name)}
                              aria-label={`Ubah ${label}`}
                              className="rounded-pill px-3 text-xs"
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                              Ubah
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => copyFieldValue(name)}
                            aria-label={`Salin ${label}`}
                            className="rounded-pill px-3 text-xs text-ink-muted hover:text-navy"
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
                          {!confirmed && edited ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => undoField(name)}
                              aria-label={`Urungkan ubahan ${label}`}
                              className="rounded-pill px-3 text-xs text-action"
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
      {/* Top breadcrumb + cohesive sculpted 3-step capsule track */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={signedIn ? "/beranda" : "/"}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-transparent px-3 font-body text-sm font-medium text-ink-muted transition-all hover:border-line hover:bg-white hover:text-navy hover:shadow-card"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke beranda
        </Link>

        <ol
          aria-label="Tahap persiapan lamaran"
          className="hidden items-center gap-1 rounded-pill border border-line bg-white/95 p-1 font-body text-xs shadow-card sm:flex"
        >
          <li
            aria-current="step"
            className="inline-flex items-center gap-1.5 rounded-pill bg-navy px-3.5 py-1.5 font-semibold text-white"
          >
            <span className="font-mono text-sky">01</span>
            Lembar bedah
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-ink-muted">
            <span className="font-mono">02</span>
            Cek kelayakan
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-ink-muted">
            <span className="font-mono">03</span>
            Peta persiapan
          </li>
        </ol>

        <span className="rounded-pill bg-navy px-3.5 py-1.5 font-mono text-xs text-sky sm:hidden">
          Langkah 1 dari 3
        </span>
      </div>

      {/* Sculpted Atmospheric Navy Hero matching Landing Page signature */}
      <motion.header
        initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          reduced ? { duration: 0 } : { duration: 0.45, ease: EASE_EDITORIAL }
        }
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={() => setHeroPointerActive(false)}
        className="relative overflow-hidden rounded-[28px] bg-navy p-6 text-white shadow-float sm:rounded-[32px] sm:p-8"
      >
        {/* Static atmospheric sky glow matching Landing ClosingCtaCard */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 56% 75% at 92% 45%, color-mix(in srgb, var(--sky) 17%, transparent) 0%, transparent 72%)",
          }}
        />
        {!reduced ? (
          <motion.div
            aria-hidden="true"
            style={{
              background: heroSpotlight,
              opacity: heroPointerActive ? 1 : 0,
            }}
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          />
        ) : null}

        <div className="relative z-10 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex min-w-0 flex-col gap-2.5">
            <p className="inline-flex w-fit items-center gap-2 font-mono text-xs tracking-wide text-sky">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-sky"
              />
              Lembar bedah · {summary.found} dari {summary.total} bidang terbaca
            </p>
            <h1 className="font-head text-2xl font-bold leading-[1.12] tracking-tight break-words text-white sm:text-4xl">
              {headline}
            </h1>
            {companyName ? (
              <p className="font-body text-base font-normal text-cloud sm:text-lg">
                {companyName}
              </p>
            ) : null}

            {snapshotPills.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-2">
                {snapshotPills.map(({ key, Icon, label, highlight }) => (
                  <span
                    key={key}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-pill px-3.5 py-1.5 font-body text-xs font-medium",
                      highlight
                        ? "bg-sky font-semibold text-navy"
                        : "border border-white/18 bg-white/10 text-cloud",
                    )}
                  >
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    {label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-navy-2/85 p-4 sm:min-w-76">
            <Mascot
              pose="curious"
              alt="Maskot INTERNSYNC memeriksa detail syarat lowongan"
              size={84}
              priority
              className="w-16 shrink-0 sm:w-20"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span
                  data-testid="hasil-coverage"
                  className="font-head text-xl font-bold text-white"
                >
                  {summary.found} / {summary.total}
                </span>
                <span className="font-mono text-xs font-medium text-sky">
                  {coveragePct}%
                </span>
              </div>
              <p className="font-body text-xs text-cloud">
                bidang terbaca dari lowongan
              </p>
              <div
                className="h-2 w-full overflow-hidden rounded-pill bg-navy"
                aria-hidden="true"
              >
                <motion.div
                  initial={reduced ? { width: `${coveragePct}%` } : { width: 0 }}
                  animate={{ width: `${coveragePct}%` }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { duration: 0.65, ease: EASE_EDITORIAL }
                  }
                  className="h-full rounded-pill bg-sky"
                />
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5 font-mono text-xs text-cloud">
                <span>{summary.ambiguous} perlu dicek</span>
                <span>{summary.missing} kosong</span>
              </div>
            </div>
          </div>
        </div>
      </motion.header>

      {notice}

      <div
        className="grid grid-cols-2 gap-1.5 rounded-pill border border-line bg-white p-1.5 shadow-card lg:hidden"
        role="tablist"
        aria-label="Tampilan lembar bedah"
      >
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "syarat"}
          variant={tab === "syarat" ? "primary" : "ghost"}
          onClick={() => setTab("syarat")}
          className="w-full rounded-pill"
        >
          Syarat ({summary.total})
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "teks"}
          variant={tab === "teks" ? "primary" : "ghost"}
          onClick={() => setTab("teks")}
          disabled={!hasSourceVisual}
          className="w-full rounded-pill"
        >
          {sourceMode === "image"
            ? "Poster asli"
            : `Teks asli (${highlights.length})`}
        </Button>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[44%_56%]">
        <div
          className={cn(
            "min-w-0 lg:sticky lg:top-24",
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

      {signedIn && !confirmed ? (
        <div className="rounded-2xl border border-line bg-white px-4 py-3.5 shadow-card sm:px-5">
          <label className="flex min-h-11 cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={shareToCommunity}
              onChange={(event) => setShareToCommunity(event.target.checked)}
              data-testid="share-community-checkbox"
              className="mt-1 size-5 shrink-0 cursor-pointer rounded border-line-strong text-action accent-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-body text-sm font-semibold text-navy">
                Bagikan lowongan publik ini ke Eksplor Magang (tanpa data pribadimu)
              </span>
              <span className="font-body text-xs leading-relaxed text-ink-muted">
                Opsional. Hanya ringkasan lowongan publik (posisi, perusahaan, syarat, dan tautan sumber) yang dibagikan agar mahasiswa lain terbantu. Profil dan akunmu tetap rahasia.
              </span>
            </span>
          </label>
        </div>
      ) : null}

      <details className="rounded-2xl border border-line bg-white/90 px-5 py-3 text-xs text-ink-muted">
        <summary className="cursor-pointer font-medium text-navy">
          Detail teknis pembacaan
        </summary>
        <p className="mt-2 font-mono text-xs text-ink-muted">
          Pipeline {pipelineVersion}
          {latencyMs ? ` · ${latencyMs} ms` : ""}
          {typeof costUsd === "number" && costUsd > 0
            ? ` · $${costUsd.toFixed(4)}`
            : ""}
        </p>
      </details>

      <p className="pt-2 text-center font-body text-xs text-ink-muted sm:hidden">
        Hasil ini alat bantu. Aturan resmi perusahaan dan kampusmu tetap yang
        berlaku.
      </p>

      {/* Sculpted floating confirmation capsule matching the floating AppHeader silhouette */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 px-4 sm:bottom-4 sm:px-6">
        <div className="pointer-events-auto mx-auto flex max-w-[1160px] items-center justify-between gap-3 rounded-2xl border border-line-strong/80 bg-white px-4 py-3 shadow-float sm:rounded-pill sm:px-6">
          <div className="flex min-w-0 flex-col gap-0.5">
            <p
              className="font-body text-xs font-semibold text-navy sm:text-sm"
              aria-live="polite"
            >
              {confirmed
                ? "Lembar bedah sudah dikonfirmasi."
                : corrections.length > 0
                  ? `${corrections.length} koreksi siap disimpan.`
                  : "Tidak ada koreksi. Kamu bisa langsung konfirmasi."}
            </p>
            <p className="hidden font-body text-xs text-ink-muted sm:block">
              {shareToCommunity && !confirmed
                ? "Lowongan publik ini akan ikut dibagikan ke Eksplor Magang (tanpa data pribadimu)."
                : "Hasil ini alat bantu. Aturan resmi perusahaan dan kampusmu tetap yang berlaku."}
            </p>
          </div>

          {confirmed ? (
            <div className="flex shrink-0 items-center gap-2">
              {postingId ? (
                <>
                  <Link
                    href="/papan"
                    className="hidden min-h-11 items-center rounded-pill border border-line bg-white px-4 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud sm:inline-flex"
                  >
                    Papan
                  </Link>
                  <Link
                    href={`/kelayakan/${postingId}`}
                    className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-action-hover active:translate-y-0"
                  >
                    Lanjut cek kelayakan
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </>
              ) : (
                <Link
                  href="/papan"
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-action-hover active:translate-y-0"
                >
                  Lihat papan lamaran
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          ) : signedIn ? (
            <Button
              type="button"
              onClick={() => {
                void Promise.resolve(
                  onConfirm(
                    corrections,
                    effectiveJobType(result, draft),
                    shareToCommunity,
                  ),
                ).catch(() => {});
              }}
              disabled={confirming || corrections.length > MAX_CORRECTIONS}
              aria-busy={confirming}
              className="shrink-0 rounded-pill px-6 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 sm:min-w-48"
            >
              {confirming ? "Menyimpan…" : "Konfirmasi hasil"}
              {!confirming ? (
                <ArrowRight className="size-4" aria-hidden="true" />
              ) : null}
            </Button>
          ) : (
            <Link
              href={signInHref}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-action-hover active:translate-y-0"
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

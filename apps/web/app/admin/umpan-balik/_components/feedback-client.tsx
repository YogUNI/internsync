"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Download,
  FileSearch,
  MessageSquare,
  Mic,
  RefreshCw,
  Search,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
  type FeedbackTargetType,
  buildSafeFeedbackCsv,
  fetchAdminFeedback,
  formatIdDateTime,
  formatIdInt,
  formatIdPercent,
} from "@/lib/api/admin";
import { problemMessage } from "@/lib/api/problem";
import { cn } from "@/lib/utils";

import { AdminPageHeader } from "../../_components/admin-shell";
import { useAdminToken } from "../../_components/use-admin-token";

const TARGET_LABELS: Record<FeedbackTargetType, string> = {
  assistant: "Asisten Percakapan",
  extraction: "Bedah Lowongan",
  eligibility: "Cek Kelayakan",
  practice: "Ruang Latihan",
};

const TARGET_ICONS: Record<FeedbackTargetType, typeof MessageSquare> = {
  assistant: MessageSquare,
  extraction: FileSearch,
  eligibility: ShieldCheck,
  practice: Mic,
};

const TARGET_ORDER: readonly FeedbackTargetType[] = [
  "assistant",
  "extraction",
  "eligibility",
  "practice",
];

type ParsedFeedbackNote = {
  chips: { label: string; value: string }[];
  prose: string | null;
};

const META_KEY_LABELS: Record<string, string> = {
  intent: "Intent",
  doc: "Dok KB",
  route: "Halaman",
  source: "Sumber",
};

function parseFeedbackNote(raw: string | null): ParsedFeedbackNote {
  if (!raw || !raw.trim()) {
    return { chips: [], prose: null };
  }
  const trimmed = raw.trim();
  const segments = trimmed.split("|").map((s) => s.trim()).filter(Boolean);
  const kvPairs = segments.filter((seg) => /^[a-z_]+:[^\s]+$/i.test(seg));
  if (kvPairs.length > 0 && kvPairs.length === segments.length) {
    const chips = kvPairs.map((pair) => {
      const idx = pair.indexOf(":");
      const key = pair.slice(0, idx).toLowerCase();
      const val = pair.slice(idx + 1);
      return {
        label: META_KEY_LABELS[key] ?? key,
        value: val === "none" ? "Umum" : val,
      };
    });
    return { chips, prose: null };
  }
  return { chips: [], prose: trimmed };
}

export function FeedbackClient() {
  const { token, ready } = useAdminToken();
  const { show } = useToast();

  const [targetType, setTargetType] = useState<"all" | FeedbackTargetType>("all");
  const [helpful, setHelpful] = useState<"all" | "true" | "false">("all");
  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 25;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchText);
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  const query = useQuery({
    queryKey: ["admin", "feedback", targetType, helpful, debouncedSearch, page],
    enabled: ready && Boolean(token),
    queryFn: ({ signal }) =>
      fetchAdminFeedback(
        token as string,
        {
          target_type: targetType,
          helpful,
          q: debouncedSearch,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        },
        signal,
      ),
  });

  const data = query.data;

  function handleExportCsv() {
    if (!data || data.items.length === 0) return;
    const csv = buildSafeFeedbackCsv(data.items);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `internsync-umpan-balik-anonim-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    show(`${formatIdInt(data.items.length)} baris umpan balik anonim diekspor ke CSV.`);
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Umpan Balik Anonim"
        description="Evaluasi kualitas tiap fitur dari penilaian mahasiswa. Seluruh catatan sudah disensor dari email, nomor ponsel, dan identitas akun."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              <RefreshCw
                className={cn(
                  "size-4",
                  query.isFetching && "animate-spin motion-reduce:animate-none",
                )}
                aria-hidden="true"
              />
              Muat ulang
            </Button>
            <Button
              type="button"
              disabled={!data || data.items.length === 0}
              onClick={handleExportCsv}
            >
              <Download className="size-4" aria-hidden="true" />
              Ekspor CSV Anonim
            </Button>
          </>
        }
      />

      {!ready || query.isLoading ? (
        <div className="space-y-5" aria-busy="true" aria-label="Memuat umpan balik anonim">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none"
              />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none" />
        </div>
      ) : query.isError ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-danger/30 bg-danger-bg p-5 text-danger sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm">{problemMessage(query.error)}</p>
          </div>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : data ? (
        <>
          {/* 4 Interactive Click-to-Filter Feature Satisfaction Cards */}
          <section
            aria-label="Ringkasan kepuasan per fitur"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            {TARGET_ORDER.map((tKey) => {
              const stats = data.summary.by_target[tKey] ?? {
                total: 0,
                helpful: 0,
                unhelpful: 0,
                helpful_pct: 0,
              };
              const Icon = TARGET_ICONS[tKey];
              const isSelected = targetType === tKey;
              return (
                <button
                  key={tKey}
                  type="button"
                  onClick={() => setTargetType(isSelected ? "all" : tKey)}
                  aria-pressed={isSelected}
                  className={cn(
                    "flex flex-col justify-between rounded-2xl border bg-white p-4 text-left shadow-1 transition-colors",
                    isSelected
                      ? "border-action ring-2 ring-action/25"
                      : "border-line-strong/80 hover:border-action/50 hover:bg-cloud/25",
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-body text-xs font-semibold text-ink-muted">
                      {TARGET_LABELS[tKey]}
                    </span>
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-xl",
                        isSelected
                          ? "bg-navy text-sky"
                          : "bg-cloud text-action",
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                  </div>

                  <p
                    className={cn(
                      "mt-3 font-head font-bold tabular-nums",
                      stats.total > 0
                        ? "text-2xl text-navy"
                        : "text-lg text-ink-muted",
                    )}
                  >
                    {stats.total > 0
                      ? formatIdPercent(stats.helpful_pct)
                      : "Belum ada"}
                  </p>

                  <div className="mt-2.5 w-full space-y-1.5">
                    <div className="h-1.5 w-full overflow-hidden rounded-pill bg-cloud">
                      <div
                        className={cn(
                          "h-full rounded-pill",
                          stats.helpful_pct >= 70
                            ? "bg-ok"
                            : stats.total > 0
                              ? "bg-warn"
                              : "bg-line",
                        )}
                        style={{
                          width: `${stats.total > 0 ? Math.max(6, stats.helpful_pct) : 0}%`,
                        }}
                      />
                    </div>
                    <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                      {formatIdInt(stats.helpful)} membantu · {formatIdInt(stats.unhelpful)} kurang
                    </p>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Filter Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-1 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="group"
              aria-label="Filter sentimen umpan balik"
              className="flex flex-wrap gap-2"
            >
              {[
                { id: "all" as const, label: `Semua (${formatIdInt(data.summary.total)})` },
                {
                  id: "false" as const,
                  label: `Perlu tindak lanjut (${formatIdInt(data.summary.unhelpful)})`,
                },
                {
                  id: "true" as const,
                  label: `Membantu (${formatIdInt(data.summary.helpful)})`,
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={helpful === opt.id}
                  onClick={() => {
                    setHelpful(opt.id);
                    setPage(0);
                  }}
                  className={cn(
                    "min-h-11 rounded-xl border px-3.5 font-body text-xs font-semibold transition-colors",
                    helpful === opt.id
                      ? "border-navy bg-navy text-white"
                      : "border-line bg-white text-navy hover:bg-cloud",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative sm:w-56">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <Input
                  id="admin-feedback-search"
                  name="q"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Cari catatan / topik..."
                  aria-label="Cari catatan umpan balik anonim"
                  className="pl-9"
                />
              </div>

              <select
                id="admin-feedback-target"
                name="target_type"
                aria-label="Filter fitur umpan balik"
                value={targetType}
                onChange={(e) => {
                  setTargetType(e.target.value as "all" | FeedbackTargetType);
                  setPage(0);
                }}
                className="flex h-11 rounded-sm border border-line-strong bg-white px-3 font-body text-sm text-navy sm:w-52"
              >
                <option value="all">Semua fitur</option>
                {TARGET_ORDER.map((tKey) => (
                  <option key={tKey} value={tKey}>
                    {TARGET_LABELS[tKey]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Feedback Items List */}
          {data.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong bg-white px-6 py-12 text-center">
              <p className="font-head text-base font-bold text-navy">
                Belum ada umpan balik pada filter ini
              </p>
              <p className="mt-1 font-body text-sm text-ink-muted">
                Ubah filter fitur atau sentimen untuk melihat masukan anonim lainnya.
              </p>
            </div>
          ) : (
            <ul className="space-y-3" role="list">
              {data.items.map((item) => {
                const parsed = parseFeedbackNote(item.note);
                return (
                  <li
                    key={item.id}
                    className={cn(
                      "rounded-2xl border border-line-strong/80 border-l-4 bg-white p-4 shadow-1",
                      item.helpful ? "border-l-ok" : "border-l-danger",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-cloud px-2.5 py-1 font-mono text-xs font-medium text-navy">
                          {TARGET_LABELS[item.target_type] ?? item.target_type}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-0.5 font-mono text-xs font-medium",
                            item.helpful
                              ? "border-ok/30 bg-ok-bg text-ok"
                              : "border-danger/30 bg-danger-bg text-danger",
                          )}
                        >
                          {item.helpful ? (
                            <ThumbsUp className="size-3.5" aria-hidden="true" />
                          ) : (
                            <ThumbsDown className="size-3.5" aria-hidden="true" />
                          )}
                          {item.helpful ? "Membantu" : "Perlu tindak lanjut"}
                        </span>
                      </div>
                      <time className="font-mono text-xs text-ink-muted">
                        {formatIdDateTime(item.created_at)}
                      </time>
                    </div>

                    {parsed.chips.length > 0 ? (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {parsed.chips.map((chip) => (
                          <span
                            key={`${chip.label}-${chip.value}`}
                            className="inline-flex items-center gap-1 rounded-md border border-line bg-cloud/45 px-2.5 py-1 font-mono text-xs text-navy"
                          >
                            <span className="text-ink-muted">{chip.label}:</span>
                            <span className="font-medium">{chip.value}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-3 font-body text-sm leading-relaxed text-navy">
                        {parsed.prose ? (
                          parsed.prose
                        ) : (
                          <span className="italic text-ink-muted">
                            Tanpa catatan tertulis tambahan.
                          </span>
                        )}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {data.total > PAGE_SIZE ? (
            <nav
              aria-label="Navigasi halaman umpan balik"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-1"
            >
              <p className="font-mono text-xs text-ink-muted tabular-nums">
                Menampilkan {formatIdInt(page * PAGE_SIZE + 1)}–
                {formatIdInt(Math.min((page + 1) * PAGE_SIZE, data.total))} dari{" "}
                <strong className="text-navy">{formatIdInt(data.total)}</strong> masukan
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page === 0 || query.isFetching}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Sebelumnya
                </Button>
                <span className="font-mono text-xs font-semibold text-navy tabular-nums">
                  {page + 1} / {Math.max(1, Math.ceil(data.total / PAGE_SIZE))}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={(page + 1) * PAGE_SIZE >= data.total || query.isFetching}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            </nav>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

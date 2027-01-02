"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Award,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
  type AdminLinkCheckResponse,
  type AdminOpportunityRow,
  type OpportunityLinkCheckItem,
  type OpportunityLinkStatus,
  archiveExpiredAdminOpportunities,
  checkAdminOpportunityLinks,
  deleteAdminOpportunity,
  fetchAdminOpportunities,
  formatIdDate,
  formatIdDateTime,
  formatIdInt,
  updateAdminOpportunity,
} from "@/lib/api/admin";
import { problemMessage } from "@/lib/api/problem";
import { safeOpportunityUrl } from "@/lib/opportunities/format";
import { cn } from "@/lib/utils";

import { AdminPageHeader } from "../../_components/admin-shell";
import { useAdminToken } from "../../_components/use-admin-token";

import { BulkImportDialog } from "./bulk-import-dialog";
import {
  DOMAIN_OPTIONS,
  OpportunityFormSheet,
  WORK_MODE_OPTIONS,
} from "./opportunity-form-sheet";

type StatusFilter = "all" | "active" | "expired" | "archived";

const STATUS_TABS: readonly { id: StatusFilter; label: string }[] = [
  { id: "all", label: "Semua" },
  { id: "active", label: "Aktif" },
  { id: "expired", label: "Lewat tenggat" },
  { id: "archived", label: "Diarsipkan" },
];

const WORK_MODE_LABEL: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "Onsite",
  tidak_disebutkan: "Fleksibel",
};

const DOMAIN_SHORT_LABEL: Record<string, string> = {
  teknologi: "Teknologi",
  data: "Data & Analitik",
  desain: "Desain & UI/UX",
  pemasaran: "Pemasaran",
  keuangan: "Keuangan",
  sdm: "SDM",
  bisnis: "Bisnis & Produk",
  hukum: "Hukum",
  teknik: "Teknik",
  lainnya: "Lainnya",
};

const DOMAIN_AVATAR_CLASS: Record<string, string> = {
  teknologi: "bg-cloud text-action border-line-strong",
  data: "bg-navy text-sky border-navy",
  desain: "bg-warn-bg text-warn border-warn/30",
  pemasaran: "bg-warn-bg text-warn border-warn/30",
  keuangan: "bg-ok-bg text-ok border-ok/30",
  sdm: "bg-ok-bg text-ok border-ok/30",
  bisnis: "bg-cloud text-navy border-line-strong",
  hukum: "bg-cloud text-navy border-line-strong",
  teknik: "bg-cloud text-action border-line-strong",
  lainnya: "bg-cloud text-ink-muted border-line",
};

function companyInitials(company: string): string {
  const withoutParens = company.replace(/\([^)]*\)/g, " ");
  const cleaned = withoutParens
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .replace(/\b(?:PT|CV|Tbk|Persero|Inc|Ltd)\b/gi, " ")
    .trim();
  const fallback = company.replace(/[^a-zA-Z0-9\s]/g, " ").trim();
  const parts = (cleaned || fallback).split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] || "IN").slice(0, 2).toUpperCase();
}

function isDeadlineSoon(iso: string | null): boolean {
  if (!iso) return false;
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return false;
  const diffDays = (target.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= 7;
}

function linkStatusMeta(status: OpportunityLinkStatus, httpStatus: number | null): {
  label: string;
  className: string;
  Icon: typeof CheckCircle2;
} {
  switch (status) {
    case "ok":
      return {
        label: httpStatus ? `Tautan aktif (${httpStatus})` : "Tautan aktif",
        className: "border-ok/30 bg-ok-bg text-ok",
        Icon: CheckCircle2,
      };
    case "broken":
      return {
        label: httpStatus ? `Tautan mati (${httpStatus})` : "Tautan mati",
        className: "border-danger/30 bg-danger-bg text-danger",
        Icon: XCircle,
      };
    case "restricted":
      return {
        label: httpStatus ? `Anti-bot (${httpStatus})` : "Cek manual",
        className: "border-warn/30 bg-warn-bg text-warn",
        Icon: ShieldAlert,
      };
    case "blocked":
      return {
        label: "URL diblokir",
        className: "border-danger/30 bg-danger-bg text-danger",
        Icon: ShieldAlert,
      };
    default:
      return {
        label: "Tidak terjangkau",
        className: "border-warn/30 bg-warn-bg text-warn",
        Icon: AlertTriangle,
      };
  }
}

function statusBadge(row: AdminOpportunityRow): {
  label: string;
  className: string;
} {
  if (!row.is_active) {
    return {
      label: "Diarsipkan",
      className: "border-line-strong bg-cloud text-ink-muted",
    };
  }
  if (row.is_expired) {
    return {
      label: "Lewat tenggat",
      className: "border-warn/30 bg-warn-bg text-warn",
    };
  }
  return {
    label: "Aktif",
    className: "border-ok/30 bg-ok-bg text-ok",
  };
}

export function OpportunitiesCuratorClient() {
  const { token, ready } = useAdminToken();
  const queryClient = useQueryClient();
  const { show } = useToast();

  const [status, setStatus] = useState<StatusFilter>("all");
  const [domain, setDomain] = useState<string>("all");
  const [workMode, setWorkMode] = useState<string>("all");
  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 30;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchText);
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  const [formOpen, setFormOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<AdminOpportunityRow | null>(null);
  const [deletingRow, setDeletingRow] = useState<AdminOpportunityRow | null>(null);
  const [confirmArchiveExpired, setConfirmArchiveExpired] = useState(false);
  const [linkReport, setLinkReport] = useState<AdminLinkCheckResponse | null>(null);

  const listQuery = useQuery({
    queryKey: ["admin", "opportunities", status, domain, workMode, debouncedSearch, page],
    enabled: ready && Boolean(token),
    queryFn: ({ signal }) =>
      fetchAdminOpportunities(
        token as string,
        {
          status,
          domain,
          work_mode: workMode,
          q: debouncedSearch,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        },
        signal,
      ),
  });

  function invalidateCatalog() {
    void queryClient.invalidateQueries({ queryKey: ["admin", "opportunities"] });
    void queryClient.invalidateQueries({ queryKey: ["admin", "overview"] });
  }

  const toggleActiveMutation = useMutation({
    mutationFn: (row: AdminOpportunityRow) =>
      updateAdminOpportunity(token as string, row.id, {
        is_active: !row.is_active,
      }),
    onSuccess: (_res, row) => {
      show(
        row.is_active
          ? `"${row.title}" diarsipkan dari katalog mahasiswa.`
          : `"${row.title}" diaktifkan kembali di Eksplor Magang.`,
      );
      invalidateCatalog();
    },
    onError: (err) => show(problemMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAdminOpportunity(token as string, id),
    onSuccess: () => {
      show("Lowongan dihapus permanen dari katalog.");
      setDeletingRow(null);
      invalidateCatalog();
    },
    onError: (err) => show(problemMessage(err)),
  });

  const archiveExpiredMutation = useMutation({
    mutationFn: () => archiveExpiredAdminOpportunities(token as string),
    onSuccess: (res) => {
      show(
        res.archived_count > 0
          ? `${formatIdInt(res.archived_count)} lowongan lewat tenggat berhasil diarsipkan.`
          : "Tidak ada lowongan lewat tenggat yang perlu diarsipkan.",
      );
      setConfirmArchiveExpired(false);
      invalidateCatalog();
    },
    onError: (err) => show(problemMessage(err)),
  });

  const checkLinksMutation = useMutation({
    mutationFn: () => checkAdminOpportunityLinks(token as string, { limit: 20 }),
    onSuccess: (res) => {
      setLinkReport(res);
      show(
        `Pemeriksaan selesai: ${formatIdInt(res.summary.ok)} aktif, ${formatIdInt(res.summary.broken)} mati dari ${formatIdInt(res.checked)} tautan.`,
      );
    },
    onError: (err) => show(problemMessage(err)),
  });

  const archiveByIdMutation = useMutation({
    mutationFn: (item: OpportunityLinkCheckItem) =>
      updateAdminOpportunity(token as string, item.id, { is_active: false }),
    onSuccess: (_res, item) => {
      show(`"${item.title}" berhasil diarsipkan.`);
      setLinkReport((prev) =>
        prev
          ? {
              ...prev,
              results: prev.results.filter((r) => r.id !== item.id),
            }
          : null,
      );
      invalidateCatalog();
    },
    onError: (err) => show(problemMessage(err)),
  });

  const linkResultById = new Map<string, OpportunityLinkCheckItem>(
    (linkReport?.results ?? []).map((item) => [item.id, item]),
  );
  const brokenOrBlockedLinks = (linkReport?.results ?? []).filter(
    (r) => r.status === "broken" || r.status === "blocked",
  );

  const counts = listQuery.data?.counts ?? {
    all: 0,
    active: 0,
    expired: 0,
    archived: 0,
  };
  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? items.length;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Kurator Eksplor Magang"
        description="Tambah, sunting, atau arsipkan katalog lowongan magang terverifikasi. Mendukung isi otomatis dari teks atau tautan publik."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={!token}
              onClick={() => setBulkOpen(true)}
            >
              <Upload className="size-4" aria-hidden="true" />
              Impor massal
            </Button>
            <Button
              type="button"
              disabled={!token}
              onClick={() => {
                setEditingRow(null);
                setFormOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Tambah lowongan
            </Button>
          </>
        }
      />

      {/* Link Health Audit Report Banner */}
      {linkReport ? (
        <section
          aria-label="Ringkasan pemeriksaan tautan lowongan"
          data-testid="admin-link-check-report"
          className="rounded-2xl border border-line-strong bg-white p-4 shadow-1 sm:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link2 className="size-4 shrink-0 text-action" aria-hidden="true" />
                <h2 className="font-head text-sm font-bold text-navy">
                  Hasil Pemeriksaan Tautan ({formatIdInt(linkReport.checked)} lowongan aktif)
                </h2>
              </div>
              <p className="font-mono text-xs text-ink-muted">
                Diperiksa {formatIdDateTime(linkReport.checked_at)} · Proteksi SSRF aktif
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup ringkasan pemeriksaan tautan"
              onClick={() => setLinkReport(null)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3.5 flex flex-wrap gap-2 font-mono text-xs tabular-nums">
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-ok/30 bg-ok-bg px-3 py-1 font-medium text-ok">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              Aktif: {formatIdInt(linkReport.summary.ok)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-danger/30 bg-danger-bg px-3 py-1 font-medium text-danger">
              <XCircle className="size-3.5" aria-hidden="true" />
              Mati (404/410): {formatIdInt(linkReport.summary.broken)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-warn/30 bg-warn-bg px-3 py-1 font-medium text-warn">
              <ShieldAlert className="size-3.5" aria-hidden="true" />
              Anti-bot: {formatIdInt(linkReport.summary.restricted)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-line-strong bg-cloud/60 px-3 py-1 font-medium text-navy">
              <AlertTriangle className="size-3.5 text-warn" aria-hidden="true" />
              Tidak terjangkau: {formatIdInt(linkReport.summary.unreachable)}
            </span>
            {linkReport.summary.blocked > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-pill border border-danger/30 bg-danger-bg px-3 py-1 font-medium text-danger">
                Diblokir: {formatIdInt(linkReport.summary.blocked)}
              </span>
            ) : null}
          </div>

          {brokenOrBlockedLinks.length > 0 ? (
            <div className="mt-4 space-y-2 border-t border-line pt-3.5">
              <p className="font-body text-xs font-semibold text-danger">
                Tautan bermasalah yang disarankan untuk segera diarsipkan:
              </p>
              <ul className="space-y-2" role="list">
                {brokenOrBlockedLinks.map((item) => {
                  const safeUrl = safeOpportunityUrl(item.source_url);
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col gap-2 rounded-xl border border-danger/25 bg-danger-bg/45 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-head text-xs font-bold text-navy">
                          {item.title} · {item.company}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-danger">
                          {item.detail}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {safeUrl ? (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-11 items-center gap-1.5 rounded-sm border border-line-strong bg-white px-3 font-body text-xs font-semibold text-navy hover:bg-cloud"
                          >
                            <ExternalLink className="size-3.5" aria-hidden="true" />
                            Cek manual
                          </a>
                        ) : null}
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={archiveByIdMutation.isPending}
                          onClick={() => archiveByIdMutation.mutate(item)}
                        >
                          <Archive className="size-3.5" aria-hidden="true" />
                          Arsipkan 1-klik
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="mt-3 font-body text-xs text-ink-muted">
              Tidak ditemukan tautan mati (HTTP 404/410) pada batch yang diperiksa. Tautan berstatus Anti-bot biasanya tetap dapat dibuka normal oleh mahasiswa di browser.
            </p>
          )}
        </section>
      ) : null}

      {/* Status Tabs + Quick Maintenance Tools */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div
          role="tablist"
          aria-label="Filter status katalog"
          className="flex flex-wrap gap-2"
        >
          {STATUS_TABS.map((tab) => {
            const active = status === tab.id;
            const count = counts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatus(tab.id);
                  setPage(0);
                }}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 font-body text-sm font-semibold transition-colors",
                  active
                    ? "border-navy bg-navy text-white"
                    : "border-line bg-white text-navy hover:bg-cloud",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded-pill px-2 py-0.5 font-mono text-xs tabular-nums",
                    active ? "bg-white/15 text-sky" : "bg-cloud text-ink-muted",
                  )}
                >
                  {formatIdInt(count)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!token || counts.active === 0 || checkLinksMutation.isPending}
            onClick={() => checkLinksMutation.mutate()}
          >
            {checkLinksMutation.isPending ? (
              <Loader2
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <Link2 className="size-4" aria-hidden="true" />
            )}
            {checkLinksMutation.isPending ? "Memeriksa tautan..." : "Cek tautan aktif"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!token || counts.expired === 0 || archiveExpiredMutation.isPending}
            onClick={() => setConfirmArchiveExpired(true)}
          >
            <Archive className="size-4" aria-hidden="true" />
            Arsipkan tenggat ({formatIdInt(counts.expired)})
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-line bg-white p-4 shadow-1 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <Input
            id="admin-opp-search"
            name="q"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Cari posisi, perusahaan, kota, atau skill..."
            aria-label="Cari lowongan di katalog"
            className="pl-10"
          />
        </div>

        <div className="md:col-span-3">
          <select
            id="admin-opp-domain"
            name="domain"
            aria-label="Filter bidang"
            value={domain}
            onChange={(e) => {
              setDomain(e.target.value);
              setPage(0);
            }}
            className="flex h-11 w-full rounded-sm border border-line-strong bg-white px-3 font-body text-sm text-navy"
          >
            <option value="all">Semua bidang</option>
            {DOMAIN_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            id="admin-opp-work-mode"
            name="work_mode"
            aria-label="Filter mode kerja"
            value={workMode}
            onChange={(e) => {
              setWorkMode(e.target.value);
              setPage(0);
            }}
            className="flex h-11 w-full rounded-sm border border-line-strong bg-white px-3 font-body text-sm text-navy"
          >
            <option value="all">Semua mode kerja</option>
            {WORK_MODE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Data Display: Loading / Error / Empty / Table + Mobile Cards */}
      {!ready || listQuery.isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Memuat daftar lowongan">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-20 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : listQuery.isError ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-danger/30 bg-danger-bg p-5 text-danger sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm">{problemMessage(listQuery.error)}</p>
          </div>
          <Button type="button" variant="outline" onClick={() => void listQuery.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-white px-6 py-12 text-center">
          <p className="font-head text-base font-bold text-navy">
            Belum ada lowongan pada filter ini
          </p>
          <p className="mt-1 font-body text-sm text-ink-muted">
            Coba ubah filter status atau tambahkan lowongan terverifikasi baru ke katalog.
          </p>
          {status !== "all" || domain !== "all" || workMode !== "all" || searchText.trim() ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                setStatus("all");
                setDomain("all");
                setWorkMode("all");
                setSearchText("");
                setDebouncedSearch("");
              }}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset filter
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Desktop Table (>= md) */}
          <div className="hidden overflow-hidden rounded-2xl border border-line-strong/80 bg-white shadow-1 md:block">
            <table className="w-full border-collapse text-left font-body text-sm">
              <thead>
                <tr className="border-b border-line bg-cloud/65 font-mono text-[11px] font-semibold tracking-wide text-navy uppercase">
                  <th className="px-4 py-3.5">Posisi & Perusahaan</th>
                  <th className="px-4 py-3.5">Bidang & Mode</th>
                  <th className="px-4 py-3.5">Syarat Ringkas</th>
                  <th className="px-4 py-3.5">Tenggat & Status</th>
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((row) => {
                  const badge = statusBadge(row);
                  const safeUrl = safeOpportunityUrl(row.source_url);
                  const linkHit = linkResultById.get(row.id);
                  const linkMeta = linkHit
                    ? linkStatusMeta(linkHit.status, linkHit.http_status)
                    : null;
                  const LinkIcon = linkMeta?.Icon;
                  const soon = row.is_active && !row.is_expired && isDeadlineSoon(row.deadline);
                  const avatarTone =
                    DOMAIN_AVATAR_CLASS[row.domain] ?? DOMAIN_AVATAR_CLASS.lainnya;
                  return (
                    <tr key={row.id} className="transition-colors hover:bg-cloud/40">
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex items-start gap-3">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border font-head text-xs font-bold",
                              avatarTone,
                            )}
                          >
                            {companyInitials(row.company)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-head text-sm font-semibold text-navy">
                              {row.title}
                            </p>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {row.company} · {row.location}
                            </p>
                            {linkHit && linkMeta && LinkIcon ? (
                              <span
                                title={`${linkHit.detail} (${linkHit.latency_ms} ms)`}
                                className={cn(
                                  "mt-1.5 inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 font-mono text-[11px] font-medium",
                                  linkMeta.className,
                                )}
                              >
                                <LinkIcon className="size-3 shrink-0" aria-hidden="true" />
                                {linkMeta.label}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap gap-1.5">
                          <span className="rounded-md bg-cloud px-2 py-0.5 font-mono text-xs font-medium text-navy">
                            {DOMAIN_SHORT_LABEL[row.domain] ?? row.domain}
                          </span>
                          <span className="rounded-md border border-line bg-white px-2 py-0.5 font-mono text-xs text-ink-muted">
                            {WORK_MODE_LABEL[row.work_mode] ?? row.work_mode}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top font-mono text-xs text-ink-muted tabular-nums">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="inline-flex items-center gap-1">
                            <GraduationCap className="size-3.5 text-action" aria-hidden="true" />
                            {row.min_semester !== null ? `Smt ${row.min_semester}+` : "Bebas"}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Award className="size-3.5 text-action" aria-hidden="true" />
                            {row.min_gpa !== null
                              ? `IPK ${row.min_gpa.toFixed(2).replace(".", ",")}`
                              : "Bebas"}
                          </span>
                        </div>
                        {row.skills.length > 0 ? (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {row.skills.slice(0, 3).map((sk) => (
                              <span
                                key={sk}
                                className="rounded bg-cloud/70 px-1.5 py-0.5 font-body text-[11px] font-medium text-navy"
                              >
                                {sk}
                              </span>
                            ))}
                            {row.skills.length > 3 ? (
                              <span className="rounded bg-cloud/40 px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                                +{row.skills.length - 3}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-pill border px-2.5 py-0.5 font-mono text-xs font-medium",
                            badge.className,
                          )}
                        >
                          {badge.label}
                        </span>
                        <p
                          className={cn(
                            "mt-1.5 inline-flex items-center gap-1 font-mono text-xs",
                            soon ? "font-semibold text-warn" : "text-ink-muted",
                          )}
                        >
                          <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
                          {formatIdDate(row.deadline)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            aria-label={`Edit ${row.title}`}
                            title="Edit lowongan"
                            onClick={() => {
                              setEditingRow(row);
                              setFormOpen(true);
                            }}
                            className="inline-flex size-11 items-center justify-center rounded-xl text-navy transition-colors hover:bg-cloud"
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            aria-label={
                              row.is_active
                                ? `Arsipkan ${row.title}`
                                : `Aktifkan ${row.title}`
                            }
                            title={row.is_active ? "Arsipkan" : "Aktifkan kembali"}
                            disabled={toggleActiveMutation.isPending}
                            onClick={() => toggleActiveMutation.mutate(row)}
                            className="inline-flex size-11 items-center justify-center rounded-xl text-navy transition-colors hover:bg-cloud disabled:opacity-50"
                          >
                            {row.is_active ? (
                              <Archive className="size-4" aria-hidden="true" />
                            ) : (
                              <ArchiveRestore className="size-4 text-ok" aria-hidden="true" />
                            )}
                          </button>

                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Buka tautan sumber ${row.title}`}
                              title="Buka tautan sumber"
                              className="inline-flex size-11 items-center justify-center rounded-xl text-action transition-colors hover:bg-cloud"
                            >
                              <ExternalLink className="size-4" aria-hidden="true" />
                            </a>
                          ) : null}

                          <button
                            type="button"
                            aria-label={`Hapus ${row.title}`}
                            title="Hapus permanen"
                            onClick={() => setDeletingRow(row)}
                            className="inline-flex size-11 items-center justify-center rounded-xl text-danger transition-colors hover:bg-danger-bg"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards (< md) */}
          <div className="space-y-3 md:hidden">
            {items.map((row) => {
              const badge = statusBadge(row);
              const safeUrl = safeOpportunityUrl(row.source_url);
              const linkHit = linkResultById.get(row.id);
              const linkMeta = linkHit
                ? linkStatusMeta(linkHit.status, linkHit.http_status)
                : null;
              const LinkIcon = linkMeta?.Icon;
              const avatarTone =
                DOMAIN_AVATAR_CLASS[row.domain] ?? DOMAIN_AVATAR_CLASS.lainnya;
              return (
                <article
                  key={row.id}
                  className="rounded-2xl border border-line-strong/80 bg-white p-4 shadow-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border font-head text-xs font-bold",
                          avatarTone,
                        )}
                      >
                        {companyInitials(row.company)}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-head text-sm font-bold text-navy">
                          {row.title}
                        </h3>
                        <p className="mt-0.5 font-body text-xs text-ink-muted">
                          {row.company} · {row.location}
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-pill border px-2.5 py-0.5 font-mono text-[11px] font-medium",
                        badge.className,
                      )}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {linkHit && linkMeta && LinkIcon ? (
                    <div className="mt-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-pill border px-2.5 py-0.5 font-mono text-[11px] font-medium",
                          linkMeta.className,
                        )}
                      >
                        <LinkIcon className="size-3 shrink-0" aria-hidden="true" />
                        {linkMeta.label}
                      </span>
                    </div>
                  ) : null}

                  <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-xs text-ink-muted">
                    <span className="rounded-md bg-cloud px-2 py-0.5 font-medium text-navy">
                      {DOMAIN_SHORT_LABEL[row.domain] ?? row.domain}
                    </span>
                    <span className="rounded-md border border-line px-2 py-0.5">
                      {WORK_MODE_LABEL[row.work_mode] ?? row.work_mode}
                    </span>
                    <span className="rounded-md border border-line px-2 py-0.5">
                      Tenggat: {formatIdDate(row.deadline)}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingRow(row);
                        setFormOpen(true);
                      }}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={toggleActiveMutation.isPending}
                      onClick={() => toggleActiveMutation.mutate(row)}
                    >
                      {row.is_active ? (
                        <Archive className="size-4" aria-hidden="true" />
                      ) : (
                        <ArchiveRestore className="size-4" aria-hidden="true" />
                      )}
                      {row.is_active ? "Arsipkan" : "Aktifkan"}
                    </Button>
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-11 items-center gap-1.5 rounded-sm px-3 font-body text-sm font-semibold text-action hover:bg-cloud"
                      >
                        <ExternalLink className="size-4" aria-hidden="true" />
                        Sumber
                      </a>
                    ) : null}
                    <button
                      type="button"
                      aria-label={`Hapus ${row.title}`}
                      onClick={() => setDeletingRow(row)}
                      className="ml-auto inline-flex size-11 items-center justify-center rounded-xl text-danger hover:bg-danger-bg"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {total > PAGE_SIZE ? (
            <nav
              aria-label="Navigasi halaman katalog lowongan"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-1"
            >
              <p className="font-mono text-xs text-ink-muted tabular-nums">
                Menampilkan {formatIdInt(page * PAGE_SIZE + 1)}–
                {formatIdInt(Math.min((page + 1) * PAGE_SIZE, total))} dari{" "}
                <strong className="text-navy">{formatIdInt(total)}</strong> lowongan
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page === 0 || listQuery.isFetching}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Sebelumnya
                </Button>
                <span className="font-mono text-xs font-semibold text-navy tabular-nums">
                  {page + 1} / {Math.max(1, Math.ceil(total / PAGE_SIZE))}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={(page + 1) * PAGE_SIZE >= total || listQuery.isFetching}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            </nav>
          ) : null}
        </>
      )}

      {/* Create / Edit Modal & Bulk Import Modal */}
      {token ? (
        <>
          <OpportunityFormSheet
            open={formOpen}
            onOpenChange={setFormOpen}
            token={token}
            editing={editingRow}
            onSaved={invalidateCatalog}
          />
          <BulkImportDialog
            open={bulkOpen}
            onOpenChange={setBulkOpen}
            token={token}
            onImported={invalidateCatalog}
          />
        </>
      ) : null}

      {/* Confirm Delete Dialog */}
      <Dialog
        open={Boolean(deletingRow)}
        onOpenChange={(open) => {
          if (!open) setDeletingRow(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-head text-base font-bold text-navy">
              Hapus lowongan permanen?
            </DialogTitle>
            <DialogDescription className="font-body text-sm text-ink-muted">
              Lowongan <strong>{deletingRow?.title}</strong> ({deletingRow?.company}) akan dihapus permanen dari Eksplor Magang. Jika hanya ingin menyembunyikan, pilih tombol Arsipkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingRow(null)}
              disabled={deleteMutation.isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending || !deletingRow}
              onClick={() => {
                if (deletingRow) deleteMutation.mutate(deletingRow.id);
              }}
            >
              {deleteMutation.isPending ? "Menghapus..." : "Hapus permanen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Bulk Archive Expired Dialog */}
      <Dialog open={confirmArchiveExpired} onOpenChange={setConfirmArchiveExpired}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-head text-base font-bold text-navy">
              Arsipkan semua lowongan lewat tenggat?
            </DialogTitle>
            <DialogDescription className="font-body text-sm text-ink-muted">
              Sebanyak {formatIdInt(counts.expired)} lowongan yang tenggatnya sudah lewat hari ini akan dipindahkan ke arsip agar Eksplor Magang tetap segar bagi mahasiswa.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmArchiveExpired(false)}
              disabled={archiveExpiredMutation.isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={archiveExpiredMutation.isPending}
              onClick={() => archiveExpiredMutation.mutate()}
            >
              {archiveExpiredMutation.isPending
                ? "Mengarsipkan..."
                : "Ya, arsipkan sekarang"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

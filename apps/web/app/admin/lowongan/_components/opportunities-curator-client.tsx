"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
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
  type AdminOpportunityRow,
  archiveExpiredAdminOpportunities,
  deleteAdminOpportunity,
  fetchAdminOpportunities,
  formatIdDate,
  formatIdInt,
  updateAdminOpportunity,
} from "@/lib/api/admin";
import { problemMessage } from "@/lib/api/problem";
import { safeOpportunityUrl } from "@/lib/opportunities/format";
import { cn } from "@/lib/utils";

import { AdminPageHeader } from "../../_components/admin-shell";
import { useAdminToken } from "../../_components/use-admin-token";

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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchText);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<AdminOpportunityRow | null>(null);
  const [deletingRow, setDeletingRow] = useState<AdminOpportunityRow | null>(null);
  const [confirmArchiveExpired, setConfirmArchiveExpired] = useState(false);

  const listQuery = useQuery({
    queryKey: ["admin", "opportunities", status, domain, workMode, debouncedSearch],
    enabled: ready && Boolean(token),
    queryFn: ({ signal }) =>
      fetchAdminOpportunities(
        token as string,
        {
          status,
          domain,
          work_mode: workMode,
          q: debouncedSearch,
          limit: 60,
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

  const counts = listQuery.data?.counts ?? {
    all: 0,
    active: 0,
    expired: 0,
    archived: 0,
  };
  const items = listQuery.data?.items ?? [];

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
              disabled={!token || counts.expired === 0 || archiveExpiredMutation.isPending}
              onClick={() => setConfirmArchiveExpired(true)}
            >
              <Archive className="size-4" aria-hidden="true" />
              Arsipkan lewat tenggat ({formatIdInt(counts.expired)})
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

      {/* Status Tabs */}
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
              onClick={() => setStatus(tab.id)}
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
            onChange={(e) => setDomain(e.target.value)}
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
            onChange={(e) => setWorkMode(e.target.value)}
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
        </div>
      ) : (
        <>
          {/* Desktop Table (>= md) */}
          <div className="hidden overflow-hidden rounded-2xl border border-line bg-white shadow-1 md:block">
            <table className="w-full border-collapse text-left font-body text-sm">
              <thead>
                <tr className="border-b border-line bg-cloud/50 font-mono text-xs text-ink-muted">
                  <th className="px-4 py-3 font-medium">Posisi & Perusahaan</th>
                  <th className="px-4 py-3 font-medium">Bidang & Mode</th>
                  <th className="px-4 py-3 font-medium">Syarat Ringkas</th>
                  <th className="px-4 py-3 font-medium">Tenggat & Status</th>
                  <th className="px-4 py-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((row) => {
                  const badge = statusBadge(row);
                  const safeUrl = safeOpportunityUrl(row.source_url);
                  return (
                    <tr key={row.id} className="transition-colors hover:bg-cloud/25">
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-head text-sm font-semibold text-navy">
                          {row.title}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {row.company} · {row.location}
                        </p>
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
                        <p>
                          Smt{" "}
                          {row.min_semester !== null ? `min ${row.min_semester}` : "bebas"} · IPK{" "}
                          {row.min_gpa !== null
                            ? row.min_gpa.toFixed(2).replace(".", ",")
                            : "bebas"}
                        </p>
                        {row.skills.length > 0 ? (
                          <p className="mt-1 truncate max-w-[220px] font-body text-xs text-navy">
                            {row.skills.slice(0, 3).join(", ")}
                            {row.skills.length > 3 ? ` +${row.skills.length - 3}` : ""}
                          </p>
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
                        <p className="mt-1 font-mono text-xs text-ink-muted">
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
              return (
                <article
                  key={row.id}
                  className="rounded-2xl border border-line bg-white p-4 shadow-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-head text-sm font-bold text-navy">
                        {row.title}
                      </h3>
                      <p className="mt-0.5 font-body text-xs text-ink-muted">
                        {row.company} · {row.location}
                      </p>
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
        </>
      )}

      {/* Create / Edit Modal */}
      {token ? (
        <OpportunityFormSheet
          open={formOpen}
          onOpenChange={setFormOpen}
          token={token}
          editing={editingRow}
          onSaved={invalidateCatalog}
        />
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

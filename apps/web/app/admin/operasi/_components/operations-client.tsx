"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertOctagon,
  AlertTriangle,
  BriefcaseBusiness,
  ClipboardList,
  Clock,
  Database,
  Mail,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Shield,
  Trash2,
  UserMinus,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
  type AdminTeamMember,
  type AnnouncementLiveStatus,
  type SiteAnnouncement,
  deleteAdminAnnouncement,
  fetchAdminAnnouncements,
  fetchAdminOperations,
  fetchAdminTeam,
  formatIdDate,
  formatIdDateTime,
  formatIdInt,
  purgeAdminExpiredCache,
  retryAdminFailedReminders,
  revokeAdminTeamMember,
  updateAdminAnnouncement,
} from "@/lib/api/admin";
import { problemMessage } from "@/lib/api/problem";
import { cn } from "@/lib/utils";

import { AdminPageHeader } from "../../_components/admin-shell";
import { useAdminToken } from "../../_components/use-admin-token";

import { AnnouncementFormDialog } from "./announcement-form-dialog";

type AuditCategory = "all" | "opportunity" | "announcements" | "role" | "system";

function auditCategory(action: string): AuditCategory {
  if (action.startsWith("admin.opportunity.")) return "opportunity";
  if (
    action.startsWith("admin.announcement.") ||
    action.startsWith("admin.reminders.")
  ) {
    return "announcements";
  }
  if (action.startsWith("admin.role.")) return "role";
  return "system";
}

function formatAuditMeta(meta: Record<string, unknown>): string {
  const entries = Object.entries(meta).filter(
    ([, val]) => val !== null && val !== undefined && val !== "",
  );
  if (entries.length === 0) return "Tanpa detail tambahan";
  return entries
    .slice(0, 4)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
    .join(" · ");
}

function auditActionMeta(action: string): {
  Icon: typeof ClipboardList;
  nodeClass: string;
  label: string;
} {
  if (action.startsWith("admin.opportunity.")) {
    return {
      Icon: BriefcaseBusiness,
      nodeClass: "bg-cloud text-action border-line-strong",
      label: "Kurasi Lowongan",
    };
  }
  if (action.startsWith("admin.announcement.")) {
    return {
      Icon: Megaphone,
      nodeClass: "bg-warn-bg text-warn border-warn/30",
      label: "Pengumuman",
    };
  }
  if (action.startsWith("admin.role.")) {
    return {
      Icon: Shield,
      nodeClass: "bg-navy text-sky border-navy",
      label: "Peran Tim",
    };
  }
  if (action.startsWith("admin.reminders.")) {
    return {
      Icon: Mail,
      nodeClass: "bg-ok-bg text-ok border-ok/30",
      label: "Pengingat Email",
    };
  }
  return {
    Icon: Database,
    nodeClass: "bg-cloud text-navy border-line-strong",
    label: "Sistem",
  };
}

function announcementStatusMeta(status?: AnnouncementLiveStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "live":
      return {
        label: "Tayang sekarang",
        className: "border-ok/30 bg-ok-bg text-ok",
      };
    case "scheduled":
      return {
        label: "Terjadwal",
        className: "border-action/30 bg-cloud text-action",
      };
    case "ended":
      return {
        label: "Berakhir",
        className: "border-line-strong bg-cloud text-ink-muted",
      };
    default:
      return {
        label: "Nonaktif",
        className: "border-line-strong bg-white text-ink-muted",
      };
  }
}

export function OperationsClient() {
  const { token, ready } = useAdminToken();
  const queryClient = useQueryClient();
  const { show } = useToast();

  const [auditFilter, setAuditFilter] = useState<AuditCategory>("all");
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [confirmRetryReminders, setConfirmRetryReminders] = useState(false);
  const [annFormOpen, setAnnFormOpen] = useState(false);
  const [editingAnn, setEditingAnn] = useState<SiteAnnouncement | null>(null);
  const [deletingAnn, setDeletingAnn] = useState<SiteAnnouncement | null>(null);
  const [revokingMember, setRevokingMember] = useState<AdminTeamMember | null>(null);

  const query = useQuery({
    queryKey: ["admin", "operations"],
    enabled: ready && Boolean(token),
    queryFn: ({ signal }) => fetchAdminOperations(token as string, signal),
  });

  const announcementsQuery = useQuery({
    queryKey: ["admin", "announcements"],
    enabled: ready && Boolean(token),
    queryFn: ({ signal }) => fetchAdminAnnouncements(token as string, signal),
  });

  const teamQuery = useQuery({
    queryKey: ["admin", "team"],
    enabled: ready && Boolean(token),
    queryFn: ({ signal }) => fetchAdminTeam(token as string, signal),
  });

  function refreshAll() {
    void query.refetch();
    void announcementsQuery.refetch();
    void teamQuery.refetch();
  }

  const purgeMutation = useMutation({
    mutationFn: () => purgeAdminExpiredCache(token as string),
    onSuccess: (res) => {
      show(
        res.deleted_count > 0
          ? `${formatIdInt(res.deleted_count)} entri cache kedaluwarsa berhasil dibersihkan.`
          : "Tidak ada entri cache kedaluwarsa yang perlu dihapus.",
      );
      setConfirmPurge(false);
      void queryClient.invalidateQueries({ queryKey: ["admin", "operations"] });
    },
    onError: (err) => show(problemMessage(err)),
  });

  const retryRemindersMutation = useMutation({
    mutationFn: () => retryAdminFailedReminders(token as string),
    onSuccess: (res) => {
      show(
        res.reset_count > 0
          ? `${formatIdInt(res.reset_count)} antrean pengingat gagal direset dan siap dikirim ulang.`
          : "Tidak ada pengingat gagal aktif yang perlu direset.",
      );
      setConfirmRetryReminders(false);
      void queryClient.invalidateQueries({ queryKey: ["admin", "operations"] });
    },
    onError: (err) => show(problemMessage(err)),
  });

  const toggleAnnMutation = useMutation({
    mutationFn: (ann: SiteAnnouncement) =>
      updateAdminAnnouncement(token as string, ann.id, {
        is_active: !ann.is_active,
      }),
    onSuccess: (_res, ann) => {
      show(
        ann.is_active
          ? `Pengumuman "${ann.title}" dinonaktifkan.`
          : `Pengumuman "${ann.title}" diaktifkan kembali.`,
      );
      void queryClient.invalidateQueries({ queryKey: ["admin", "announcements"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "operations"] });
    },
    onError: (err) => show(problemMessage(err)),
  });

  const deleteAnnMutation = useMutation({
    mutationFn: (id: string) => deleteAdminAnnouncement(token as string, id),
    onSuccess: () => {
      show("Pengumuman global dihapus.");
      setDeletingAnn(null);
      void queryClient.invalidateQueries({ queryKey: ["admin", "announcements"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "operations"] });
    },
    onError: (err) => show(problemMessage(err)),
  });

  const revokeTeamMutation = useMutation({
    mutationFn: (userId: string) => revokeAdminTeamMember(token as string, userId),
    onSuccess: () => {
      show("Hak akses admin anggota tim berhasil dicabut.");
      setRevokingMember(null);
      void queryClient.invalidateQueries({ queryKey: ["admin", "team"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "operations"] });
    },
    onError: (err) => show(problemMessage(err)),
  });

  const data = query.data;
  const announcements = announcementsQuery.data?.items ?? [];
  const teamMembers = teamQuery.data?.items ?? [];
  const filteredLogs = (data?.audit_logs ?? []).filter((entry) => {
    if (auditFilter === "all") return true;
    return auditCategory(entry.action) === auditFilter;
  });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Operasi & Jejak Audit"
        description="Monitor antrean pengingat tenggat email, pembersihan cache pencarian, dan 50 jejak audit operasional terbaru tanpa data pribadi."
        actions={
          <Button
            type="button"
            variant="outline"
            disabled={query.isFetching || announcementsQuery.isFetching}
            onClick={refreshAll}
          >
            <RefreshCw
              className={cn(
                "size-4",
                (query.isFetching || announcementsQuery.isFetching) &&
                  "animate-spin motion-reduce:animate-none",
              )}
              aria-hidden="true"
            />
            Muat ulang
          </Button>
        }
      />

      {!ready || query.isLoading ? (
        <div className="space-y-5" aria-busy="true" aria-label="Memuat data operasional">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="h-64 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none lg:col-span-7" />
            <div className="h-64 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none lg:col-span-5" />
          </div>
          <div className="h-80 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none" />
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
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* 7 Cols: Email Reminders Health */}
            <section className="rounded-2xl border border-line bg-white p-5 shadow-1 lg:col-span-7">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Kesehatan Pengingat Email
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Ringkasan antrean pengingat H-7, H-3, dan H-1 tenggat lamaran
                  </p>
                </div>
                <Mail className="size-4 text-action" aria-hidden="true" />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-line bg-cloud/35 p-3">
                  <div className="flex items-center justify-between gap-1">
                    <p className="font-body text-xs text-ink-muted">Terjadwal</p>
                    <Clock className="size-3.5 text-action" aria-hidden="true" />
                  </div>
                  <p className="mt-1.5 font-head text-2xl font-bold text-navy tabular-nums">
                    {formatIdInt(data.reminders.scheduled)}
                  </p>
                </div>
                <div className="rounded-xl border border-ok/30 bg-ok-bg/60 p-3">
                  <div className="flex items-center justify-between gap-1">
                    <p className="font-body text-xs text-ok">Terkirim</p>
                    <Send className="size-3.5 text-ok" aria-hidden="true" />
                  </div>
                  <p className="mt-1.5 font-head text-2xl font-bold text-ok tabular-nums">
                    {formatIdInt(data.reminders.sent)}
                  </p>
                </div>
                <div className="rounded-xl border border-danger/30 bg-danger-bg/70 p-3">
                  <div className="flex items-center justify-between gap-1">
                    <p className="font-body text-xs text-danger">Gagal</p>
                    <AlertOctagon className="size-3.5 text-danger" aria-hidden="true" />
                  </div>
                  <p className="mt-1.5 font-head text-2xl font-bold text-danger tabular-nums">
                    {formatIdInt(data.reminders.failed)}
                  </p>
                </div>
              </div>

              {/* Reminder Stacked Bar */}
              {(() => {
                const remTotal =
                  data.reminders.scheduled +
                  data.reminders.sent +
                  data.reminders.failed;
                return (
                  <div className="mt-3 flex h-2 w-full overflow-hidden rounded-pill bg-cloud">
                    {remTotal > 0 ? (
                      <>
                        <div
                          className="h-full bg-ok"
                          style={{ width: `${(data.reminders.sent / remTotal) * 100}%` }}
                        />
                        <div
                          className="h-full bg-action"
                          style={{
                            width: `${(data.reminders.scheduled / remTotal) * 100}%`,
                          }}
                        />
                        <div
                          className="h-full bg-danger"
                          style={{ width: `${(data.reminders.failed / remTotal) * 100}%` }}
                        />
                      </>
                    ) : null}
                  </div>
                );
              })()}

              <div className="mt-3 flex flex-wrap gap-2 font-mono text-xs text-ink-muted tabular-nums">
                <span className="rounded-md border border-line bg-white px-2.5 py-1">
                  H-7: <strong className="text-navy">{formatIdInt(data.reminders.by_kind.d7)}</strong>
                </span>
                <span className="rounded-md border border-line bg-white px-2.5 py-1">
                  H-3: <strong className="text-navy">{formatIdInt(data.reminders.by_kind.d3)}</strong>
                </span>
                <span className="rounded-md border border-line bg-white px-2.5 py-1">
                  H-1: <strong className="text-navy">{formatIdInt(data.reminders.by_kind.d1)}</strong>
                </span>
              </div>

              <div className="mt-4 border-t border-line pt-3.5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-xs font-semibold text-ink-muted">
                    Galat pengiriman terbaru (ter-redaksi PII)
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      data.reminders.failed === 0 ||
                      retryRemindersMutation.isPending
                    }
                    onClick={() => setConfirmRetryReminders(true)}
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    Reset & kirim ulang gagal ({formatIdInt(data.reminders.failed)})
                  </Button>
                </div>
                {data.reminders.recent_errors.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line bg-cloud/30 px-3.5 py-4 text-xs text-ink-muted">
                    Tidak ada galat pengiriman pengingat email yang tercatat.
                  </p>
                ) : (
                  <ul className="space-y-2" role="list">
                    {data.reminders.recent_errors.map((err, idx) => (
                      <li
                        key={`${err.send_on}-${idx}`}
                        className="rounded-xl border border-danger/25 bg-danger-bg/50 px-3 py-2 text-xs text-danger"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono">
                          <span className="font-semibold uppercase">{err.kind}</span>
                          <span>{formatIdDate(err.send_on)}</span>
                        </div>
                        <p className="mt-1 font-body text-navy">{err.error}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            {/* 5 Cols: Opportunity Search Cache */}
            <section className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-1 lg:col-span-5">
              <div>
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-head text-base font-bold text-navy">
                      Cache Pencarian Eksplor Magang
                    </h2>
                    <p className="font-body text-xs text-ink-muted">
                      Penyimpanan sementara hasil pencarian eksternal
                    </p>
                  </div>
                  <Database className="size-4 text-action" aria-hidden="true" />
                </div>

                <dl className="grid grid-cols-3 gap-2.5 text-left">
                  <div className="rounded-xl border border-line bg-cloud/35 p-2.5 sm:p-3">
                    <dt className="truncate font-body text-[11px] text-ink-muted sm:text-xs">
                      Total
                    </dt>
                    <dd className="mt-1 font-head text-2xl font-bold text-navy tabular-nums">
                      {formatIdInt(data.search_cache.total_entries)}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-ok/30 bg-ok-bg/50 p-2.5 sm:p-3">
                    <dt className="truncate font-body text-[11px] text-ok sm:text-xs">
                      Aktif
                    </dt>
                    <dd className="mt-1 font-head text-2xl font-bold text-ok tabular-nums">
                      {formatIdInt(data.search_cache.active_entries)}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-warn/30 bg-warn-bg/60 p-2.5 sm:p-3">
                    <dt className="truncate font-body text-[11px] text-warn sm:text-xs">
                      Kedaluwarsa
                    </dt>
                    <dd className="mt-1 font-head text-2xl font-bold text-warn tabular-nums">
                      {formatIdInt(data.search_cache.expired_entries)}
                    </dd>
                  </div>
                </dl>

                {/* Cache Active vs Expired Ratio Bar */}
                <div className="mt-3 flex h-2 w-full overflow-hidden rounded-pill bg-cloud">
                  {data.search_cache.total_entries > 0 ? (
                    <>
                      <div
                        className="h-full bg-ok"
                        style={{
                          width: `${(data.search_cache.active_entries / data.search_cache.total_entries) * 100}%`,
                        }}
                      />
                      <div
                        className="h-full bg-warn"
                        style={{
                          width: `${(data.search_cache.expired_entries / data.search_cache.total_entries) * 100}%`,
                        }}
                      />
                    </>
                  ) : null}
                </div>
              </div>

              <div className="mt-5 border-t border-line pt-4">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={
                    data.search_cache.expired_entries === 0 ||
                    purgeMutation.isPending
                  }
                  onClick={() => setConfirmPurge(true)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Bersihkan cache kedaluwarsa (
                  {formatIdInt(data.search_cache.expired_entries)})
                </Button>
              </div>
            </section>
          </div>

          {/* Global Scheduled Announcements Manager */}
          <section
            aria-label="Pengelola pengumuman global"
            className="rounded-2xl border border-line bg-white p-5 shadow-1"
          >
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-cloud text-action">
                  <Megaphone className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Pengumuman Global (/beranda)
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Pasang banner info atau peringatan terjadwal di atas beranda mahasiswa tanpa deploy ulang.
                  </p>
                </div>
              </div>

              <Button
                type="button"
                disabled={!token}
                onClick={() => {
                  setEditingAnn(null);
                  setAnnFormOpen(true);
                }}
              >
                <Plus className="size-4" aria-hidden="true" />
                Buat pengumuman
              </Button>
            </div>

            {announcementsQuery.isLoading ? (
              <div className="h-24 animate-pulse rounded-xl bg-cloud/50 motion-reduce:animate-none" />
            ) : announcements.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-cloud/30 px-4 py-7 text-center font-body text-sm text-ink-muted">
                Belum ada pengumuman global yang dibuat. Klik Buat pengumuman untuk memasang info di beranda mahasiswa.
              </p>
            ) : (
              <ul className="space-y-2.5" role="list">
                {announcements.map((ann) => {
                  const st = announcementStatusMeta(ann.live_status);
                  return (
                    <li
                      key={ann.id}
                      className={cn(
                        "flex flex-col gap-3 rounded-xl border border-line-strong/80 border-l-4 bg-cloud/20 p-3.5 sm:flex-row sm:items-center sm:justify-between",
                        ann.tone === "warn" ? "border-l-warn" : "border-l-action",
                      )}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-pill border px-2.5 py-0.5 font-mono text-[11px] font-medium",
                              st.className,
                            )}
                          >
                            {st.label}
                          </span>
                          <span
                            className={cn(
                              "rounded-md px-2 py-0.5 font-mono text-[11px] font-medium",
                              ann.tone === "warn"
                                ? "bg-warn-bg text-warn"
                                : "bg-cloud text-navy",
                            )}
                          >
                            {ann.tone === "warn" ? "Peringatan" : "Info"}
                          </span>
                          <span className="font-mono text-[11px] text-ink-muted">
                            Mulai: {formatIdDateTime(ann.starts_at)}
                            {ann.ends_at
                              ? ` · Selesai: ${formatIdDateTime(ann.ends_at)}`
                              : ""}
                          </span>
                        </div>
                        <p className="font-head text-sm font-bold text-navy">
                          {ann.title}
                        </p>
                        <p className="font-body text-xs text-ink-muted">
                          {ann.body}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={toggleAnnMutation.isPending}
                          onClick={() => toggleAnnMutation.mutate(ann)}
                        >
                          {ann.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </Button>
                        <button
                          type="button"
                          aria-label={`Edit pengumuman ${ann.title}`}
                          title="Edit pengumuman"
                          onClick={() => {
                            setEditingAnn(ann);
                            setAnnFormOpen(true);
                          }}
                          className="inline-flex size-11 items-center justify-center rounded-xl text-navy transition-colors hover:bg-cloud"
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus pengumuman ${ann.title}`}
                          title="Hapus pengumuman"
                          onClick={() => setDeletingAnn(ann)}
                          className="inline-flex size-11 items-center justify-center rounded-xl text-danger transition-colors hover:bg-danger-bg"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Internal Team Admin Roster */}
          <section
            aria-label="Daftar admin tim internal"
            className="rounded-2xl border border-line bg-white p-5 shadow-1"
          >
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-cloud text-action">
                  <Shield className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Roster Tim Admin Internal ({formatIdInt(teamMembers.length)})
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Hanya menampilkan akun tim dengan peran admin aktif (0 akun mahasiswa). Penambahan admin baru tetap melalui CLI server untuk keamanan.
                  </p>
                </div>
              </div>
            </div>

            {teamQuery.isLoading ? (
              <div className="h-20 animate-pulse rounded-xl bg-cloud/50 motion-reduce:animate-none" />
            ) : teamMembers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-cloud/30 px-4 py-6 text-center font-body text-sm text-ink-muted">
                Belum ada akun admin terdaftar.
              </p>
            ) : (
              <ul className="divide-y divide-line" role="list">
                {teamMembers.map((member) => (
                  <li
                    key={member.id}
                    className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-body text-sm font-semibold text-navy">
                          {member.email}
                        </span>
                        {member.is_self ? (
                          <span className="rounded-pill border border-ok/30 bg-ok-bg px-2.5 py-0.5 font-mono text-[11px] font-medium text-ok">
                            Akun kamu
                          </span>
                        ) : (
                          <span className="rounded-pill border border-line-strong bg-cloud px-2.5 py-0.5 font-mono text-[11px] font-medium text-navy">
                            Admin tim
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-ink-muted">
                        Login terakhir: {formatIdDateTime(member.last_sign_in_at)}
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={member.is_self || revokeTeamMutation.isPending}
                      onClick={() => setRevokingMember(member)}
                    >
                      <UserMinus className="size-3.5" aria-hidden="true" />
                      {member.is_self ? "Aktif (kamu)" : "Cabut akses"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <p className="mt-3 rounded-xl border border-line bg-cloud/30 px-3.5 py-2.5 font-mono text-[11px] text-ink-muted">
              Tambah anggota baru via server CLI: uv --directory apps/api run python scripts/set_admin_role.py --email nama@tim.id --grant
            </p>
          </section>

          {/* Audit Logs Timeline */}
          <section className="rounded-2xl border border-line bg-white p-5 shadow-1">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <ClipboardList className="size-4 text-action" aria-hidden="true" />
                <div>
                  <h2 className="font-head text-base font-bold text-navy">
                    Jejak Audit Tim (50 Aksi Terbaru)
                  </h2>
                  <p className="font-body text-xs text-ink-muted">
                    Diperbarui {formatIdDateTime(data.generated_at)}
                  </p>
                </div>
              </div>

              <div
                role="group"
                aria-label="Filter kategori jejak audit"
                className="flex flex-wrap gap-1.5"
              >
                {[
                  { id: "all" as const, label: "Semua" },
                  { id: "opportunity" as const, label: "Kurasi Lowongan" },
                  { id: "announcements" as const, label: "Pengumuman & Pengingat" },
                  { id: "role" as const, label: "Peran Admin" },
                  { id: "system" as const, label: "Cache & Sistem" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={auditFilter === opt.id}
                    onClick={() => setAuditFilter(opt.id)}
                    className={cn(
                      "min-h-11 rounded-xl border px-3 font-body text-xs font-semibold transition-colors",
                      auditFilter === opt.id
                        ? "border-navy bg-navy text-white"
                        : "border-line bg-white text-navy hover:bg-cloud",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-cloud/30 px-4 py-8 text-center font-body text-sm text-ink-muted">
                Belum ada catatan audit pada kategori ini.
              </p>
            ) : (
              <ol
                className="relative ml-3.5 space-y-4 border-l-2 border-line pl-6"
                role="list"
              >
                {filteredLogs.map((log) => {
                  const meta = auditActionMeta(log.action);
                  const NodeIcon = meta.Icon;
                  return (
                    <li
                      key={String(log.id)}
                      className="relative flex flex-col gap-1.5 rounded-xl border border-line bg-cloud/15 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute top-2.5 -left-[39px] flex size-7 items-center justify-center rounded-full border",
                          meta.nodeClass,
                        )}
                      >
                        <NodeIcon className="size-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-navy">
                            {log.action}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-ink-muted ring-1 ring-line">
                            {meta.label}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate font-body text-xs text-ink-muted">
                          {formatAuditMeta(log.meta)}
                        </p>
                      </div>
                      <time className="shrink-0 font-mono text-xs text-ink-muted">
                        {formatIdDateTime(log.created_at)}
                      </time>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </>
      ) : null}

      {/* Announcement Create / Edit Modal */}
      {token ? (
        <AnnouncementFormDialog
          open={annFormOpen}
          onOpenChange={setAnnFormOpen}
          token={token}
          editing={editingAnn}
          onSaved={() => {
            void queryClient.invalidateQueries({ queryKey: ["admin", "announcements"] });
            void queryClient.invalidateQueries({ queryKey: ["admin", "operations"] });
          }}
        />
      ) : null}

      {/* Confirm Delete Announcement Dialog */}
      <Dialog
        open={Boolean(deletingAnn)}
        onOpenChange={(open) => {
          if (!open) setDeletingAnn(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-head text-base font-bold text-navy">
              Hapus pengumuman global?
            </DialogTitle>
            <DialogDescription className="font-body text-sm text-ink-muted">
              Pengumuman <strong>{deletingAnn?.title}</strong> akan dihapus permanen dan tidak lagi tampil di beranda mahasiswa.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingAnn(null)}
              disabled={deleteAnnMutation.isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteAnnMutation.isPending || !deletingAnn}
              onClick={() => {
                if (deletingAnn) deleteAnnMutation.mutate(deletingAnn.id);
              }}
            >
              {deleteAnnMutation.isPending ? "Menghapus..." : "Hapus permanen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Retry Failed Reminders Dialog */}
      <Dialog
        open={confirmRetryReminders}
        onOpenChange={setConfirmRetryReminders}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-head text-base font-bold text-navy">
              Reset & kirim ulang pengingat email gagal?
            </DialogTitle>
            <DialogDescription className="font-body text-sm text-ink-muted">
              Antrean pengingat gagal yang tanggal kirimnya masih hari ini atau mendatang akan direset status galatnya agar dikirim ulang pada siklus pengiriman berikutnya.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmRetryReminders(false)}
              disabled={retryRemindersMutation.isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={retryRemindersMutation.isPending}
              onClick={() => retryRemindersMutation.mutate()}
            >
              {retryRemindersMutation.isPending
                ? "Mereset antrean..."
                : "Ya, reset antrean gagal"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Revoke Team Admin Dialog */}
      <Dialog
        open={Boolean(revokingMember)}
        onOpenChange={(open) => {
          if (!open) setRevokingMember(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-head text-base font-bold text-navy">
              Cabut hak admin tim?
            </DialogTitle>
            <DialogDescription className="font-body text-sm text-ink-muted">
              Akun <strong>{revokingMember?.email}</strong> tidak lagi bisa mengakses Pusat Tim setelah sesi tokennya diperbarui. Aksi ini tercatat di jejak audit.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRevokingMember(null)}
              disabled={revokeTeamMutation.isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={revokeTeamMutation.isPending || !revokingMember}
              onClick={() => {
                if (revokingMember) revokeTeamMutation.mutate(revokingMember.id);
              }}
            >
              {revokeTeamMutation.isPending ? "Mencabut..." : "Ya, cabut akses"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Purge Cache Dialog */}
      <Dialog open={confirmPurge} onOpenChange={setConfirmPurge}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-head text-base font-bold text-navy">
              Bersihkan cache pencarian kedaluwarsa?
            </DialogTitle>
            <DialogDescription className="font-body text-sm text-ink-muted">
              Entri cache pencarian yang sudah lewat masa berlakunya akan dihapus dan aksi ini akan dicatat ke jejak audit tim.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmPurge(false)}
              disabled={purgeMutation.isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={purgeMutation.isPending}
              onClick={() => purgeMutation.mutate()}
            >
              {purgeMutation.isPending ? "Membersihkan..." : "Ya, bersihkan cache"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

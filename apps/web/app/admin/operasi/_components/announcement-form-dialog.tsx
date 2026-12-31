"use client";

import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Megaphone } from "lucide-react";
import { type FormEvent, useState } from "react";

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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import {
  type AnnouncementTone,
  type SiteAnnouncement,
  type SiteAnnouncementPayload,
  createAdminAnnouncement,
  updateAdminAnnouncement,
} from "@/lib/api/admin";
import { problemMessage } from "@/lib/api/problem";
import { cn } from "@/lib/utils";

type AnnFormState = {
  title: string;
  body: string;
  tone: AnnouncementTone;
  cta_label: string;
  cta_href: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
};

function toLocalDateTimeValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

function localToIso(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const dt = new Date(cleaned);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
}

function initialAnnState(editing: SiteAnnouncement | null): AnnFormState {
  if (!editing) {
    return {
      title: "",
      body: "",
      tone: "info",
      cta_label: "",
      cta_href: "",
      starts_at: "",
      ends_at: "",
      is_active: true,
    };
  }
  return {
    title: editing.title,
    body: editing.body,
    tone: editing.tone === "warn" ? "warn" : "info",
    cta_label: editing.cta_label ?? "",
    cta_href: editing.cta_href ?? "",
    starts_at: toLocalDateTimeValue(editing.starts_at),
    ends_at: toLocalDateTimeValue(editing.ends_at),
    is_active: editing.is_active,
  };
}

export function AnnouncementFormDialog({
  open,
  onOpenChange,
  token,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  editing: SiteAnnouncement | null;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <AnnouncementFormBody
          key={editing?.id ?? "new-ann"}
          onOpenChange={onOpenChange}
          token={token}
          editing={editing}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  );
}

function AnnouncementFormBody({
  onOpenChange,
  token,
  editing,
  onSaved,
}: {
  onOpenChange: (open: boolean) => void;
  token: string;
  editing: SiteAnnouncement | null;
  onSaved: () => void;
}) {
  const { show } = useToast();
  const [form, setForm] = useState<AnnFormState>(() => initialAnnState(editing));
  const [error, setError] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: (payload: SiteAnnouncementPayload) =>
      editing
        ? updateAdminAnnouncement(token, editing.id, payload)
        : createAdminAnnouncement(token, payload),
    onSuccess: () => {
      show(
        editing
          ? "Pengumuman global berhasil diperbarui."
          : "Pengumuman global berhasil dibuat.",
      );
      onSaved();
      onOpenChange(false);
    },
    onError: (err) => setError(problemMessage(err)),
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (form.title.trim().length < 3) {
      setError("Judul pengumuman minimal 3 karakter.");
      return;
    }
    if (form.body.trim().length < 5) {
      setError("Isi pengumuman minimal 5 karakter.");
      return;
    }
    const startsIso = localToIso(form.starts_at);
    const endsIso = localToIso(form.ends_at);
    if (startsIso && endsIso && new Date(endsIso) <= new Date(startsIso)) {
      setError("Waktu berakhir harus lebih lambat dari waktu mulai.");
      return;
    }

    saveMutation.mutate({
      title: form.title.trim(),
      body: form.body.trim(),
      tone: form.tone,
      cta_label: form.cta_label.trim() || null,
      cta_href: form.cta_href.trim() || null,
      starts_at: startsIso,
      ends_at: endsIso,
      is_active: form.is_active,
    });
  }

  const isWarn = form.tone === "warn";

  return (
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle className="font-head text-lg font-bold text-navy">
          {editing ? "Edit Pengumuman Global" : "Buat Pengumuman Global"}
        </DialogTitle>
        <DialogDescription className="font-body text-sm text-ink-muted">
          Tampil sebagai banner tipis yang dapat ditutup di bagian atas beranda mahasiswa tanpa perlu deploy ulang.
        </DialogDescription>
      </DialogHeader>

      {/* Live Preview Strip */}
      <div className="space-y-1.5">
        <p className="font-mono text-[11px] font-semibold text-ink-muted uppercase">
          Pratinjau di /beranda
        </p>
        <div
          className={cn(
            "flex items-start gap-3 rounded-2xl border px-4 py-3",
            isWarn
              ? "border-warn/35 bg-warn-bg/75 text-navy"
              : "border-line-strong bg-cloud/70 text-navy",
          )}
        >
          <span
            className={cn(
              "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl text-white",
              isWarn ? "bg-warn" : "bg-action",
            )}
          >
            {isWarn ? (
              <AlertTriangle className="size-4" aria-hidden="true" />
            ) : (
              <Megaphone className="size-4" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-head text-sm font-bold text-navy">
              {form.title.trim() || "Judul pengumuman akan muncul di sini"}
            </p>
            <p className="mt-0.5 font-body text-xs text-ink-muted">
              {form.body.trim() ||
                "Tulis informasi singkat untuk mahasiswa, misalnya jadwal pendaftaran magang atau pemeliharaan server."}
            </p>
          </div>
          {form.cta_href.trim() ? (
            <span className="shrink-0 rounded-xl bg-navy px-3 py-1.5 font-body text-xs font-semibold text-white">
              {form.cta_label.trim() || "Lihat detail"}
            </span>
          ) : null}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger-bg p-3 text-sm text-danger"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <form id="admin-announcement-form" onSubmit={handleSubmit} className="space-y-3.5">
        <label className="block space-y-1 font-body text-xs font-semibold text-navy">
          Judul pengumuman *
          <Input
            id="ann-title"
            name="title"
            required
            maxLength={120}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Pendaftaran Magang BUMN 2027 dibuka"
          />
        </label>

        <label className="block space-y-1 font-body text-xs font-semibold text-navy">
          Isi singkat *
          <Textarea
            id="ann-body"
            name="body"
            required
            rows={3}
            maxLength={320}
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            placeholder="Cek kecocokan profilmu dan lengkapi dokumen wajib sebelum tenggat ditutup."
          />
        </label>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <label className="block space-y-1 font-body text-xs font-semibold text-navy">
            Nada banner
            <select
              id="ann-tone"
              name="tone"
              value={form.tone}
              onChange={(e) =>
                setForm({ ...form, tone: e.target.value as AnnouncementTone })
              }
              className="flex h-11 w-full rounded-sm border border-line-strong bg-white px-3 font-body text-sm text-navy"
            >
              <option value="info">Informasi (Biru)</option>
              <option value="warn">Peringatan (Kuning)</option>
            </select>
          </label>

          <label className="block space-y-1 font-body text-xs font-semibold text-navy">
            Label tombol (opsional)
            <Input
              id="ann-cta-label"
              name="cta_label"
              maxLength={40}
              value={form.cta_label}
              onChange={(e) => setForm({ ...form, cta_label: e.target.value })}
              placeholder="Eksplor Magang"
            />
          </label>

          <label className="block space-y-1 font-body text-xs font-semibold text-navy">
            Tujuan tautan (opsional)
            <Input
              id="ann-cta-href"
              name="cta_href"
              maxLength={300}
              value={form.cta_href}
              onChange={(e) => setForm({ ...form, cta_href: e.target.value })}
              placeholder="/lowongan atau https://..."
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <label className="block space-y-1 font-body text-xs font-semibold text-navy">
            Mulai tayang (kosong = langsung tayang)
            <Input
              id="ann-starts-at"
              name="starts_at"
              type="datetime-local"
              value={form.starts_at}
              onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
            />
          </label>

          <label className="block space-y-1 font-body text-xs font-semibold text-navy">
            Berakhir otomatis (opsional)
            <Input
              id="ann-ends-at"
              name="ends_at"
              type="datetime-local"
              value={form.ends_at}
              onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-cloud/35 px-4 py-3">
          <div>
            <p className="font-body text-sm font-semibold text-navy">
              Aktifkan pengumuman
            </p>
            <p className="font-body text-xs text-ink-muted">
              Nonaktifkan kapan saja untuk menyembunyikan dari beranda mahasiswa.
            </p>
          </div>
          <Switch
            checked={form.is_active}
            onCheckedChange={(checked) => setForm({ ...form, is_active: checked })}
            aria-label="Aktifkan pengumuman"
          />
        </div>
      </form>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
          disabled={saveMutation.isPending}
        >
          Batal
        </Button>
        <Button
          type="submit"
          form="admin-announcement-form"
          disabled={saveMutation.isPending}
        >
          {saveMutation.isPending ? (
            <Loader2
              className="size-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : null}
          {editing ? "Simpan perubahan" : "Terbitkan pengumuman"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

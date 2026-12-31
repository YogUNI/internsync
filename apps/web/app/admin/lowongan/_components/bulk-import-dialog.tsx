"use client";

import { useMutation } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  XCircle,
} from "lucide-react";
import { type ChangeEvent, useState } from "react";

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
  type AdminBulkImportResponse,
  type BulkImportRowStatus,
  buildOpportunityCsvTemplate,
  bulkImportAdminOpportunities,
  formatIdInt,
  parseOpportunityImportFile,
} from "@/lib/api/admin";
import { problemMessage } from "@/lib/api/problem";
import { cn } from "@/lib/utils";

function rowStatusMeta(status: BulkImportRowStatus): {
  label: string;
  className: string;
  Icon: typeof CheckCircle2;
} {
  if (status === "valid") {
    return {
      label: "Siap terbit",
      className: "border-ok/30 bg-ok-bg text-ok",
      Icon: CheckCircle2,
    };
  }
  if (status === "duplicate") {
    return {
      label: "Duplikat",
      className: "border-warn/30 bg-warn-bg text-warn",
      Icon: Copy,
    };
  }
  return {
    label: "Perlu diperbaiki",
    className: "border-danger/30 bg-danger-bg text-danger",
    Icon: XCircle,
  };
}

export type BulkImportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  onImported: () => void;
};

export function BulkImportDialog({
  open,
  onOpenChange,
  token,
  onImported,
}: BulkImportDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <BulkImportBody
          onOpenChange={onOpenChange}
          token={token}
          onImported={onImported}
        />
      ) : null}
    </Dialog>
  );
}

function BulkImportBody({
  onOpenChange,
  token,
  onImported,
}: Omit<BulkImportDialogProps, "open">) {
  const { show } = useToast();
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedItems, setParsedItems] = useState<Record<string, unknown>[]>([]);
  const [preview, setPreview] = useState<AdminBulkImportResponse | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const dryRunMutation = useMutation({
    mutationFn: (items: Record<string, unknown>[]) =>
      bulkImportAdminOpportunities(token, {
        items,
        dry_run: true,
        skip_duplicates: true,
      }),
    onSuccess: (res) => {
      setPreview(res);
      setLocalError(null);
    },
    onError: (err) => {
      setPreview(null);
      setLocalError(problemMessage(err));
    },
  });

  const commitMutation = useMutation({
    mutationFn: () =>
      bulkImportAdminOpportunities(token, {
        items: parsedItems,
        dry_run: false,
        skip_duplicates: true,
      }),
    onSuccess: (res) => {
      show(
        `${formatIdInt(res.inserted_count)} lowongan berhasil dipublikasikan (${formatIdInt(res.skipped_duplicates)} duplikat dilewati).`,
      );
      onImported();
      onOpenChange(false);
    },
    onError: (err) => {
      setLocalError(problemMessage(err));
    },
  });

  function handleDownloadTemplate() {
    const csv = buildOpportunityCsvTemplate();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "templat-impor-lowongan-internsync.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    show("Templat CSV impor lowongan berhasil diunduh.");
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setLocalError(null);
    setPreview(null);
    setFileName(file.name);

    try {
      const text = await file.text();
      const items = parseOpportunityImportFile(file.name, text);
      setParsedItems(items);
      dryRunMutation.mutate(items);
    } catch (err) {
      setParsedItems([]);
      setLocalError(
        err instanceof Error ? err.message : "Gagal membaca berkas impor.",
      );
    }
  }

  return (
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle className="font-head text-lg font-bold text-navy">
          Impor Massal Lowongan (CSV / JSON)
        </DialogTitle>
        <DialogDescription className="font-body text-sm text-ink-muted">
          Unggah hingga 100 lowongan sekaligus. Sistem akan memvalidasi tiap baris dan mendeteksi duplikat sebelum dipublikasikan ke Eksplor Magang.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        {/* Step 1: Template + File Picker */}
        <div className="rounded-xl border border-line bg-cloud/40 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="font-head text-sm font-semibold text-navy">
                1. Siapkan berkas CSV atau JSON
              </p>
              <p className="font-body text-xs text-ink-muted">
                Pisahkan banyak skill atau jurusan dalam 1 kolom memakai titik koma (contoh: SQL;Python;Excel).
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadTemplate}
            >
              <Download className="size-4" aria-hidden="true" />
              Unduh templat CSV
            </Button>
          </div>

          <div className="mt-3.5 border-t border-line pt-3.5">
            <label
              htmlFor="admin-bulk-import-file"
              className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong bg-white px-4 py-4 text-center transition-colors hover:border-action hover:bg-cloud/30"
            >
              <FileSpreadsheet className="size-5 text-action" aria-hidden="true" />
              <span className="font-body text-sm font-semibold text-navy">
                {fileName ? `Berkas dipilih: ${fileName}` : "Pilih berkas .csv atau .json"}
              </span>
              <span className="font-mono text-xs text-ink-muted">
                Maksimal 100 baris · Otomatis cek duplikat sebelum simpan
              </span>
              <input
                id="admin-bulk-import-file"
                name="import_file"
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={(e) => void handleFileChange(e)}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {localError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger-bg p-3.5 text-sm text-danger"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{localError}</span>
          </div>
        ) : null}

        {dryRunMutation.isPending ? (
          <div className="flex items-center justify-center gap-2.5 rounded-xl border border-line bg-cloud/30 py-8 font-body text-sm text-navy">
            <Loader2
              className="size-4 animate-spin text-action motion-reduce:animate-none"
              aria-hidden="true"
            />
            Memvalidasi baris dan memeriksa duplikat katalog...
          </div>
        ) : null}

        {/* Step 2: Validation Preview */}
        {preview ? (
          <div
            data-testid="bulk-import-preview"
            className="space-y-3 rounded-xl border border-line bg-white p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-head text-sm font-bold text-navy">
                2. Pratinjau Validasi ({formatIdInt(preview.total_rows)} baris)
              </p>
              <div className="flex flex-wrap gap-1.5 font-mono text-xs tabular-nums">
                <span className="rounded-pill border border-ok/30 bg-ok-bg px-2.5 py-0.5 font-medium text-ok">
                  Siap terbit: {formatIdInt(preview.valid_count)}
                </span>
                <span className="rounded-pill border border-warn/30 bg-warn-bg px-2.5 py-0.5 font-medium text-warn">
                  Duplikat: {formatIdInt(preview.skipped_duplicates)}
                </span>
                <span className="rounded-pill border border-danger/30 bg-danger-bg px-2.5 py-0.5 font-medium text-danger">
                  Perlu diperbaiki: {formatIdInt(preview.invalid_count)}
                </span>
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto rounded-xl border border-line">
              <ul className="divide-y divide-line" role="list">
                {preview.rows.map((r) => {
                  const meta = rowStatusMeta(r.status);
                  const Icon = meta.Icon;
                  return (
                    <li
                      key={`${r.row_number}-${r.title}`}
                      className="flex flex-col gap-1.5 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-body text-xs font-semibold text-navy">
                          <span className="mr-1.5 font-mono text-ink-muted">
                            #{r.row_number}
                          </span>
                          {r.title} · {r.company}
                        </p>
                        <p className="mt-0.5 font-body text-[11px] text-ink-muted">
                          {r.reason}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1 self-start rounded-pill border px-2.5 py-0.5 font-mono text-[11px] font-medium sm:self-center",
                          meta.className,
                        )}
                      >
                        <Icon className="size-3" aria-hidden="true" />
                        {meta.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        ) : null}
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
          disabled={commitMutation.isPending}
        >
          Batal
        </Button>
        <Button
          type="button"
          disabled={
            !preview ||
            preview.valid_count === 0 ||
            dryRunMutation.isPending ||
            commitMutation.isPending
          }
          onClick={() => commitMutation.mutate()}
        >
          {commitMutation.isPending ? (
            <Loader2
              className="size-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : (
            <Upload className="size-4" aria-hidden="true" />
          )}
          {commitMutation.isPending
            ? "Mempublikasikan..."
            : preview && preview.valid_count > 0
              ? `Publikasikan ${formatIdInt(preview.valid_count)} lowongan valid`
              : "Publikasikan lowongan valid"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

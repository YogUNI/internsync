"use client";

import { useMutation } from "@tanstack/react-query";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Cpu,
  Loader2,
} from "lucide-react";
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
  type AdminOpportunityPayload,
  type AdminOpportunityRow,
  type OpportunityDomain,
  type OpportunityProgramType,
  type OpportunityWorkMode,
  createAdminOpportunity,
  draftAdminOpportunityFromText,
  updateAdminOpportunity,
} from "@/lib/api/admin";
import { problemMessage } from "@/lib/api/problem";

export const DOMAIN_OPTIONS: readonly { value: OpportunityDomain; label: string }[] = [
  { value: "teknologi", label: "Teknologi & Rekayasa Perangkat Lunak" },
  { value: "data", label: "Data & Analitik" },
  { value: "desain", label: "Desain & UI/UX" },
  { value: "pemasaran", label: "Pemasaran & Konten" },
  { value: "keuangan", label: "Keuangan & Akuntansi" },
  { value: "sdm", label: "SDM & Psikologi" },
  { value: "bisnis", label: "Bisnis, Produk & Operasi" },
  { value: "hukum", label: "Hukum & Kepatuhan" },
  { value: "teknik", label: "Teknik & Manufaktur" },
  { value: "lainnya", label: "Lainnya" },
];

export const WORK_MODE_OPTIONS: readonly {
  value: OpportunityWorkMode;
  label: string;
}[] = [
  { value: "hybrid", label: "Hybrid" },
  { value: "remote", label: "Remote" },
  { value: "onsite", label: "Onsite" },
  { value: "tidak_disebutkan", label: "Tidak disebutkan" },
];

export const PROGRAM_TYPE_OPTIONS: readonly {
  value: OpportunityProgramType;
  label: string;
}[] = [
  { value: "mandiri", label: "Magang Mandiri" },
  { value: "program_resmi", label: "Program Resmi (BUMN / Kampus)" },
  { value: "wajib_kuliah", label: "Wajib Kuliah / KP" },
  { value: "tidak_jelas", label: "Belum jelas" },
];

const DOCUMENT_OPTIONS: readonly { id: string; label: string }[] = [
  { id: "cv", label: "CV" },
  { id: "transkrip", label: "Transkrip nilai" },
  { id: "portofolio", label: "Portofolio" },
  { id: "surat_pengantar", label: "Surat pengantar kampus" },
  { id: "ktm", label: "KTM aktif" },
  { id: "sertifikat", label: "Sertifikat pendukung" },
];

type FormState = {
  title: string;
  company: string;
  domain: OpportunityDomain;
  location: string;
  work_mode: OpportunityWorkMode;
  program_type: OpportunityProgramType;
  min_semester: string;
  min_gpa: string;
  duration_months: string;
  majorsText: string;
  skillsText: string;
  required_documents: string[];
  deadline: string;
  source_platform: string;
  source_url: string;
  description: string;
  is_active: boolean;
};

function emptyFormState(): FormState {
  return {
    title: "",
    company: "",
    domain: "teknologi",
    location: "Indonesia",
    work_mode: "hybrid",
    program_type: "mandiri",
    min_semester: "",
    min_gpa: "",
    duration_months: "",
    majorsText: "",
    skillsText: "",
    required_documents: ["cv"],
    deadline: "",
    source_platform: "Portal Resmi",
    source_url: "",
    description: "",
    is_active: true,
  };
}

function rowToFormState(row: AdminOpportunityRow): FormState {
  return {
    title: row.title || "",
    company: row.company || "",
    domain: row.domain || "lainnya",
    location: row.location || "Indonesia",
    work_mode: row.work_mode || "tidak_disebutkan",
    program_type: row.program_type || "mandiri",
    min_semester: row.min_semester !== null && row.min_semester !== undefined ? String(row.min_semester) : "",
    min_gpa: row.min_gpa !== null && row.min_gpa !== undefined ? String(row.min_gpa) : "",
    duration_months:
      row.duration_months !== null && row.duration_months !== undefined
        ? String(row.duration_months)
        : "",
    majorsText: (row.majors || []).join(", "),
    skillsText: (row.skills || []).join(", "),
    required_documents: row.required_documents?.length ? row.required_documents : ["cv"],
    deadline: row.deadline ? row.deadline.slice(0, 10) : "",
    source_platform: row.source_platform || "Portal Resmi",
    source_url: row.source_url || "",
    description: row.description || "",
    is_active: row.is_active ?? true,
  };
}

function parseCsvList(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const cleaned = part.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

export type OpportunityFormSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  editing: AdminOpportunityRow | null;
  onSaved: () => void;
};

export function OpportunityFormSheet({
  open,
  onOpenChange,
  token,
  editing,
  onSaved,
}: OpportunityFormSheetProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <OpportunityFormBody
          key={editing?.id ?? "new"}
          onOpenChange={onOpenChange}
          token={token}
          editing={editing}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  );
}

function OpportunityFormBody({
  onOpenChange,
  token,
  editing,
  onSaved,
}: Omit<OpportunityFormSheetProps, "open">) {
  const { show } = useToast();
  const [form, setForm] = useState<FormState>(() =>
    editing ? rowToFormState(editing) : emptyFormState(),
  );
  const [autoOpen, setAutoOpen] = useState(() => !editing);
  const [rawText, setRawText] = useState("");
  const [rawUrl, setRawUrl] = useState("");
  const [draftWarnings, setDraftWarnings] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const draftMutation = useMutation({
    mutationFn: () =>
      draftAdminOpportunityFromText(token, {
        text: rawText.trim(),
        source_url: rawUrl.trim() || null,
      }),
    onSuccess: (res) => {
      const d = res.draft;
      setForm((prev) => ({
        ...prev,
        title: d.title || prev.title,
        company: d.company || prev.company,
        domain: d.domain || prev.domain,
        location: d.location || prev.location,
        work_mode: d.work_mode || prev.work_mode,
        program_type: d.program_type || prev.program_type,
        min_semester: d.min_semester !== null ? String(d.min_semester) : "",
        min_gpa: d.min_gpa !== null ? String(d.min_gpa) : "",
        duration_months: d.duration_months !== null ? String(d.duration_months) : "",
        majorsText: d.majors.join(", "),
        skillsText: d.skills.join(", "),
        required_documents: d.required_documents.length ? d.required_documents : ["cv"],
        deadline: d.deadline ?? "",
        source_platform: d.source_platform || prev.source_platform,
        source_url: d.source_url || prev.source_url,
        description: d.description || prev.description,
      }));
      setDraftWarnings(res.warnings);
      setFormError(null);
      show("Draf lowongan terisi otomatis. Periksa sebelum menyimpan.");
    },
    onError: (err) => {
      setFormError(problemMessage(err));
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: AdminOpportunityPayload) => {
      if (editing) {
        return updateAdminOpportunity(token, editing.id, payload);
      }
      return createAdminOpportunity(token, payload);
    },
    onSuccess: () => {
      show(
        editing
          ? "Lowongan di katalog berhasil diperbarui."
          : "Lowongan baru berhasil ditambahkan ke Eksplor Magang.",
      );
      onSaved();
      onOpenChange(false);
    },
    onError: (err) => {
      setFormError(problemMessage(err));
    },
  });

  function toggleDocument(docId: string) {
    setForm((prev) => {
      const exists = prev.required_documents.includes(docId);
      const next = exists
        ? prev.required_documents.filter((d) => d !== docId)
        : [...prev.required_documents, docId];
      return { ...prev, required_documents: next.length ? next : ["cv"] };
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (form.title.trim().length < 2 || form.company.trim().length < 2) {
      setFormError("Judul posisi dan nama perusahaan wajib diisi (minimal 2 karakter).");
      return;
    }
    if (form.description.trim().length < 10) {
      setFormError("Deskripsi ringkas lowongan minimal 10 karakter.");
      return;
    }

    const parsedSem = form.min_semester.trim()
      ? Number.parseInt(form.min_semester.trim(), 10)
      : null;
    if (parsedSem !== null && (Number.isNaN(parsedSem) || parsedSem < 1 || parsedSem > 14)) {
      setFormError("Semester minimal harus antara 1 sampai 14.");
      return;
    }

    const parsedGpa = form.min_gpa.trim()
      ? Number.parseFloat(form.min_gpa.trim().replace(",", "."))
      : null;
    if (parsedGpa !== null && (Number.isNaN(parsedGpa) || parsedGpa < 0 || parsedGpa > 4)) {
      setFormError("IPK minimal harus antara 0,00 sampai 4,00.");
      return;
    }

    const parsedDur = form.duration_months.trim()
      ? Number.parseFloat(form.duration_months.trim().replace(",", "."))
      : null;
    if (parsedDur !== null && (Number.isNaN(parsedDur) || parsedDur <= 0 || parsedDur > 24)) {
      setFormError("Durasi magang harus antara 1 sampai 24 bulan.");
      return;
    }

    const payload: AdminOpportunityPayload = {
      title: form.title.trim(),
      company: form.company.trim(),
      domain: form.domain,
      location: form.location.trim() || "Indonesia",
      work_mode: form.work_mode,
      program_type: form.program_type,
      min_semester: parsedSem,
      min_gpa: parsedGpa,
      duration_months: parsedDur,
      majors: parseCsvList(form.majorsText),
      skills: parseCsvList(form.skillsText),
      required_documents: form.required_documents.length ? form.required_documents : ["cv"],
      deadline: form.deadline.trim() || null,
      source_platform: form.source_platform.trim() || "Portal Resmi",
      source_url: form.source_url.trim() || null,
      source_type: editing?.source_type ?? "curated",
      description: form.description.trim(),
      is_active: form.is_active,
    };

    saveMutation.mutate(payload);
  }

  return (
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-head text-lg font-bold text-navy">
            {editing ? "Edit Lowongan Katalog" : "Tambah Lowongan ke Eksplor Magang"}
          </DialogTitle>
          <DialogDescription className="font-body text-sm text-ink-muted">
            Perubahan di sini langsung sinkron ke halaman Eksplor Magang mahasiswa.
          </DialogDescription>
        </DialogHeader>

        {/* AI Auto-Prefill Accordion */}
        <section className="rounded-xl border border-line bg-cloud/40 p-3.5">
          <button
            type="button"
            onClick={() => setAutoOpen((v) => !v)}
            aria-expanded={autoOpen}
            className="flex min-h-11 w-full items-center justify-between gap-2 text-left"
          >
            <span className="flex items-center gap-2 font-head text-sm font-semibold text-navy">
              <Cpu className="size-4 text-action" aria-hidden="true" />
              Isi otomatis dari teks atau tautan loker
            </span>
            {autoOpen ? (
              <ChevronUp className="size-4 text-ink-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-4 text-ink-muted" aria-hidden="true" />
            )}
          </button>

          {autoOpen ? (
            <div className="mt-3 space-y-3 border-t border-line pt-3">
              <p className="font-body text-xs text-ink-muted">
                Tempel teks pengumuman atau tautan publik lowongan. Engine INTERNSYNC akan membaca syaratnya tanpa membuat catatan palsu di profil mahasiswa.
              </p>
              <div className="space-y-2">
                <label className="block font-body text-xs font-semibold text-navy">
                  Tautan lowongan publik (opsional)
                  <Input
                    id="draft-source-url"
                    name="draft_source_url"
                    type="url"
                    value={rawUrl}
                    onChange={(e) => setRawUrl(e.target.value)}
                    placeholder="https://glints.com/id/opportunities/..."
                    className="mt-1 bg-white"
                  />
                </label>
                <label className="block font-body text-xs font-semibold text-navy">
                  Atau tempel teks lowongan
                  <Textarea
                    id="draft-raw-text"
                    name="draft_raw_text"
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder="Tempel kualifikasi, tenggat, lokasi, dan deskripsi magang di sini..."
                    rows={4}
                    className="mt-1 bg-white"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    draftMutation.isPending ||
                    (rawText.trim().length < 20 && !rawUrl.trim())
                  }
                  onClick={() => draftMutation.mutate()}
                >
                  {draftMutation.isPending ? (
                    <Loader2
                      className="size-4 animate-spin motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                  ) : (
                    <Cpu className="size-4" aria-hidden="true" />
                  )}
                  {draftMutation.isPending
                    ? "Membaca dengan Engine..."
                    : "Baca otomatis dengan Engine"}
                </Button>
                <span className="font-mono text-[11px] text-ink-muted">
                  Minimal 20 karakter teks atau 1 URL publik
                </span>
              </div>

              {draftWarnings.length > 0 ? (
                <div className="rounded-xl border border-warn/30 bg-warn-bg p-3 text-xs text-warn">
                  <ul className="list-disc space-y-1 pl-4">
                    {draftWarnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger-bg p-3 text-sm text-danger"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        ) : null}

        <form id="admin-opportunity-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Judul posisi *
              <Input
                id="opp-title"
                name="title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Data Analyst Intern"
              />
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Nama perusahaan *
              <Input
                id="opp-company"
                name="company"
                required
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="PT Nusantara Analitika"
              />
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Bidang *
              <select
                id="opp-domain"
                name="domain"
                value={form.domain}
                onChange={(e) =>
                  setForm({ ...form, domain: e.target.value as OpportunityDomain })
                }
                className="flex h-11 w-full rounded-sm border border-line-strong bg-white px-3 font-body text-sm text-navy"
              >
                {DOMAIN_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Mode kerja *
              <select
                id="opp-work-mode"
                name="work_mode"
                value={form.work_mode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    work_mode: e.target.value as OpportunityWorkMode,
                  })
                }
                className="flex h-11 w-full rounded-sm border border-line-strong bg-white px-3 font-body text-sm text-navy"
              >
                {WORK_MODE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Jenis program *
              <select
                id="opp-program-type"
                name="program_type"
                value={form.program_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    program_type: e.target.value as OpportunityProgramType,
                  })
                }
                className="flex h-11 w-full rounded-sm border border-line-strong bg-white px-3 font-body text-sm text-navy"
              >
                {PROGRAM_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Lokasi *
              <Input
                id="opp-location"
                name="location"
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Jakarta Selatan"
              />
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Tenggat lamaran
              <Input
                id="opp-deadline"
                name="deadline"
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              />
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Durasi (bulan)
              <Input
                id="opp-duration"
                name="duration_months"
                type="number"
                min={1}
                max={24}
                step="0.5"
                value={form.duration_months}
                onChange={(e) =>
                  setForm({ ...form, duration_months: e.target.value })
                }
                placeholder="6"
              />
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Minimal semester (1 sampai 14)
              <Input
                id="opp-min-semester"
                name="min_semester"
                type="number"
                min={1}
                max={14}
                value={form.min_semester}
                onChange={(e) => setForm({ ...form, min_semester: e.target.value })}
                placeholder="5"
              />
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Minimal IPK (0,00 sampai 4,00)
              <Input
                id="opp-min-gpa"
                name="min_gpa"
                type="number"
                min={0}
                max={4}
                step="0.01"
                value={form.min_gpa}
                onChange={(e) => setForm({ ...form, min_gpa: e.target.value })}
                placeholder="3.20"
              />
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Platform sumber *
              <Input
                id="opp-source-platform"
                name="source_platform"
                required
                value={form.source_platform}
                onChange={(e) =>
                  setForm({ ...form, source_platform: e.target.value })
                }
                placeholder="Portal Resmi, Glints, atau LinkedIn"
              />
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Tautan sumber resmi
              <Input
                id="opp-source-url"
                name="source_url"
                type="url"
                value={form.source_url}
                onChange={(e) => setForm({ ...form, source_url: e.target.value })}
                placeholder="https://perusahaan.id/karir/magang"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Jurusan yang diterima (pisahkan dengan koma)
              <Input
                id="opp-majors"
                name="majors"
                value={form.majorsText}
                onChange={(e) => setForm({ ...form, majorsText: e.target.value })}
                placeholder="Informatika, Sistem Informasi, Statistika"
              />
            </label>

            <label className="block space-y-1 font-body text-xs font-semibold text-navy">
              Keterampilan utama (pisahkan dengan koma)
              <Input
                id="opp-skills"
                name="skills"
                value={form.skillsText}
                onChange={(e) => setForm({ ...form, skillsText: e.target.value })}
                placeholder="SQL, Python, Excel, Tableau"
              />
            </label>
          </div>

          <fieldset className="space-y-2">
            <legend className="font-body text-xs font-semibold text-navy">
              Dokumen wajib
            </legend>
            <div className="flex flex-wrap gap-2">
              {DOCUMENT_OPTIONS.map((doc) => {
                const checked = form.required_documents.includes(doc.id);
                return (
                  <label
                    key={doc.id}
                    className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors ${
                      checked
                        ? "border-action bg-cloud text-navy"
                        : "border-line bg-white text-ink-muted hover:border-line-strong"
                    }`}
                  >
                    <input
                      id={`opp-doc-${doc.id}`}
                      name={`doc_${doc.id}`}
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDocument(doc.id)}
                      className="size-4 accent-action"
                    />
                    {doc.label}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <label className="block space-y-1 font-body text-xs font-semibold text-navy">
            Deskripsi ringkas lowongan *
            <Textarea
              id="opp-description"
              name="description"
              required
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Ringkasan tanggung jawab, syarat utama, dan informasi program magang."
            />
          </label>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-cloud/35 px-4 py-3">
            <div>
              <p className="font-body text-sm font-semibold text-navy">
                Tampilkan aktif di Eksplor Magang
              </p>
              <p className="font-body text-xs text-ink-muted">
                Nonaktifkan untuk mengarsipkan tanpa menghapus riwayat katalog.
              </p>
            </div>
            <Switch
              checked={form.is_active}
              onCheckedChange={(checked) => setForm({ ...form, is_active: checked })}
              aria-label="Aktif di Eksplor Magang"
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
            form="admin-opportunity-form"
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <Loader2
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : null}
            {editing ? "Simpan perubahan" : "Publikasikan lowongan"}
          </Button>
        </DialogFooter>
      </DialogContent>
  );
}

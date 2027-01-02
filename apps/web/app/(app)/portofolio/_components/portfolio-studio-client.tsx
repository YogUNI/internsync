"use client";

import {
  Briefcase,
  Camera,
  Check,
  Copy,
  ExternalLink,
  Eye,
  FileDown,
  FileUp,
  FolderKanban,
  Globe,
  Layers,
  Lock,
  Maximize2,
  Monitor,
  Palette,
  Plus,
  Presentation,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Undo2,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PortfolioRenderer } from "@/components/portfolio/portfolio-renderer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import {
  addCustomBlock,
  applyPortfolioDesignPatch,
  buildPortfolioFromProfile,
  clearPortfolioDesignSnapshot,
  consumePendingPortfolioDesignPatch,
  createStarterCustomBlock,
  estimatePortfolioMediaBytes,
  formatMediaSizeMb,
  MAX_CUSTOM_BLOCKS,
  MAX_PORTFOLIO_EXPERIENCES,
  MAX_PORTFOLIO_SKILLS,
  PORTFOLIO_TEMPLATES,
  publishPortfolioDesignSnapshot,
  removeCustomBlock,
  reorderPortfolioSection,
  resolvePortfolioAccent,
  resolvePortfolioTemplate,
  sanitizePublicPortfolio,
  slugifyPortfolioHandle,
  subscribePortfolioDesignBridge,
  toggleBuiltinSectionVisibility,
  triggerPortfolioVectorPdfPrint,
  validatePortfolioSlug,
  type BuiltinSectionId,
  type PendingPortfolioPatchEnvelope,
  type PortfolioAccentId,
  type PortfolioBlockKind,
  type PortfolioCustomBlock,
  type PortfolioDesignPatch,
  type PortfolioDraft,
  type PortfolioProfileSource,
  type PortfolioSectionRef,
  type PortfolioTemplateId,
} from "@/lib/portfolio";
import { downloadPortfolioPptx } from "@/lib/portfolio/export-pptx";
import { compressAvatarLocally, CoverImageError } from "@/lib/portfolio/image-compress";
import { parseCvText } from "@/lib/profile/cv-parser";
import { CvPdfError, extractPdfTextLocally } from "@/lib/profile/extract-pdf";
import { createClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

import { PortfolioBlocksEditor } from "./portfolio-blocks-editor";
import { PortfolioLayoutCustomizer } from "./portfolio-layout-customizer";
import { PortfolioProjectsEditor } from "./portfolio-projects-editor";
import { PortfolioThemePicker } from "./portfolio-theme-picker";

type EditorTabId =
  | "tema"
  | "tata-letak"
  | "susunan"
  | "identitas"
  | "proyek"
  | "pengalaman"
  | "privasi";

const MAX_UNDO_STEPS = 20;

type PortfolioStudioClientProps = {
  initialDraft: PortfolioDraft;
  profileSource: PortfolioProfileSource | null;
  userMeta: {
    userId: string | null;
    displayName: string | null;
    email: string | null;
  };
  hasExistingRecord: boolean;
};

const EDITOR_TABS: { id: EditorTabId; label: string; Icon: typeof Palette }[] = [
  { id: "tema", label: "Tema", Icon: Palette },
  { id: "tata-letak", label: "Tata Letak", Icon: SlidersHorizontal },
  { id: "susunan", label: "Susunan & Foto", Icon: Layers },
  { id: "identitas", label: "Identitas", Icon: User },
  { id: "proyek", label: "Proyek", Icon: FolderKanban },
  { id: "pengalaman", label: "Pengalaman", Icon: Briefcase },
  { id: "privasi", label: "Kontak & Privasi", Icon: ShieldCheck },
];

export function PortfolioStudioClient({
  initialDraft,
  profileSource,
  userMeta,
  hasExistingRecord,
}: PortfolioStudioClientProps) {
  const { show } = useToast();
  const cvInputRef = useRef<HTMLInputElement>(null);
  const previewScrollRef = useRef<HTMLDivElement>(null);

  const [draft, setDraft] = useState<PortfolioDraft>(initialDraft);
  const [undoStack, setUndoStack] = useState<PortfolioDraft[]>([]);
  const [activeTab, setActiveTab] = useState<EditorTabId>("tema");
  const [mobilePane, setMobilePane] = useState<"editor" | "preview">("editor");
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedRecord, setSavedRecord] = useState(hasExistingRecord);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [cvBusy, setCvBusy] = useState(false);
  const [cvMessage, setCvMessage] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [pptxBusy, setPptxBusy] = useState(false);
  const [skillInput, setSkillInput] = useState("");
  const [gpaDraftText, setGpaDraftText] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState(false);

  useEffect(() => {
    if (!fullscreenOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreenOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreenOpen]);

  const isGuest = !userMeta.userId;

  const slugCheck = useMemo(() => validatePortfolioSlug(draft.slug), [draft.slug]);
  const publicPreview = useMemo(() => sanitizePublicPortfolio(draft), [draft]);
  const activeTemplate = useMemo(
    () => resolvePortfolioTemplate(draft.template_id),
    [draft.template_id],
  );
  const activeAccent = useMemo(
    () => resolvePortfolioAccent(activeTemplate.id, draft.accent_theme),
    [activeTemplate.id, draft.accent_theme],
  );
  const activeAccentMeta = useMemo(
    () => activeTemplate.accents.find((a) => a.id === activeAccent) ?? activeTemplate.accents[0],
    [activeTemplate, activeAccent],
  );

  const mediaBudget = useMemo(() => estimatePortfolioMediaBytes(draft), [draft]);

  const scrollPreviewToSection = useCallback((sectionKey: string) => {
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      const container = previewScrollRef.current;
      if (!container) return;
      const target = container.querySelector<HTMLElement>(
        `[data-pf-section="${sectionKey}"]`,
      );
      if (!target || typeof target.scrollIntoView !== "function") return;
      const reduced =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "start",
      });
    });
  }, []);

  // Keep latest refs for functional undo snapshots & Chatbot real-time design bridge (B-20)
  const draftRef = useRef(draft);
  const undoStackRef = useRef(undoStack);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  useEffect(() => {
    undoStackRef.current = undoStack;
  }, [undoStack]);

  const patchDraft = (
    updater: (prev: PortfolioDraft) => PortfolioDraft,
    options?: { recordUndo?: boolean },
  ) => {
    const prev = draftRef.current;
    const next = updater(prev);
    draftRef.current = next;
    if (options?.recordUndo) {
      setUndoStack((stack) => [...stack.slice(-(MAX_UNDO_STEPS - 1)), prev]);
    }
    setDraft(next);
    setDirty(true);
    setSaveError(null);
  };

  // Warn before closing/reloading tab when unsaved changes exist (B-20)
  useEffect(() => {
    if (!dirty || typeof window === "undefined") return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    draftRef.current = previous;
    setUndoStack((stack) => stack.slice(0, -1));
    setDraft(previous);
    setDirty(true);
    setSaveError(null);
    show("Perubahan terakhir dibatalkan.");
  };

  const handleApplyDesignPatch = (patch: PortfolioDesignPatch, focusSection?: string) => {
    patchDraft((prev) => applyPortfolioDesignPatch(prev, patch).draft, { recordUndo: true });
    if (focusSection) {
      scrollPreviewToSection(focusSection);
    }
  };

  // Publish non-PII live design snapshot so Chatbot Co-Designer is context-aware (0 PII)
  useEffect(() => {
    publishPortfolioDesignSnapshot({
      template_id: activeTemplate.id,
      accent_theme: activeAccent,
      layout_config: publicPreview.layout_config,
      project_count: draft.projects.length,
      block_count: draft.custom_blocks.length,
      updated_at: Date.now(),
    });
  }, [
    activeTemplate.id,
    activeAccent,
    publicPreview.layout_config,
    draft.projects.length,
    draft.custom_blocks.length,
  ]);

  useEffect(() => {
    return () => {
      clearPortfolioDesignSnapshot();
    };
  }, []);

  useEffect(() => {
    const applyBridgePatch = (envelope: PendingPortfolioPatchEnvelope) => {
      const current = draftRef.current;
      const { draft: nextDraft, appliedSummary } = applyPortfolioDesignPatch(
        current,
        envelope.patch,
      );
      setUndoStack((stack) => [...stack.slice(-(MAX_UNDO_STEPS - 1)), current]);
      setDraft(nextDraft);
      setDirty(true);
      setSaveError(null);
      if (envelope.focusSection) {
        scrollPreviewToSection(envelope.focusSection);
      }
      if (envelope.patch.add_block_kind) {
        const added = nextDraft.custom_blocks[nextDraft.custom_blocks.length - 1];
        if (added) {
          scrollPreviewToSection(`block:${added.id}`);
        }
      }
      show(
        envelope.summary
          ? `Asisten menerapkan: ${envelope.summary}.`
          : appliedSummary.length > 0
            ? `Asisten menerapkan: ${appliedSummary.slice(0, 2).join(", ")}.`
            : "Gaya portofolio diperbarui oleh Asisten.",
      );
    };

    const applyBridgeUndo = () => {
      const stack = undoStackRef.current;
      if (stack.length === 0) return;
      const previous = stack[stack.length - 1];
      setUndoStack((cur) => cur.slice(0, -1));
      setDraft(previous);
      setDirty(true);
      setSaveError(null);
      show("Perubahan gaya dari Asisten dibatalkan.");
    };

    const pending = consumePendingPortfolioDesignPatch();
    if (pending) {
      applyBridgePatch(pending);
    }

    return subscribePortfolioDesignBridge({
      onPatch: applyBridgePatch,
      onUndo: applyBridgeUndo,
    });
  }, [scrollPreviewToSection, show]);

  const handleAddCustomBlock = (kind: PortfolioBlockKind): string | null => {
    if (draft.custom_blocks.length >= MAX_CUSTOM_BLOCKS) {
      show(`Maksimal ${MAX_CUSTOM_BLOCKS} blok kustom per portofolio.`);
      return null;
    }
    const starter = createStarterCustomBlock(
      kind,
      draft.custom_blocks.map((b) => b.id),
    );
    patchDraft((prev) => addCustomBlock(prev, starter, "bottom"), { recordUndo: true });
    scrollPreviewToSection(`block:${starter.id}`);
    show("Blok baru ditambahkan ke susunan portofolio.");
    return starter.id;
  };

  const handleUpdateCustomBlock = (
    blockId: string,
    updater: (prev: PortfolioCustomBlock) => PortfolioCustomBlock,
  ) => {
    patchDraft((prev) => ({
      ...prev,
      custom_blocks: prev.custom_blocks.map((blk) =>
        blk.id === blockId ? updater(blk) : blk,
      ),
    }));
  };

  const handleRemoveCustomBlock = (blockId: string) => {
    patchDraft((prev) => removeCustomBlock(prev, blockId), { recordUndo: true });
    show("Blok dihapus dari portofolio. Klik Undo bila ingin membatalkan.");
  };

  const handleReorderSection = (ref: PortfolioSectionRef, direction: "up" | "down") => {
    patchDraft((prev) => reorderPortfolioSection(prev, ref, direction), { recordUndo: true });
    scrollPreviewToSection(ref);
  };

  const handleToggleBuiltinVisibility = (sectionId: BuiltinSectionId) => {
    patchDraft((prev) => toggleBuiltinSectionVisibility(prev, sectionId), {
      recordUndo: true,
    });
  };

  const handleAutoFillFromProfile = () => {
    if (!profileSource && !userMeta.displayName) {
      show("Profil masih kosong. Lengkapi Profil atau pindai CV PDF lokal dulu.");
      return;
    }
    patchDraft((prev) =>
      buildPortfolioFromProfile({
        profile: profileSource,
        userMeta: {
          displayName: userMeta.displayName,
          email: userMeta.email,
        },
        existing: prev,
        mode: "replace",
      }),
    );
    show("Portofolio diisi otomatis dari Profil (IPK & email tetap disembunyikan).");
  };

  const handleCvFileChange = async (file: File | null) => {
    if (!file) return;
    setCvBusy(true);
    setCvMessage(null);
    try {
      const text = await extractPdfTextLocally(file, { documentLabel: "CV" });
      const parsed = parseCvText(text);
      patchDraft((prev) =>
        buildPortfolioFromProfile({
          profile: profileSource,
          parsedCv: parsed,
          userMeta: {
            displayName: userMeta.displayName,
            email: userMeta.email,
          },
          existing: prev,
          mode: "merge",
        }),
      );
      setCvMessage(
        `CV dibaca 100% lokal: ${parsed.skills.length} skill & ${parsed.experiences.length} pengalaman digabungkan.`,
      );
      show("CV dipindai lokal di browser tanpa dikirim ke server AI eksternal.");
    } catch (err) {
      const message =
        err instanceof CvPdfError
          ? err.message
          : "CV PDF gagal dibaca. Pastikan berkas tidak terkunci kata sandi.";
      setCvMessage(message);
      show(message);
    } finally {
      setCvBusy(false);
    }
  };

  const handleAddSkill = () => {
    const raw = skillInput.trim();
    if (!raw) return;
    const parts = raw
      .split(",")
      .map((item) => item.trim().slice(0, 48))
      .filter(Boolean);
    if (parts.length === 0) return;
    patchDraft((prev) => {
      const seen = new Set(prev.skills.map((s) => s.toLowerCase()));
      const merged = [...prev.skills];
      for (const p of parts) {
        if (!seen.has(p.toLowerCase()) && merged.length < MAX_PORTFOLIO_SKILLS) {
          seen.add(p.toLowerCase());
          merged.push(p);
        }
      }
      return { ...prev, skills: merged };
    });
    setSkillInput("");
  };

  const handleAvatarUpload = async (file: File | null) => {
    if (!file) return;
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      const dataUrl = await compressAvatarLocally(file);
      patchDraft((prev) => ({ ...prev, avatar_data_url: dataUrl }));
      show("Foto profil dipasang secara lokal di pratinjau.");
    } catch (err) {
      const message =
        err instanceof CoverImageError ? err.message : "Foto profil gagal diproses di browser.";
      setAvatarError(message);
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSave = async () => {
    if (isGuest || !userMeta.userId) {
      show("Masuk dulu agar draf portofolio dan alamat /p/<namamu> tersimpan aman.");
      return;
    }

    if (!slugCheck.valid) {
      setSaveError(slugCheck.error);
      setActiveTab("identitas");
      return;
    }

    const mediaBudget = estimatePortfolioMediaBytes(draft);
    if (mediaBudget.exceeded) {
      setSaveError(
        `Total ukuran foto (${formatMediaSizeMb(mediaBudget.totalBytes)}) melebihi batas ${formatMediaSizeMb(mediaBudget.maxBytes)}. Hapus atau ganti sebagian foto agar halaman tetap ringan.`,
      );
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      const supabase = createClient();
      const payload = {
        user_id: userMeta.userId,
        slug: slugCheck.slug,
        template_id: activeTemplate.id,
        accent_theme: activeAccent,
        is_published: draft.is_published,
        display_name: draft.display_name.trim(),
        headline: draft.headline.trim(),
        bio: draft.bio.trim(),
        location: draft.location?.trim() || null,
        availability_label: draft.availability_label?.trim() || null,
        avatar_data_url: draft.avatar_data_url ?? null,
        education: draft.education as unknown as Json,
        skills: draft.skills,
        experiences: draft.experiences as unknown as Json,
        projects: draft.projects as unknown as Json,
        public_contacts: draft.public_contacts as unknown as Json,
        privacy_flags: draft.privacy_flags as unknown as Json,
        layout_config: draft.layout_config as unknown as Json,
        custom_blocks: draft.custom_blocks as unknown as Json,
      };

      const { error } = await supabase
        .from("portfolios")
        .upsert(payload, { onConflict: "user_id" });

      if (error) {
        if (error.code === "23505" && error.message.toLowerCase().includes("slug")) {
          setSaveError(
            "Alamat /p/" +
              slugCheck.slug +
              " sudah dipakai mahasiswa lain. Coba tambah angka atau nama belakangmu.",
          );
          setActiveTab("identitas");
          return;
        }
        throw error;
      }

      setSavedRecord(true);
      setDirty(false);
      show(
        draft.is_published
          ? `Portofolio tersimpan (publik: /p/${slugCheck.slug}).`
          : `Draf portofolio tersimpan (/p/${slugCheck.slug}).`,
      );
    } catch {
      setSaveError("Portofolio belum berhasil disimpan. Periksa koneksi lalu coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPlannedUrl = async () => {
    const slug = slugCheck.valid ? slugCheck.slug : draft.slug;
    const origin =
      typeof window !== "undefined" && window.location.origin
        ? window.location.origin
        : "https://internsync.id";
    const fullUrl = `${origin}/p/${slug}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedSlug(true);
      setTimeout(() => setCopiedSlug(false), 1800);
      show(`Alamat portofolio disalin: ${fullUrl}`);
    } catch {
      show(`Salin alamat manual: ${fullUrl}`);
    }
  };

  const handleExportPdf = () => {
    const ok = triggerPortfolioVectorPdfPrint(publicPreview);
    if (!ok) {
      show("Browser tidak mendukung cetak PDF otomatis. Gunakan Ctrl+P atau Cmd+P.");
    }
  };

  const handleExportPptx = async () => {
    if (pptxBusy) return;
    setPptxBusy(true);
    try {
      const { fileName, slideCount } = await downloadPortfolioPptx(publicPreview);
      show(`File presentasi ${fileName} (${slideCount} slide) berhasil diunduh secara lokal.`);
    } catch {
      show("Gagal menyusun file PPTX di browser. Coba ulangi sebentar ya.");
    } finally {
      setPptxBusy(false);
    }
  };

  const canOpenLivePublic = savedRecord && draft.is_published && slugCheck.valid && !dirty;

  return (
    <section className="flex flex-col gap-5 pb-10">
      {/* Compact Studio Command Bar */}
      <header className="pf-print-hide flex flex-col gap-4 rounded-[22px] bg-navy p-5 text-white sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-pill border border-white/15 bg-navy-2 px-3 py-1 font-mono text-[11px] text-sky">
                {draft.is_published ? (
                  <>
                    <Globe className="size-3.5" aria-hidden="true" />
                    Publik · /p/{slugCheck.valid ? slugCheck.slug : draft.slug}
                  </>
                ) : (
                  <>
                    <Lock className="size-3.5" aria-hidden="true" />
                    Draft privat
                  </>
                )}
              </span>
              {dirty ? (
                <span className="rounded-pill bg-warn-bg px-2.5 py-0.5 font-body text-[11px] font-semibold text-warn">
                  Belum disimpan
                </span>
              ) : savedRecord ? (
                <span className="rounded-pill bg-ok-bg px-2.5 py-0.5 font-body text-[11px] font-semibold text-ok">
                  Tersimpan
                </span>
              ) : null}
            </div>
            <h1 className="mt-2.5 font-head text-xl font-bold tracking-tight text-white sm:text-2xl">
              Studio Auto-Portfolio
            </h1>
            <p className="mt-1 max-w-2xl font-body text-xs leading-relaxed text-cloud/85 sm:text-sm">
              Susun halaman portofolio web profesional dari profil dan CV-mu. Pilih 1 dari 3
              template studio, atur privasi data sensitif, dan lihat hasilnya secara langsung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutoFillFromProfile}
              className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-white/20 bg-navy-2 px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-white/15"
            >
              <RefreshCw className="size-3.5 text-sky" aria-hidden="true" />
              Isi dari Profil
            </button>

            <button
              type="button"
              onClick={() => cvInputRef.current?.click()}
              disabled={cvBusy}
              className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-white/20 bg-navy-2 px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-white/15 disabled:opacity-60"
            >
              <FileUp className="size-3.5 text-sky" aria-hidden="true" />
              {cvBusy ? "Memindai CV..." : "Pindai CV PDF"}
            </button>
            <input
              ref={cvInputRef}
              type="file"
              accept="application/pdf,.pdf"
              aria-label="Unggah berkas CV PDF lokal"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                void handleCvFileChange(file);
                e.target.value = "";
              }}
            />

            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-white/20 bg-navy-2 px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-white/15"
            >
              <FileDown className="size-3.5 text-sky" aria-hidden="true" />
              Unduh PDF
            </button>

            <button
              type="button"
              onClick={() => void handleExportPptx()}
              disabled={pptxBusy}
              className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-white/20 bg-navy-2 px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-white/15 disabled:opacity-60"
            >
              <Presentation className="size-3.5 text-sky" aria-hidden="true" />
              {pptxBusy ? "Menyusun PPTX..." : "Unduh PPTX"}
            </button>

            {canOpenLivePublic ? (
              <Link
                href={`/p/${slugCheck.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-sky/45 bg-sky/15 px-4 font-body text-xs font-semibold text-sky transition-colors hover:bg-sky hover:text-navy"
              >
                <span>Buka /p/{slugCheck.slug}</span>
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            ) : null}

            {isGuest ? (
              <Link
                href="/masuk?next=/portofolio"
                className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-sky px-5 font-body text-xs font-bold text-navy transition-opacity hover:opacity-90"
              >
                Masuk untuk simpan
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-action px-5 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-60"
              >
                <Save className="size-4" aria-hidden="true" />
                {saving ? "Menyimpan..." : "Simpan portofolio"}
              </button>
            )}
          </div>
        </div>

        {isGuest ? (
          <div className="rounded-[14px] border border-white/15 bg-navy-2/80 px-4 py-2.5 font-body text-xs text-cloud">
            Mode pratinjau tamu: kamu bisa mencoba seluruh 3 template, 9 palet warna, dan pindai CV PDF lokal. Masuk untuk menyimpan draf ke akunmu.
          </div>
        ) : null}

        {cvMessage ? (
          <div className="rounded-[14px] border border-sky/35 bg-navy-2 px-4 py-2.5 font-body text-xs text-sky">
            {cvMessage}
          </div>
        ) : null}

        {saveError ? (
          <div
            role="alert"
            className="rounded-[14px] border border-danger bg-danger-bg px-4 py-2.5 font-body text-xs font-semibold text-danger"
          >
            {saveError}
          </div>
        ) : null}
      </header>

      {/* Mobile View Switcher (Editor vs Live Preview) */}
      <div className="pf-print-hide flex rounded-[14px] border border-line bg-white p-1 xl:hidden">
        <button
          type="button"
          onClick={() => setMobilePane("editor")}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[10px] font-body text-xs font-semibold transition-colors",
            mobilePane === "editor" ? "bg-navy text-white" : "text-ink-muted hover:text-navy",
          )}
        >
          <Palette className="size-4" aria-hidden="true" />
          Editor Portofolio
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("preview")}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[10px] font-body text-xs font-semibold transition-colors",
            mobilePane === "preview" ? "bg-navy text-white" : "text-ink-muted hover:text-navy",
          )}
        >
          <Eye className="size-4" aria-hidden="true" />
          Pratinjau Langsung
        </button>
      </div>

      {/* Main Split Studio Workbench */}
      <div className="pf-print-hide grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(400px,470px)_minmax(0,1fr)]">
        {/* LEFT PANE: Structured Editor */}
        <div
          className={cn(
            "flex min-w-0 flex-col gap-4 rounded-[22px] border border-line bg-white p-4 sm:p-5",
            mobilePane === "preview" ? "hidden xl:flex" : "flex",
          )}
        >
          {/* Section Tab Rail */}
          <nav
            aria-label="Bagian editor portofolio"
            className="flex flex-wrap gap-1.5"
          >
            {EDITOR_TABS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3 font-body text-xs font-semibold transition-colors",
                    active
                      ? "bg-navy text-white"
                      : "border border-line bg-cloud/40 text-ink-muted hover:bg-cloud hover:text-navy",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* TAB 1: TEMA & PALET */}
          {activeTab === "tema" ? (
            <PortfolioThemePicker
              templateId={activeTemplate.id}
              accentTheme={activeAccent}
              onSelectTemplate={(templateId: PortfolioTemplateId, defaultAccent: PortfolioAccentId) =>
                handleApplyDesignPatch(
                  {
                    template_id: templateId,
                    accent_theme: defaultAccent,
                    reset_layout_to_template: true,
                  },
                  "hero",
                )
              }
              onSelectAccent={(accent: PortfolioAccentId) =>
                handleApplyDesignPatch({ accent_theme: accent }, "hero")
              }
            />
          ) : null}

          {/* TAB 2: TATA LETAK & FONT */}
          {activeTab === "tata-letak" ? (
            <PortfolioLayoutCustomizer
              layout={publicPreview.layout_config}
              templateName={activeTemplate.name}
              onApplyPatch={handleApplyDesignPatch}
              onResetToTemplate={() => {
                handleApplyDesignPatch(
                  {
                    template_id: activeTemplate.id,
                    reset_layout_to_template: true,
                  },
                  "hero",
                );
                show(`Tata letak dikembalikan ke bawaan ${activeTemplate.name}.`);
              }}
            />
          ) : null}

          {/* TAB 3: SUSUNAN SECTION & BLOK FOTO / SERTIFIKAT */}
          {activeTab === "susunan" ? (
            <PortfolioBlocksEditor
              draft={draft}
              onReorderSection={handleReorderSection}
              onToggleBuiltinVisibility={handleToggleBuiltinVisibility}
              onAddBlock={handleAddCustomBlock}
              onUpdateBlock={handleUpdateCustomBlock}
              onRemoveBlock={handleRemoveCustomBlock}
              onFocusSection={scrollPreviewToSection}
              onNotify={show}
            />
          ) : null}

          {/* TAB 2: IDENTITAS & ALAMAT SLUG */}
          {activeTab === "identitas" ? (
            <div className="flex flex-col gap-4">
              <div>
                <h2 className="font-head text-sm font-bold text-navy">
                  Identitas & alamat portofolio
                </h2>
                <p className="mt-1 font-body text-xs text-ink-muted">
                  Tulis nama, tajuk singkat, dan alamat tautan INTERNSYNC yang mudah diingat HR.
                </p>
              </div>

              <div className="flex flex-col gap-1.5 rounded-[16px] border border-line bg-cloud/35 p-3.5">
                <label htmlFor="pf-slug" className="font-body text-xs font-semibold text-navy">
                  Alamat tautan portofolio
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="shrink-0 font-mono text-xs text-ink-muted">/p/</span>
                  <Input
                    id="pf-slug"
                    value={draft.slug}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                      }))
                    }
                    placeholder="nama-kamu"
                    maxLength={40}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      patchDraft((prev) => ({
                        ...prev,
                        slug: slugifyPortfolioHandle(prev.display_name || "mahasiswa"),
                      }))
                    }
                    className="inline-flex min-h-11 shrink-0 items-center rounded-[10px] border border-line bg-white px-3 font-body text-xs font-semibold text-navy hover:bg-cloud"
                  >
                    Otomatis
                  </button>
                </div>
                {slugCheck.valid ? (
                  <p className="font-mono text-[11px] text-ok">
                    Format alamat valid: /p/{slugCheck.slug}
                  </p>
                ) : (
                  <p className="font-body text-xs text-danger" role="alert">
                    {slugCheck.error}
                  </p>
                )}
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-body text-xs font-semibold text-navy">Nama tampilan</span>
                <Input
                  value={draft.display_name}
                  onChange={(e) =>
                    patchDraft((prev) => ({ ...prev, display_name: e.target.value }))
                  }
                  placeholder="Nama lengkapmu"
                  maxLength={80}
                />
              </label>

              {/* Optional Local Portrait Upload */}
              <div className="flex flex-col gap-2 rounded-[16px] border border-line bg-cloud/30 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {draft.avatar_data_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={draft.avatar_data_url}
                        alt="Pratinjau foto profil"
                        className="size-11 rounded-full border border-line-strong object-cover object-top"
                      />
                    ) : (
                      <span className="flex size-11 items-center justify-center rounded-full border border-line bg-white text-action">
                        <Camera className="size-4" aria-hidden="true" />
                      </span>
                    )}
                    <div>
                      <p className="font-body text-xs font-semibold text-navy">
                        Foto profil portofolio (opsional)
                      </p>
                      <p className="font-body text-[11px] text-ink-muted">
                        Dikompresi lokal di browser. Kosongkan jika ingin memakai monogram studio.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-pill border border-line-strong bg-white px-3.5 font-body text-xs font-semibold text-navy hover:bg-cloud">
                      <span>
                        {avatarBusy
                          ? "Memproses..."
                          : draft.avatar_data_url
                            ? "Ganti foto"
                            : "Unggah foto"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        aria-label="Unggah foto profil portofolio"
                        className="sr-only"
                        disabled={avatarBusy}
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          void handleAvatarUpload(file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {draft.avatar_data_url ? (
                      <button
                        type="button"
                        onClick={() => patchDraft((prev) => ({ ...prev, avatar_data_url: null }))}
                        className="inline-flex min-h-10 items-center gap-1 rounded-pill border border-line bg-white px-3 font-body text-xs text-danger hover:bg-danger-bg"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                        Hapus
                      </button>
                    ) : null}
                  </div>
                </div>
                {avatarError ? (
                  <p className="font-body text-xs text-danger" role="alert">
                    {avatarError}
                  </p>
                ) : null}
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-body text-xs font-semibold text-navy">
                  Tajuk singkat (1 kalimat fokus)
                </span>
                <Input
                  value={draft.headline}
                  onChange={(e) => patchDraft((prev) => ({ ...prev, headline: e.target.value }))}
                  placeholder="Contoh: Mahasiswa DKV · Fokus Desain UI/UX & Brand"
                  maxLength={140}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-body text-xs font-semibold text-navy">Ringkasan diri</span>
                <Textarea
                  value={draft.bio}
                  onChange={(e) => patchDraft((prev) => ({ ...prev, bio: e.target.value }))}
                  placeholder="Ceritakan singkat fokus studimu, proyek yang kamu minati, dan kontribusi yang kamu bawa."
                  rows={3}
                  maxLength={480}
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-xs font-semibold text-navy">Domisili (opsional)</span>
                  <Input
                    value={draft.location ?? ""}
                    onChange={(e) =>
                      patchDraft((prev) => ({ ...prev, location: e.target.value || null }))
                    }
                    placeholder="Contoh: Bandung, Indonesia"
                    maxLength={80}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-xs font-semibold text-navy">
                    Label ketersediaan
                  </span>
                  <Input
                    value={draft.availability_label ?? ""}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        availability_label: e.target.value || null,
                      }))
                    }
                    placeholder="Contoh: Terbuka untuk Magang 2027"
                    maxLength={80}
                  />
                </label>
              </div>

              <div className="grid gap-3 rounded-[16px] border border-line bg-cloud/25 p-3.5 sm:grid-cols-2">
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-body text-xs font-semibold text-navy">Program studi</span>
                  <Input
                    value={draft.education.program_name ?? ""}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        education: { ...prev.education, program_name: e.target.value || null },
                      }))
                    }
                    placeholder="Contoh: Teknik Informatika"
                    maxLength={120}
                  />
                </label>
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-body text-xs font-semibold text-navy">Perguruan tinggi</span>
                  <Input
                    value={draft.education.university_name ?? ""}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        education: { ...prev.education, university_name: e.target.value || null },
                      }))
                    }
                    placeholder="Contoh: Universitas Pendidikan Indonesia"
                    maxLength={120}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-xs font-semibold text-navy">Semester</span>
                  <Input
                    type="number"
                    min={1}
                    max={14}
                    value={draft.education.semester ?? ""}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      const num = val ? Number(val) : null;
                      patchDraft((prev) => ({
                        ...prev,
                        education: {
                          ...prev.education,
                          semester: num && num >= 1 && num <= 14 ? Math.trunc(num) : null,
                        },
                      }));
                    }}
                    placeholder="1 - 14"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-xs font-semibold text-navy">
                    IPK (disembunyikan bawaan)
                  </span>
                  <Input
                    inputMode="decimal"
                    value={
                      gpaDraftText !== null
                        ? gpaDraftText
                        : draft.education.gpa !== null && draft.education.gpa !== undefined
                          ? String(draft.education.gpa)
                          : ""
                    }
                    onFocus={() => {
                      setGpaDraftText(
                        draft.education.gpa !== null && draft.education.gpa !== undefined
                          ? String(draft.education.gpa)
                          : "",
                      );
                    }}
                    onChange={(e) => {
                      const nextRaw = e.target.value;
                      setGpaDraftText(nextRaw);
                      const normalized = nextRaw.replace(",", ".").trim();
                      if (!normalized) {
                        patchDraft((prev) => ({
                          ...prev,
                          education: { ...prev.education, gpa: null },
                        }));
                        return;
                      }
                      const num = Number(normalized);
                      if (!Number.isNaN(num) && num >= 0 && num <= 4) {
                        patchDraft((prev) => ({
                          ...prev,
                          education: { ...prev.education, gpa: Number(num.toFixed(2)) },
                        }));
                      }
                    }}
                    onBlur={() => setGpaDraftText(null)}
                    placeholder="Contoh: 3.75"
                  />
                </label>
              </div>
            </div>
          ) : null}

          {/* TAB 3: PROYEK & BUKTI KARYA */}
          {activeTab === "proyek" ? (
            <PortfolioProjectsEditor
              projects={draft.projects}
              currentTotalMediaBytes={mediaBudget.totalBytes}
              onChange={(projects) => patchDraft((prev) => ({ ...prev, projects }))}
            />
          ) : null}

          {/* TAB 4: PENGALAMAN & KETERAMPILAN */}
          {activeTab === "pengalaman" ? (
            <div className="flex flex-col gap-5">
              {/* Skills editor */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-head text-sm font-bold text-navy">
                    Keterampilan ({draft.skills.length}/{MAX_PORTFOLIO_SKILLS})
                  </h2>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {draft.skills.length === 0 ? (
                    <p className="font-body text-xs text-ink-muted">
                      Belum ada keterampilan ditambahkan.
                    </p>
                  ) : (
                    draft.skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1 rounded-pill border border-line bg-cloud/50 px-3 py-1 font-body text-xs font-medium text-navy"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() =>
                            patchDraft((prev) => ({
                              ...prev,
                              skills: prev.skills.filter((s) => s !== skill),
                            }))
                          }
                          aria-label={`Hapus keterampilan ${skill}`}
                          className="text-ink-muted hover:text-danger"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </span>
                    ))
                  )}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddSkill();
                      }
                    }}
                    placeholder="Ketik skill lalu Enter (pisahkan koma jika banyak)"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={handleAddSkill}>
                    Tambah
                  </Button>
                </div>
              </div>

              {/* Experiences editor */}
              <div className="flex flex-col gap-3 border-t border-line pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-head text-sm font-bold text-navy">
                    Pengalaman ({draft.experiences.length}/{MAX_PORTFOLIO_EXPERIENCES})
                  </h2>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={draft.experiences.length >= MAX_PORTFOLIO_EXPERIENCES}
                    onClick={() =>
                      patchDraft((prev) => ({
                        ...prev,
                        experiences: [
                          ...prev.experiences,
                          { title: "", organization: "", period: "", highlight: "" },
                        ],
                      }))
                    }
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Tambah pengalaman
                  </Button>
                </div>

                {draft.experiences.length === 0 ? (
                  <p className="rounded-[14px] border border-dashed border-line-strong bg-cloud/30 p-4 font-body text-xs text-ink-muted">
                    Belum ada pengalaman. Tambahkan kegiatan organisasi, kepanitiaan, magang, atau asisten dosen.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {draft.experiences.map((exp, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col gap-2.5 rounded-[16px] border border-line bg-cloud/20 p-3.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[11px] font-semibold text-ink-muted">
                            Pengalaman #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              patchDraft((prev) => ({
                                ...prev,
                                experiences: prev.experiences.filter((_, i) => i !== idx),
                              }))
                            }
                            aria-label={`Hapus pengalaman ${idx + 1}`}
                            className="inline-flex size-8 items-center justify-center rounded-[8px] text-danger hover:bg-danger-bg"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                        <Input
                          value={exp.title}
                          onChange={(e) =>
                            patchDraft((prev) => ({
                              ...prev,
                              experiences: prev.experiences.map((item, i) =>
                                i === idx ? { ...item, title: e.target.value } : item,
                              ),
                            }))
                          }
                          placeholder="Peran atau jabatan"
                          maxLength={120}
                        />
                        <div className="grid gap-2 sm:grid-cols-2">
                          <Input
                            value={exp.organization}
                            onChange={(e) =>
                              patchDraft((prev) => ({
                                ...prev,
                                experiences: prev.experiences.map((item, i) =>
                                  i === idx ? { ...item, organization: e.target.value } : item,
                                ),
                              }))
                            }
                            placeholder="Organisasi / instansi"
                            maxLength={120}
                          />
                          <Input
                            value={exp.period}
                            onChange={(e) =>
                              patchDraft((prev) => ({
                                ...prev,
                                experiences: prev.experiences.map((item, i) =>
                                  i === idx ? { ...item, period: e.target.value } : item,
                                ),
                              }))
                            }
                            placeholder="Periode (mis. 2025 - 2026)"
                            maxLength={60}
                          />
                        </div>
                        <Textarea
                          value={exp.highlight}
                          onChange={(e) =>
                            patchDraft((prev) => ({
                              ...prev,
                              experiences: prev.experiences.map((item, i) =>
                                i === idx ? { ...item, highlight: e.target.value } : item,
                              ),
                            }))
                          }
                          placeholder="Pencapaian atau kontribusi utama"
                          rows={2}
                          maxLength={260}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* TAB 5: KONTAK & PRIVASI OPT-IN (UU PDP) */}
          {activeTab === "privasi" ? (
            <div className="flex flex-col gap-5">
              {/* Publication toggle */}
              <div className="rounded-[18px] border border-line-strong bg-cloud/45 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-head text-sm font-bold text-navy">
                      Status publikasi portofolio
                    </h2>
                    <p className="mt-0.5 font-body text-xs text-ink-muted">
                      Saat aktif, hanya data yang kamu izinkan di bawah yang dapat dilihat lewat tautan publik.
                    </p>
                  </div>
                  <Switch
                    checked={draft.is_published}
                    onCheckedChange={(checked) =>
                      patchDraft((prev) => ({ ...prev, is_published: checked }))
                    }
                    aria-label="Aktifkan status publik portofolio"
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line bg-white px-3 py-2">
                  <span className="truncate font-mono text-xs text-navy">
                    /p/{slugCheck.valid ? slugCheck.slug : draft.slug}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {canOpenLivePublic ? (
                      <Link
                        href={`/p/${slugCheck.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-9 items-center gap-1 rounded-pill bg-action px-3 font-body text-xs font-semibold text-white hover:bg-action-hover"
                      >
                        <span>Buka publik</span>
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleCopyPlannedUrl()}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-pill border border-line px-3 font-body text-xs font-semibold text-navy hover:bg-cloud"
                    >
                      {copiedSlug ? (
                        <>
                          <Check className="size-3.5 text-ok" aria-hidden="true" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5 text-action" aria-hidden="true" />
                          Salin alamat
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <p className="mt-2 font-body text-[11px] text-ink-muted">
                  {canOpenLivePublic
                    ? `Portofoliomu sudah aktif dan dapat dibuka oleh HR di /p/${slugCheck.slug}.`
                    : draft.is_published
                      ? "Klik Simpan portofolio di atas agar alamat publik /p/" +
                        (slugCheck.valid ? slugCheck.slug : draft.slug) +
                        " langsung aktif."
                      : "Selama Draft privat aktif, alamat publik akan menampilkan 404. Kamu tetap bisa mengunduh PDF kapan saja lewat tombol Unduh PDF."}
                </p>
              </div>

              {/* UU PDP Opt-In Privacy Switches */}
              <div className="flex flex-col gap-3 rounded-[18px] border border-line bg-white p-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-ok" aria-hidden="true" />
                  <h3 className="font-head text-xs font-bold text-navy">
                    Kontrol privasi opt-in (UU PDP)
                  </h3>
                </div>
                <p className="font-body text-xs text-ink-muted">
                  IPK dan email pribadi mati secara bawaan. Nyalakan hanya bidang yang ingin kamu tampilkan ke HR.
                </p>

                <div className="divide-y divide-line">
                  {(
                    [
                      {
                        key: "show_university",
                        label: "Tampilkan nama kampus",
                        hint: "Memunculkan nama perguruan tinggi pada bagian profil & pendidikan.",
                      },
                      {
                        key: "show_semester",
                        label: "Tampilkan semester / tingkat akhir",
                        hint: "Membantu HR mencocokkan syarat semester magang.",
                      },
                      {
                        key: "show_gpa",
                        label: "Tampilkan IPK secara publik",
                        hint: "Mati secara bawaan agar nilai akademik tetap privat kecuali kamu izinkan.",
                      },
                      {
                        key: "show_email",
                        label: "Tampilkan email kontak",
                        hint: "Mati secara bawaan. Isi email kontak di bawah jika ingin ditampilkan.",
                      },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="font-body text-xs font-semibold text-navy">{item.label}</p>
                        <p className="mt-0.5 font-body text-[11px] text-ink-muted">{item.hint}</p>
                      </div>
                      <Switch
                        checked={draft.privacy_flags[item.key]}
                        onCheckedChange={(checked) =>
                          patchDraft((prev) => ({
                            ...prev,
                            privacy_flags: { ...prev.privacy_flags, [item.key]: checked },
                          }))
                        }
                        aria-label={item.label}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Public Contact Links */}
              <div className="flex flex-col gap-3">
                <h3 className="font-head text-xs font-bold text-navy">
                  Tautan kontak yang ditampilkan
                </h3>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-xs font-semibold text-navy">
                    Email kontak {draft.privacy_flags.show_email ? "(tampil)" : "(tersembunyi)"}
                  </span>
                  <Input
                    type="email"
                    value={draft.public_contacts.email}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        public_contacts: { ...prev.public_contacts, email: e.target.value },
                      }))
                    }
                    placeholder="email@kampus.ac.id"
                    maxLength={120}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-xs font-semibold text-navy">LinkedIn</span>
                  <Input
                    value={draft.public_contacts.linkedin}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        public_contacts: { ...prev.public_contacts, linkedin: e.target.value },
                      }))
                    }
                    placeholder="https://linkedin.com/in/username"
                    maxLength={240}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-xs font-semibold text-navy">GitHub</span>
                  <Input
                    value={draft.public_contacts.github}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        public_contacts: { ...prev.public_contacts, github: e.target.value },
                      }))
                    }
                    placeholder="https://github.com/username"
                    maxLength={240}
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-xs font-semibold text-navy">Behance / Dribbble</span>
                    <Input
                      value={draft.public_contacts.behance}
                      onChange={(e) =>
                        patchDraft((prev) => ({
                          ...prev,
                          public_contacts: { ...prev.public_contacts, behance: e.target.value },
                        }))
                      }
                      placeholder="https://behance.net/..."
                      maxLength={240}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-xs font-semibold text-navy">Website pribadi</span>
                    <Input
                      value={draft.public_contacts.website}
                      onChange={(e) =>
                        patchDraft((prev) => ({
                          ...prev,
                          public_contacts: { ...prev.public_contacts, website: e.target.value },
                        }))
                      }
                      placeholder="https://namamu.id"
                      maxLength={240}
                    />
                  </label>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* RIGHT PANE: Sticky Live Split Preview Stage */}
        <div
          className={cn(
            "flex min-w-0 flex-col gap-3 xl:sticky xl:top-4",
            mobilePane === "editor" ? "hidden xl:flex" : "flex",
          )}
        >
          {/* Preview Browser Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-line bg-white px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="rounded-pill bg-cloud px-2.5 py-1 font-mono text-[11px] font-semibold text-navy">
                {activeTemplate.name}
              </span>
              <span className="hidden truncate font-body text-xs text-ink-muted sm:inline">
                {activeAccentMeta.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                title="Batalkan perubahan desain terakhir"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border border-line bg-white px-3 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud disabled:opacity-45"
              >
                <Undo2 className="size-3.5 text-action" aria-hidden="true" />
                <span>Undo</span>
                <span className="sr-only"> perubahan desain terakhir</span>
                {undoStack.length > 0 ? (
                  <span
                    aria-hidden="true"
                    className="rounded-pill bg-cloud px-1.5 py-0.5 font-mono text-[10px] text-navy"
                  >
                    {undoStack.length}
                  </span>
                ) : null}
              </button>

              <div className="flex items-center gap-1 rounded-[10px] border border-line bg-cloud/40 p-1">
                <button
                  type="button"
                  onClick={() => setPreviewViewport("desktop")}
                  aria-pressed={previewViewport === "desktop"}
                  aria-label="Pratinjau ukuran desktop"
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-[8px] px-2.5 font-body text-xs font-semibold transition-colors",
                    previewViewport === "desktop"
                      ? "bg-white text-navy shadow-card"
                      : "text-ink-muted hover:text-navy",
                  )}
                >
                  <Monitor className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport("mobile")}
                  aria-pressed={previewViewport === "mobile"}
                  aria-label="Pratinjau ukuran ponsel"
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-[8px] px-2.5 font-body text-xs font-semibold transition-colors",
                    previewViewport === "mobile"
                      ? "bg-white text-navy shadow-card"
                      : "text-ink-muted hover:text-navy",
                  )}
                >
                  <Smartphone className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Ponsel</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setFullscreenOpen(true)}
                aria-label="Buka pratinjau layar penuh"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border border-line bg-white px-3 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud"
              >
                <Maximize2 className="size-3.5 text-action" aria-hidden="true" />
                <span className="hidden sm:inline">Layar penuh</span>
              </button>
            </div>
          </div>

          {/* Live Sanitized Portfolio Viewport */}
          <div className="overflow-hidden rounded-[22px] border border-line-strong bg-cloud/45 p-2 sm:p-3">
            <div
              className={cn(
                "mx-auto overflow-hidden rounded-[16px] border border-line-strong shadow-card transition-all",
                previewViewport === "mobile" ? "w-full max-w-[390px]" : "w-full",
              )}
            >
              <div
                ref={previewScrollRef}
                tabIndex={0}
                aria-label="Pratinjau langsung portofolio"
                className="max-h-[78vh] overflow-y-auto"
              >
                <PortfolioRenderer
                  portfolio={publicPreview}
                  compact={previewViewport === "mobile"}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 font-body text-[11px] text-ink-muted">
            <p>
              Pratinjau ini mengikuti saklar privasi UU PDP:{" "}
              <strong className="text-navy">
                {draft.privacy_flags.show_gpa ? "IPK tampil" : "IPK disembunyikan"}
              </strong>{" "}
              ·{" "}
              <strong className="text-navy">
                {draft.privacy_flags.show_email ? "Email tampil" : "Email disembunyikan"}
              </strong>
              .
            </p>
            <span
              className={cn(
                "font-mono text-[11px]",
                mediaBudget.exceeded ? "font-semibold text-danger" : "text-ink-muted",
              )}
            >
              Media: {formatMediaSizeMb(mediaBudget.totalBytes)} /{" "}
              {formatMediaSizeMb(mediaBudget.maxBytes)}
            </span>
          </div>
        </div>
      </div>
      {/* Fullscreen 100% Website Live Preview Overlay */}
      {fullscreenOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau layar penuh portofolio"
          className="pf-print-hide fixed inset-0 z-50 flex flex-col bg-navy/95"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-navy px-4 py-3 text-white sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-sky">/p/{publicPreview.slug}</span>
              <div className="flex flex-wrap items-center gap-1 rounded-pill border border-white/15 bg-navy-2 p-1">
                {PORTFOLIO_TEMPLATES.map((tpl) => {
                  const selected = tpl.id === activeTemplate.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        patchDraft(
                          (prev) =>
                            applyPortfolioDesignPatch(prev, {
                              template_id: tpl.id,
                              accent_theme: tpl.defaultAccent,
                              reset_layout_to_template: true,
                            }).draft,
                        )
                      }
                      className={cn(
                        "min-h-8 rounded-pill px-3 font-body text-xs font-semibold transition-colors",
                        selected ? "bg-sky text-navy" : "text-cloud hover:text-white",
                      )}
                    >
                      {tpl.name}
                    </button>
                  );
                })}
              </div>
              <div className="hidden items-center gap-1.5 sm:flex">
                {activeTemplate.accents.map((preset) => {
                  const active = preset.id === activeAccent;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        patchDraft((prev) => ({ ...prev, accent_theme: preset.id }))
                      }
                      aria-label={`Pilih palet ${preset.label}`}
                      className={cn(
                        "pf-canvas flex size-8 items-center justify-center rounded-full border-2 bg-transparent p-0.5 transition-transform hover:scale-105",
                        active ? "border-sky" : "border-white/25",
                      )}
                      data-pf-template={activeTemplate.id}
                      data-pf-accent={preset.id}
                    >
                      <span className="pf-swatch-accent size-full rounded-full" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-pill bg-action px-4 font-body text-xs font-semibold text-white hover:bg-action-hover"
              >
                <FileDown className="size-4" aria-hidden="true" />
                Unduh PDF
              </button>
              <button
                type="button"
                onClick={() => void handleExportPptx()}
                disabled={pptxBusy}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-white/20 bg-navy-2 px-4 font-body text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-60"
              >
                <Presentation className="size-4 text-sky" aria-hidden="true" />
                {pptxBusy ? "Menyusun..." : "Unduh PPTX"}
              </button>
              <button
                type="button"
                onClick={() => setFullscreenOpen(false)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-white/20 bg-navy-2 px-4 font-body text-xs font-semibold text-white hover:bg-white/15"
              >
                <X className="size-4" aria-hidden="true" />
                Tutup pratinjau
              </button>
            </div>
          </div>

          <div
            tabIndex={0}
            aria-label="Kanvas pratinjau layar penuh"
            className="flex-1 overflow-y-auto bg-white"
          >
            <PortfolioRenderer portfolio={publicPreview} />
          </div>
        </div>
      ) : null}

      {/* Print-Only Pure Vector Portfolio Document (prints cleanly even while draft) */}
      <div className="pf-print-only" aria-hidden="true">
        <PortfolioRenderer portfolio={publicPreview} showInternsyncBadge />
      </div>
    </section>
  );
}

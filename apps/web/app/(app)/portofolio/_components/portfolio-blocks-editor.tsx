"use client";

import {
  ArrowDown,
  ArrowUp,
  Award,
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  ImagePlus,
  LocateFixed,
  Plus,
  Trash2,
} from "lucide-react";
import { useState } from "react";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  BUILTIN_SECTION_IDS,
  BUILTIN_SECTION_LABELS,
  CUSTOM_BLOCK_KIND_OPTIONS,
  estimateDataUrlBytes,
  estimatePortfolioMediaBytes,
  formatMediaSizeMb,
  MAX_ACHIEVEMENTS_PER_BLOCK,
  MAX_CUSTOM_BLOCKS,
  MAX_IMAGES_PER_PHOTO_GRID,
  MAX_PORTFOLIO_TOTAL_MEDIA_BYTES,
  MAX_TOTAL_BLOCK_IMAGES,
  type BuiltinSectionId,
  type PortfolioAchievementItem,
  type PortfolioBlockKind,
  type PortfolioCustomBlock,
  type PortfolioDraft,
  type PortfolioSectionRef,
} from "@/lib/portfolio";
import { compressBlockPhotoLocally, CoverImageError } from "@/lib/portfolio/image-compress";
import { cn } from "@/lib/utils";

type PortfolioBlocksEditorProps = {
  draft: PortfolioDraft;
  onReorderSection: (ref: PortfolioSectionRef, direction: "up" | "down") => void;
  onToggleBuiltinVisibility: (sectionId: BuiltinSectionId) => void;
  onAddBlock: (kind: PortfolioBlockKind) => string | null;
  onUpdateBlock: (blockId: string, updater: (prev: PortfolioCustomBlock) => PortfolioCustomBlock) => void;
  onRemoveBlock: (blockId: string) => void;
  onFocusSection: (sectionKey: string) => void;
  onNotify: (message: string) => void;
};

function kindLabel(kind: PortfolioBlockKind): string {
  return CUSTOM_BLOCK_KIND_OPTIONS.find((opt) => opt.id === kind)?.label ?? kind;
}

/**
 * Tab "Susunan & Foto" inside `/portofolio` Studio Editor (G3.4C / docs/17).
 * Manages section ordering (up/down), built-in visibility, 5 custom block kinds
 * (including multi-photo galleries and non-IT achievements/certificates),
 * local <= 120 KB photo compression, and the live <= 1.5 MB media budget meter.
 */
export function PortfolioBlocksEditor({
  draft,
  onReorderSection,
  onToggleBuiltinVisibility,
  onAddBlock,
  onUpdateBlock,
  onRemoveBlock,
  onFocusSection,
  onNotify,
}: PortfolioBlocksEditorProps) {
  const [expandedBlockId, setExpandedBlockId] = useState<string | null>(
    draft.custom_blocks[0]?.id ?? null,
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const media = estimatePortfolioMediaBytes(draft);
  const blockMap = new Map(draft.custom_blocks.map((b) => [b.id, b]));
  const hiddenSet = new Set(draft.layout_config.hidden_sections);
  const sectionOrder = draft.layout_config.section_order;

  const handleAddBlockClick = (kind: PortfolioBlockKind) => {
    const createdId = onAddBlock(kind);
    if (createdId) {
      setExpandedBlockId(createdId);
      setUploadError(null);
    }
  };

  const handleUploadBlockImage = async (block: PortfolioCustomBlock, file: File | null) => {
    if (!file) return;
    setUploadError(null);

    const maxForKind = block.kind === "photo-grid" ? MAX_IMAGES_PER_PHOTO_GRID : 1;
    const isReplacingSingle = block.kind !== "photo-grid" && block.images.length >= 1;

    if (!isReplacingSingle && block.images.length >= maxForKind) {
      setUploadError(`Blok ini maksimal memuat ${maxForKind} foto.`);
      return;
    }
    if (!isReplacingSingle && media.blockImageCount >= MAX_TOTAL_BLOCK_IMAGES) {
      setUploadError(`Batas maksimal ${MAX_TOTAL_BLOCK_IMAGES} foto lintas blok sudah tercapai.`);
      return;
    }

    setBusyKey(`blk-${block.id}`);
    try {
      const dataUrl = await compressBlockPhotoLocally(file);
      const nextBytes = estimateDataUrlBytes(dataUrl);
      const replacedBytes = isReplacingSingle ? estimateDataUrlBytes(block.images[0]?.data_url) : 0;
      if (media.totalBytes - replacedBytes + nextBytes > MAX_PORTFOLIO_TOTAL_MEDIA_BYTES) {
        setUploadError(
          `Foto ini membuat total media melewati batas ${formatMediaSizeMb(MAX_PORTFOLIO_TOTAL_MEDIA_BYTES)}. Hapus sebagian foto lain lebih dulu.`,
        );
        return;
      }

      const newPhoto = {
        id: `img-${Date.now().toString(36)}`,
        data_url: dataUrl,
        caption: "",
        alt: block.title || "Foto dokumentasi portofolio",
      };

      onUpdateBlock(block.id, (prev) => ({
        ...prev,
        images: isReplacingSingle ? [newPhoto] : [...prev.images, newPhoto],
      }));
      onFocusSection(`block:${block.id}`);
      onNotify("Foto dikompresi lokal (<= 120 KB) dan dipasang ke pratinjau.");
    } catch (err) {
      setUploadError(
        err instanceof CoverImageError ? err.message : "Foto gagal dikompresi di browser.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleUploadAchievementPhoto = async (
    block: PortfolioCustomBlock,
    item: PortfolioAchievementItem,
    file: File | null,
  ) => {
    if (!file) return;
    setUploadError(null);

    const hasExistingPhoto = Boolean(item.image_data_url);
    if (!hasExistingPhoto && media.blockImageCount >= MAX_TOTAL_BLOCK_IMAGES) {
      setUploadError(`Batas maksimal ${MAX_TOTAL_BLOCK_IMAGES} foto lintas blok sudah tercapai.`);
      return;
    }

    setBusyKey(`ach-${item.id}`);
    try {
      const dataUrl = await compressBlockPhotoLocally(file);
      const nextBytes = estimateDataUrlBytes(dataUrl);
      const replacedBytes = hasExistingPhoto ? estimateDataUrlBytes(item.image_data_url) : 0;
      if (media.totalBytes - replacedBytes + nextBytes > MAX_PORTFOLIO_TOTAL_MEDIA_BYTES) {
        setUploadError(
          `Foto sertifikat ini melebihi batas total ${formatMediaSizeMb(MAX_PORTFOLIO_TOTAL_MEDIA_BYTES)}.`,
        );
        return;
      }

      onUpdateBlock(block.id, (prev) => ({
        ...prev,
        achievements: (prev.achievements ?? []).map((entry) =>
          entry.id === item.id ? { ...entry, image_data_url: dataUrl } : entry,
        ),
      }));
      onFocusSection(`block:${block.id}`);
      onNotify("Foto sertifikat dikompresi lokal dan dipasang.");
    } catch (err) {
      setUploadError(
        err instanceof CoverImageError ? err.message : "Foto sertifikat gagal diproses.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  const progressBarTone = media.exceeded
    ? "bg-danger"
    : media.ratio >= 0.8
      ? "bg-warn"
      : "bg-action";

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Live Local Media Capacity Meter */}
      <div
        className={cn(
          "rounded-[14px] border p-3.5",
          media.exceeded
            ? "border-danger bg-danger-bg/50"
            : "border-line bg-cloud/35",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-body text-xs font-semibold text-navy">
            Kapasitas media lokal
          </p>
          <span
            className={cn(
              "font-mono text-[11px] font-semibold",
              media.exceeded ? "text-danger" : "text-ink-muted",
            )}
          >
            {formatMediaSizeMb(media.totalBytes)} / {formatMediaSizeMb(media.maxBytes)}
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-cloud">
          <div
            className={cn("h-full rounded-full transition-all", progressBarTone)}
            style={{ width: `${Math.round(media.ratio * 100)}%` }}
          />
        </div>
        <p className="mt-1.5 font-body text-[11px] text-ink-muted">
          {media.exceeded
            ? "Ukuran total foto melewati batas 1,50 MB. Hapus sebagian foto agar halaman cepat dibuka di jaringan 4G."
            : `${media.totalImageCount} foto terpasang (${media.blockImageCount}/${media.maxBlockImages} di blok kustom). Semua foto dikompresi otomatis di browser.`}
        </p>
      </div>

      {uploadError ? (
        <div
          role="alert"
          className="rounded-[12px] border border-danger bg-danger-bg px-3.5 py-2.5 font-body text-xs font-medium text-danger"
        >
          {uploadError}
        </div>
      ) : null}

      {/* 2. Section Order & Visibility Manager */}
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-head text-xs font-bold text-navy">Urutan Bagian Halaman</p>
          <span className="font-mono text-[11px] text-ink-muted">
            {sectionOrder.length} bagian
          </span>
        </div>

        <ol className="flex flex-col gap-2">
          {sectionOrder.map((ref, idx) => {
            const isBuiltin = (BUILTIN_SECTION_IDS as readonly string[]).includes(ref);
            const builtinId = isBuiltin ? (ref as BuiltinSectionId) : null;
            const block = !isBuiltin ? blockMap.get(ref.slice("block:".length)) ?? null : null;

            if (!isBuiltin && !block) return null;

            const isHidden = builtinId ? hiddenSet.has(builtinId) : false;
            const title = builtinId
              ? BUILTIN_SECTION_LABELS[builtinId]
              : block?.title || kindLabel(block!.kind);
            const badge = builtinId ? "Bawaan" : kindLabel(block!.kind);
            const isExpanded = block ? expandedBlockId === block.id : false;

            return (
              <li
                key={ref}
                className={cn(
                  "rounded-[14px] border bg-white transition-colors",
                  isHidden ? "border-line bg-cloud/30 opacity-80" : "border-line",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-[8px] bg-cloud font-mono text-[11px] font-bold text-navy">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-body text-xs font-semibold text-navy">
                        {title}
                      </p>
                      <p className="font-mono text-[10px] text-ink-muted">
                        {badge}
                        {isHidden ? " · Disembunyikan" : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onReorderSection(ref, "up")}
                      aria-label={`Naikkan ${title}`}
                      className="inline-flex size-9 items-center justify-center rounded-[8px] border border-line bg-white text-navy transition-colors hover:bg-cloud disabled:opacity-40"
                    >
                      <ArrowUp className="size-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sectionOrder.length - 1}
                      onClick={() => onReorderSection(ref, "down")}
                      aria-label={`Turunkan ${title}`}
                      className="inline-flex size-9 items-center justify-center rounded-[8px] border border-line bg-white text-navy transition-colors hover:bg-cloud disabled:opacity-40"
                    >
                      <ArrowDown className="size-3.5" aria-hidden="true" />
                    </button>

                    {!isHidden ? (
                      <button
                        type="button"
                        onClick={() => onFocusSection(ref)}
                        aria-label={`Fokus pratinjau ke ${title}`}
                        title="Fokus pratinjau"
                        className="inline-flex size-9 items-center justify-center rounded-[8px] border border-line bg-white text-action transition-colors hover:bg-tint"
                      >
                        <LocateFixed className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : null}

                    {builtinId ? (
                      <button
                        type="button"
                        onClick={() => onToggleBuiltinVisibility(builtinId)}
                        aria-pressed={!isHidden}
                        aria-label={isHidden ? `Tampilkan ${title}` : `Sembunyikan ${title}`}
                        title={isHidden ? "Tampilkan di halaman" : "Sembunyikan sementara"}
                        className={cn(
                          "inline-flex size-9 items-center justify-center rounded-[8px] border transition-colors",
                          isHidden
                            ? "border-line bg-cloud text-ink-muted hover:text-navy"
                            : "border-line bg-white text-navy hover:bg-cloud",
                        )}
                      >
                        {isHidden ? (
                          <EyeOff className="size-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="size-3.5" aria-hidden="true" />
                        )}
                      </button>
                    ) : block ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedBlockId((cur) => (cur === block.id ? null : block.id))
                          }
                          aria-expanded={isExpanded}
                          aria-label={`Ubah isi ${title}`}
                          className="inline-flex size-9 items-center justify-center rounded-[8px] border border-line bg-white text-navy transition-colors hover:bg-cloud"
                        >
                          {isExpanded ? (
                            <ChevronUp className="size-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="size-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveBlock(block.id);
                            if (expandedBlockId === block.id) setExpandedBlockId(null);
                          }}
                          aria-label={`Hapus blok ${title}`}
                          className="inline-flex size-9 items-center justify-center rounded-[8px] border border-line bg-white text-danger transition-colors hover:bg-danger-bg"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                {/* Inline Editor for Expanded Custom Block */}
                {block && isExpanded ? (
                  <div className="flex flex-col gap-3 border-t border-line bg-cloud/20 p-3.5">
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor={`${block.id}-eyebrow`}
                          className="mb-1 block font-body text-[11px] font-semibold text-navy"
                        >
                          Label pendek
                        </label>
                        <Input
                          id={`${block.id}-eyebrow`}
                          value={block.eyebrow}
                          maxLength={40}
                          placeholder="Dokumentasi"
                          onChange={(e) =>
                            onUpdateBlock(block.id, (prev) => ({
                              ...prev,
                              eyebrow: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`${block.id}-title`}
                          className="mb-1 block font-body text-[11px] font-semibold text-navy"
                        >
                          {block.kind === "quote-manifesto" ? "Kalimat kutipan" : "Judul bagian"}
                        </label>
                        <Input
                          id={`${block.id}-title`}
                          value={block.title}
                          maxLength={120}
                          placeholder="Judul blok..."
                          onChange={(e) =>
                            onUpdateBlock(block.id, (prev) => ({
                              ...prev,
                              title: e.target.value,
                            }))
                          }
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`${block.id}-body`}
                        className="mb-1 block font-body text-[11px] font-semibold text-navy"
                      >
                        {block.kind === "quote-manifesto"
                          ? "Keterangan tambahan (opsional)"
                          : "Deskripsi / cerita"}
                      </label>
                      <Textarea
                        id={`${block.id}-body`}
                        rows={3}
                        value={block.body}
                        maxLength={480}
                        placeholder="Tulis keterangan singkat yang memperkuat portofoliomu..."
                        onChange={(e) =>
                          onUpdateBlock(block.id, (prev) => ({
                            ...prev,
                            body: e.target.value,
                          }))
                        }
                      />
                    </div>

                    {block.kind === "photo-split" ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-body text-[11px] font-semibold text-navy">
                          Posisi foto:
                        </span>
                        {(["left", "right"] as const).map((side) => (
                          <button
                            key={side}
                            type="button"
                            onClick={() =>
                              onUpdateBlock(block.id, (prev) => ({ ...prev, align: side }))
                            }
                            aria-pressed={block.align === side}
                            className={cn(
                              "min-h-9 rounded-pill border px-3 font-body text-xs font-semibold transition-colors",
                              block.align === side
                                ? "border-action bg-tint text-navy"
                                : "border-line bg-white text-ink-muted hover:text-navy",
                            )}
                          >
                            {side === "left" ? "Foto di kiri" : "Foto di kanan"}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {/* Photo uploader for photo-grid / photo-split / spotlight-banner */}
                    {block.kind === "photo-grid" ||
                    block.kind === "photo-split" ||
                    block.kind === "spotlight-banner" ? (
                      <div className="flex flex-col gap-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-body text-[11px] font-semibold text-navy">
                            Foto lokal ({block.images.length}/
                            {block.kind === "photo-grid" ? MAX_IMAGES_PER_PHOTO_GRID : 1})
                          </span>
                          <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-pill border border-action/40 bg-tint px-3 font-body text-xs font-semibold text-action transition-colors hover:bg-action hover:text-white">
                            <ImagePlus className="size-3.5" aria-hidden="true" />
                            <span>
                              {busyKey === `blk-${block.id}`
                                ? "Mengompresi..."
                                : block.kind !== "photo-grid" && block.images.length > 0
                                  ? "Ganti foto"
                                  : "Unggah foto"}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              aria-label={`Unggah foto untuk ${title}`}
                              className="sr-only"
                              disabled={busyKey !== null}
                              onChange={(e) => {
                                const file = e.target.files?.[0] ?? null;
                                e.target.value = "";
                                void handleUploadBlockImage(block, file);
                              }}
                            />
                          </label>
                        </div>

                        {block.images.length > 0 ? (
                          <div className="flex flex-col gap-2">
                            {block.images.map((img, imgIdx) => (
                              <div
                                key={img.id}
                                className="flex flex-col gap-2 rounded-[10px] border border-line bg-white p-2.5 sm:flex-row sm:items-start"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={img.data_url}
                                  alt={img.alt}
                                  className="h-16 w-24 shrink-0 rounded-[8px] border border-line object-cover"
                                />
                                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                                  <Input
                                    value={img.caption}
                                    maxLength={120}
                                    aria-label={`Caption foto ${imgIdx + 1}`}
                                    placeholder="Keterangan singkat foto (opsional)"
                                    onChange={(e) =>
                                      onUpdateBlock(block.id, (prev) => ({
                                        ...prev,
                                        images: prev.images.map((it) =>
                                          it.id === img.id
                                            ? { ...it, caption: e.target.value }
                                            : it,
                                        ),
                                      }))
                                    }
                                  />
                                  <Input
                                    value={img.alt}
                                    maxLength={120}
                                    aria-label={`Deskripsi aksesibilitas foto ${imgIdx + 1}`}
                                    placeholder="Deskripsi singkat isi foto (alt)"
                                    onChange={(e) =>
                                      onUpdateBlock(block.id, (prev) => ({
                                        ...prev,
                                        images: prev.images.map((it) =>
                                          it.id === img.id ? { ...it, alt: e.target.value } : it,
                                        ),
                                      }))
                                    }
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateBlock(block.id, (prev) => ({
                                      ...prev,
                                      images: prev.images.filter((it) => it.id !== img.id),
                                    }))
                                  }
                                  aria-label={`Hapus foto ${imgIdx + 1}`}
                                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-line text-danger hover:bg-danger-bg"
                                >
                                  <Trash2 className="size-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {/* Achievements / Certificates editor */}
                    {block.kind === "achievements" ? (
                      <div className="flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-body text-[11px] font-semibold text-navy">
                            <Award className="size-3.5 text-action" aria-hidden="true" />
                            Daftar prestasi ({(block.achievements ?? []).length}/
                            {MAX_ACHIEVEMENTS_PER_BLOCK})
                          </span>
                          <button
                            type="button"
                            disabled={(block.achievements ?? []).length >= MAX_ACHIEVEMENTS_PER_BLOCK}
                            onClick={() =>
                              onUpdateBlock(block.id, (prev) => ({
                                ...prev,
                                achievements: [
                                  ...(prev.achievements ?? []),
                                  {
                                    id: `ach-${Date.now().toString(36)}`,
                                    title: "Sertifikat / Prestasi Baru",
                                    issuer: "",
                                    year: "2026",
                                    credential_url: "",
                                    image_data_url: null,
                                  },
                                ],
                              }))
                            }
                            className="inline-flex min-h-9 items-center gap-1 rounded-pill border border-action/40 bg-tint px-3 font-body text-xs font-semibold text-action hover:bg-action hover:text-white disabled:opacity-40"
                          >
                            <Plus className="size-3.5" aria-hidden="true" />
                            <span>Tambah item</span>
                          </button>
                        </div>

                        {(block.achievements ?? []).map((item, achIdx) => (
                          <div
                            key={item.id}
                            className="flex flex-col gap-2 rounded-[10px] border border-line bg-white p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] font-semibold text-ink-muted">
                                PRESTASI #{achIdx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateBlock(block.id, (prev) => ({
                                    ...prev,
                                    achievements: (prev.achievements ?? []).filter(
                                      (entry) => entry.id !== item.id,
                                    ),
                                  }))
                                }
                                aria-label={`Hapus prestasi ${achIdx + 1}`}
                                className="inline-flex size-8 items-center justify-center rounded-[8px] border border-line text-danger hover:bg-danger-bg"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </button>
                            </div>
                            <Input
                              value={item.title}
                              maxLength={120}
                              aria-label={`Judul prestasi ${achIdx + 1}`}
                              placeholder="Mis. Juara 1 Lomba Karya Tulis Nasional"
                              onChange={(e) =>
                                onUpdateBlock(block.id, (prev) => ({
                                  ...prev,
                                  achievements: (prev.achievements ?? []).map((entry) =>
                                    entry.id === item.id
                                      ? { ...entry, title: e.target.value }
                                      : entry,
                                  ),
                                }))
                              }
                            />
                            <div className="grid gap-2 sm:grid-cols-3">
                              <div className="sm:col-span-2">
                                <Input
                                  value={item.issuer}
                                  maxLength={120}
                                  aria-label={`Penyelenggara prestasi ${achIdx + 1}`}
                                  placeholder="Penyelenggara / lembaga"
                                  onChange={(e) =>
                                    onUpdateBlock(block.id, (prev) => ({
                                      ...prev,
                                      achievements: (prev.achievements ?? []).map((entry) =>
                                        entry.id === item.id
                                          ? { ...entry, issuer: e.target.value }
                                          : entry,
                                      ),
                                    }))
                                  }
                                />
                              </div>
                              <Input
                                value={item.year}
                                maxLength={24}
                                aria-label={`Tahun prestasi ${achIdx + 1}`}
                                placeholder="2026"
                                onChange={(e) =>
                                  onUpdateBlock(block.id, (prev) => ({
                                    ...prev,
                                    achievements: (prev.achievements ?? []).map((entry) =>
                                      entry.id === item.id
                                        ? { ...entry, year: e.target.value }
                                        : entry,
                                    ),
                                  }))
                                }
                              />
                            </div>
                            <Input
                              value={item.credential_url ?? ""}
                              maxLength={300}
                              aria-label={`Tautan bukti prestasi ${achIdx + 1}`}
                              placeholder="Tautan bukti sertifikat (opsional, mis. https://...)"
                              onChange={(e) =>
                                onUpdateBlock(block.id, (prev) => ({
                                  ...prev,
                                  achievements: (prev.achievements ?? []).map((entry) =>
                                    entry.id === item.id
                                      ? { ...entry, credential_url: e.target.value }
                                      : entry,
                                  ),
                                }))
                              }
                            />
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {item.image_data_url ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={item.image_data_url}
                                  alt={`Sertifikat ${item.title}`}
                                  className="h-12 w-18 rounded-[6px] border border-line object-cover"
                                />
                              ) : null}
                              <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-pill border border-line-strong bg-white px-3 font-body text-[11px] font-semibold text-navy hover:bg-cloud">
                                <Camera className="size-3.5 text-action" aria-hidden="true" />
                                <span>
                                  {busyKey === `ach-${item.id}`
                                    ? "Mengompresi..."
                                    : item.image_data_url
                                      ? "Ganti foto sertifikat"
                                      : "Foto sertifikat (opsional)"}
                                </span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  aria-label={`Unggah foto sertifikat ${achIdx + 1}`}
                                  className="sr-only"
                                  disabled={busyKey !== null}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0] ?? null;
                                    e.target.value = "";
                                    void handleUploadAchievementPhoto(block, item, file);
                                  }}
                                />
                              </label>
                              {item.image_data_url ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateBlock(block.id, (prev) => ({
                                      ...prev,
                                      achievements: (prev.achievements ?? []).map((entry) =>
                                        entry.id === item.id
                                          ? { ...entry, image_data_url: null }
                                          : entry,
                                      ),
                                    }))
                                  }
                                  className="font-body text-[11px] font-semibold text-danger hover:underline"
                                >
                                  Hapus foto
                                </button>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>

      {/* 3. + Add Custom Block Picker (5 Kinds) */}
      <div className="flex flex-col gap-2.5 border-t border-line pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-head text-xs font-bold text-navy">
            Tambah Blok Foto, Cerita, atau Sertifikat
          </p>
          <span className="font-mono text-[11px] text-ink-muted">
            {draft.custom_blocks.length}/{MAX_CUSTOM_BLOCKS} blok
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {CUSTOM_BLOCK_KIND_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={draft.custom_blocks.length >= MAX_CUSTOM_BLOCKS}
              onClick={() => handleAddBlockClick(opt.id)}
              className="flex min-h-11 flex-col items-start gap-0.5 rounded-[12px] border border-dashed border-line-strong bg-white p-3 text-left transition-colors hover:border-action hover:bg-tint/40 disabled:opacity-45"
            >
              <span className="inline-flex items-center gap-1.5 font-body text-xs font-semibold text-navy">
                <Plus className="size-3.5 text-action" aria-hidden="true" />
                <span>{opt.label}</span>
              </span>
              <span className="font-body text-[11px] leading-snug text-ink-muted">
                {opt.description}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

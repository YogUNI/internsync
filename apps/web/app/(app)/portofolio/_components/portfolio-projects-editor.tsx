"use client";

import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Link2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  estimateDataUrlBytes,
  formatMediaSizeMb,
  MAX_PORTFOLIO_PROJECTS,
  MAX_PORTFOLIO_TOTAL_MEDIA_BYTES,
  MAX_PROJECT_LINKS,
  type PortfolioProject,
} from "@/lib/portfolio";
import {
  compressProjectCoverLocally,
  CoverImageError,
} from "@/lib/portfolio/image-compress";

type PortfolioProjectsEditorProps = {
  projects: PortfolioProject[];
  currentTotalMediaBytes?: number;
  onChange: (projects: PortfolioProject[]) => void;
};

function createBlankProject(index: number): PortfolioProject {
  return {
    id: `proj-${Date.now()}-${index}`,
    title: "",
    role: "",
    period: "",
    summary: "",
    impact: "",
    tags: [],
    links: [],
    cover_data_url: null,
  };
}

export function PortfolioProjectsEditor({
  projects,
  currentTotalMediaBytes,
  onChange,
}: PortfolioProjectsEditorProps) {
  const [tagDrafts, setTagDrafts] = useState<Record<string, string>>({});
  const [coverErrors, setCoverErrors] = useState<Record<string, string>>({});
  const [busyCoverId, setBusyCoverId] = useState<string | null>(null);

  const updateProject = (id: string, patch: Partial<PortfolioProject>) => {
    onChange(projects.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeProject = (id: string) => {
    onChange(projects.filter((item) => item.id !== id));
  };

  const moveProject = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= projects.length) return;
    const copy = [...projects];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChange(copy);
  };

  const handleAddProject = () => {
    if (projects.length >= MAX_PORTFOLIO_PROJECTS) return;
    onChange([...projects, createBlankProject(projects.length + 1)]);
  };

  const handleAddTag = (project: PortfolioProject) => {
    const raw = (tagDrafts[project.id] ?? "").trim();
    if (!raw || project.tags.length >= 8) return;
    const next = raw
      .split(",")
      .map((s) => s.trim().slice(0, 40))
      .filter(Boolean);
    const merged = Array.from(new Set([...project.tags, ...next])).slice(0, 8);
    updateProject(project.id, { tags: merged });
    setTagDrafts((prev) => ({ ...prev, [project.id]: "" }));
  };

  const handleCoverUpload = async (project: PortfolioProject, file: File | null) => {
    if (!file) return;
    setBusyCoverId(project.id);
    setCoverErrors((prev) => ({ ...prev, [project.id]: "" }));
    try {
      const dataUrl = await compressProjectCoverLocally(file);
      const nextBytes = estimateDataUrlBytes(dataUrl);
      const replacedBytes = estimateDataUrlBytes(project.cover_data_url);
      const baseBytes =
        typeof currentTotalMediaBytes === "number"
          ? currentTotalMediaBytes
          : projects.reduce(
              (acc, item) => acc + estimateDataUrlBytes(item.cover_data_url),
              0,
            );
      if (baseBytes - replacedBytes + nextBytes > MAX_PORTFOLIO_TOTAL_MEDIA_BYTES) {
        setCoverErrors((prev) => ({
          ...prev,
          [project.id]: `Gambar ini membuat total media melewati batas ${formatMediaSizeMb(MAX_PORTFOLIO_TOTAL_MEDIA_BYTES)}. Hapus sebagian foto lain lebih dulu.`,
        }));
        return;
      }
      updateProject(project.id, { cover_data_url: dataUrl });
    } catch (err) {
      const message =
        err instanceof CoverImageError
          ? err.message
          : "Gagal memproses gambar cover secara lokal.";
      setCoverErrors((prev) => ({ ...prev, [project.id]: message }));
    } finally {
      setBusyCoverId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-head text-sm font-bold text-navy">
            Proyek & bukti karya ({projects.length}/{MAX_PORTFOLIO_PROJECTS})
          </h2>
          <p className="mt-0.5 font-body text-xs text-ink-muted">
            Proyek pertama menjadi sorotan utama. Tambahkan hasil terukur dan tautan karya (GitHub, Figma, Behance, atau Drive).
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAddProject}
          disabled={projects.length >= MAX_PORTFOLIO_PROJECTS}
        >
          <Plus className="size-4" aria-hidden="true" />
          Tambah proyek
        </Button>
      </div>

      {projects.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-[18px] border border-dashed border-line-strong bg-cloud/35 p-5">
          <p className="font-body text-xs leading-relaxed text-ink-muted">
            Belum ada proyek di portofoliomu. Kamu bisa klik{" "}
            <strong className="text-navy">Isi dari Profil</strong> di atas atau tambah proyek kuliah,
            desain, riset, maupun organisasi secara manual.
          </p>
          <Button type="button" size="sm" onClick={handleAddProject}>
            <Plus className="size-4" aria-hidden="true" />
            Buat proyek pertama
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {projects.map((project, index) => (
            <div
              key={project.id}
              className="flex flex-col gap-3.5 rounded-[18px] border border-line bg-white p-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                <span className="font-mono text-xs font-semibold text-action">
                  Proyek {String(index + 1).padStart(2, "0")}
                  {index === 0 ? " · Sorotan utama" : ""}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveProject(index, -1)}
                    disabled={index === 0}
                    aria-label={`Pindah proyek ${index + 1} ke atas`}
                    className="inline-flex size-9 items-center justify-center rounded-[10px] border border-line text-ink-muted transition-colors hover:bg-cloud hover:text-navy disabled:opacity-40"
                  >
                    <ArrowUp className="size-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveProject(index, 1)}
                    disabled={index === projects.length - 1}
                    aria-label={`Pindah proyek ${index + 1} ke bawah`}
                    className="inline-flex size-9 items-center justify-center rounded-[10px] border border-line text-ink-muted transition-colors hover:bg-cloud hover:text-navy disabled:opacity-40"
                  >
                    <ArrowDown className="size-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeProject(project.id)}
                    aria-label={`Hapus proyek ${index + 1}`}
                    className="inline-flex size-9 items-center justify-center rounded-[10px] border border-line text-danger transition-colors hover:bg-danger-bg"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-body text-xs font-semibold text-navy">Judul proyek</span>
                  <Input
                    value={project.title}
                    onChange={(e) => updateProject(project.id, { title: e.target.value })}
                    placeholder="Contoh: Redesign Aplikasi KRS Kampus"
                    maxLength={120}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-xs font-semibold text-navy">Peranmu</span>
                  <Input
                    value={project.role}
                    onChange={(e) => updateProject(project.id, { role: e.target.value })}
                    placeholder="Contoh: UI/UX Designer"
                    maxLength={80}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-xs font-semibold text-navy">Periode</span>
                  <Input
                    value={project.period}
                    onChange={(e) => updateProject(project.id, { period: e.target.value })}
                    placeholder="Contoh: Feb - Mei 2026"
                    maxLength={60}
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-body text-xs font-semibold text-navy">Ringkasan karya</span>
                <Textarea
                  value={project.summary}
                  onChange={(e) => updateProject(project.id, { summary: e.target.value })}
                  placeholder="Jelaskan masalah yang diselesaikan dan kontribusimu secara singkat."
                  rows={2}
                  maxLength={360}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-body text-xs font-semibold text-navy">
                  Dampak atau hasil terukur (opsional)
                </span>
                <Input
                  value={project.impact}
                  onChange={(e) => updateProject(project.id, { impact: e.target.value })}
                  placeholder="Contoh: Waktu pengisian KRS turun 40% pada uji 25 mahasiswa"
                  maxLength={200}
                />
              </label>

              {/* Local Cover Image Upload */}
              <div className="flex flex-col gap-2 rounded-[14px] border border-line bg-cloud/30 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-body text-xs font-semibold text-navy">
                    Gambar cover karya (dikompresi lokal di browser)
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-pill border border-line-strong bg-white px-3 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud">
                      <ImagePlus className="size-3.5 text-action" aria-hidden="true" />
                      <span>
                        {busyCoverId === project.id
                          ? "Memproses..."
                          : project.cover_data_url
                            ? "Ganti gambar"
                            : "Unggah gambar"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={busyCoverId === project.id}
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          void handleCoverUpload(project, file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {project.cover_data_url ? (
                      <button
                        type="button"
                        onClick={() => updateProject(project.id, { cover_data_url: null })}
                        className="inline-flex min-h-9 items-center gap-1 rounded-pill border border-line bg-white px-2.5 font-body text-xs text-danger hover:bg-danger-bg"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                        Hapus
                      </button>
                    ) : null}
                  </div>
                </div>
                {project.cover_data_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={project.cover_data_url}
                    alt={`Pratinjau cover ${project.title || "proyek"}`}
                    className="h-28 w-full rounded-[10px] border border-line object-cover"
                  />
                ) : null}
                {coverErrors[project.id] ? (
                  <p className="font-body text-xs text-danger" role="alert">
                    {coverErrors[project.id]}
                  </p>
                ) : null}
              </div>

              {/* Project Tags */}
              <div className="flex flex-col gap-2">
                <span className="font-body text-xs font-semibold text-navy">
                  Alat / teknologi dipakai
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {project.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-pill bg-cloud px-2.5 py-1 font-mono text-[11px] text-navy"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() =>
                          updateProject(project.id, {
                            tags: project.tags.filter((t) => t !== tag),
                          })
                        }
                        aria-label={`Hapus tag ${tag}`}
                        className="text-ink-muted hover:text-danger"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={tagDrafts[project.id] ?? ""}
                    onChange={(e) =>
                      setTagDrafts((prev) => ({ ...prev, [project.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTag(project);
                      }
                    }}
                    placeholder="Tambah tag lalu tekan Enter (mis. Figma, Next.js)"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleAddTag(project)}
                  >
                    Tambah
                  </Button>
                </div>
              </div>

              {/* Project Links */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-body text-xs font-semibold text-navy">
                    <Link2 className="size-3.5 text-action" aria-hidden="true" />
                    Tautan bukti karya ({project.links.length}/{MAX_PROJECT_LINKS})
                  </span>
                  {project.links.length < MAX_PROJECT_LINKS ? (
                    <button
                      type="button"
                      onClick={() =>
                        updateProject(project.id, {
                          links: [...project.links, { label: "Demo", url: "" }],
                        })
                      }
                      className="font-body text-xs font-semibold text-action hover:underline"
                    >
                      + Tambah tautan
                    </button>
                  ) : null}
                </div>

                {project.links.map((link, linkIdx) => (
                  <div key={linkIdx} className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_1fr_auto]">
                    <Input
                      value={link.label}
                      onChange={(e) => {
                        const nextLinks = project.links.map((l, i) =>
                          i === linkIdx ? { ...l, label: e.target.value } : l,
                        );
                        updateProject(project.id, { links: nextLinks });
                      }}
                      placeholder="GitHub / Figma"
                      maxLength={40}
                    />
                    <Input
                      value={link.url}
                      onChange={(e) => {
                        const nextLinks = project.links.map((l, i) =>
                          i === linkIdx ? { ...l, url: e.target.value } : l,
                        );
                        updateProject(project.id, { links: nextLinks });
                      }}
                      placeholder="https://github.com/..."
                      maxLength={300}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateProject(project.id, {
                          links: project.links.filter((_, i) => i !== linkIdx),
                        })
                      }
                      aria-label="Hapus tautan"
                      className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-line px-3 text-danger hover:bg-danger-bg"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

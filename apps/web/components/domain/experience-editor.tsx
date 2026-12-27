"use client";

import { Briefcase, Calendar, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  MAX_EXPERIENCES,
  normalizeExperiences,
  type ProfileExperience,
} from "@/lib/profile/schema";

export function ExperienceEditor({
  experiences,
  onChange,
}: {
  experiences: ProfileExperience[];
  onChange: (next: ProfileExperience[]) => void;
}) {
  const [openAdd, setOpenAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [organization, setOrganization] = useState("");
  const [period, setPeriod] = useState("");
  const [highlight, setHighlight] = useState("");

  const canAddMore = experiences.length < MAX_EXPERIENCES;

  function handleAdd() {
    const cleanedTitle = title.trim();
    if (!cleanedTitle) return;
    const next = normalizeExperiences([
      ...experiences,
      {
        title: cleanedTitle,
        organization: organization.trim(),
        period: period.trim(),
        highlight: highlight.trim(),
      },
    ]);
    onChange(next);
    setTitle("");
    setOrganization("");
    setPeriod("");
    setHighlight("");
    setOpenAdd(false);
  }

  function handleRemove(index: number) {
    onChange(experiences.filter((_, idx) => idx !== index));
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Briefcase className="size-4 text-action" aria-hidden="true" />
          <h3 className="font-head text-sm text-navy">
            Pengalaman, organisasi & proyek ({experiences.length}/{MAX_EXPERIENCES})
          </h3>
        </div>
        {canAddMore && !openAdd ? (
          <button
            type="button"
            onClick={() => setOpenAdd(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-sm border border-line bg-white px-3.5 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Tambah pengalaman
          </button>
        ) : null}
      </div>

      {experiences.length === 0 && !openAdd ? (
        <p className="rounded-md border border-dashed border-line-strong bg-cloud/35 px-4 py-3 font-body text-xs leading-relaxed text-ink-muted">
          Belum ada riwayat pengalaman atau proyek. Kamu bisa menambahkannya
          manual atau mengimpor otomatis dari CV PDF di atas.
        </p>
      ) : null}

      {experiences.length > 0 ? (
        <ul className="flex flex-col gap-2.5" data-testid="experience-list">
          {experiences.map((exp, idx) => (
            <li
              key={`${exp.title}-${exp.organization}-${idx}`}
              className="flex items-start justify-between gap-3 rounded-md border border-line bg-cloud/30 p-3.5"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="font-head text-sm text-navy">{exp.title}</p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-xs text-ink-muted">
                  {exp.organization ? (
                    <span className="font-medium text-ink">
                      {exp.organization}
                    </span>
                  ) : null}
                  {exp.period ? (
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Calendar className="size-3" aria-hidden="true" />
                      {exp.period}
                    </span>
                  ) : null}
                </div>
                {exp.highlight ? (
                  <p className="font-body text-xs leading-relaxed text-ink-muted">
                    {exp.highlight}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                aria-label={`Hapus pengalaman ${exp.title}`}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-sm border border-line bg-white text-ink-muted transition-colors hover:border-danger hover:text-danger"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {openAdd ? (
        <div
          data-testid="experience-add-form"
          className="flex flex-col gap-3 rounded-md border border-blue/35 bg-cloud/35 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="exp-title"
                className="font-body text-xs font-semibold text-navy"
              >
                Peran / judul proyek
              </label>
              <input
                id="exp-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="Mis. Koordinator Media Sosial / Web Developer"
                className="min-h-11 rounded-sm border border-line bg-white px-3 font-body text-sm text-ink"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="exp-org"
                className="font-body text-xs font-semibold text-navy"
              >
                Organisasi / perusahaan / kampus
              </label>
              <input
                id="exp-org"
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                maxLength={120}
                placeholder="Mis. HMJ Ilmu Komunikasi / Proyek Akhir"
                className="min-h-11 rounded-sm border border-line bg-white px-3 font-body text-sm text-ink"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="exp-period"
                className="font-body text-xs font-semibold text-navy"
              >
                Periode (opsional)
              </label>
              <input
                id="exp-period"
                type="text"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                maxLength={60}
                placeholder="Mis. Jan 2025 - Des 2025"
                className="min-h-11 rounded-sm border border-line bg-white px-3 font-body text-sm text-ink"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="exp-highlight"
                className="font-body text-xs font-semibold text-navy"
              >
                Ringkasan capaian (opsional)
              </label>
              <input
                id="exp-highlight"
                type="text"
                value={highlight}
                onChange={(e) => setHighlight(e.target.value)}
                maxLength={240}
                placeholder="Mis. Menaikkan jangkauan konten 35% dalam 1 semester"
                className="min-h-11 rounded-sm border border-line bg-white px-3 font-body text-sm text-ink"
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpenAdd(false)}
              className="inline-flex min-h-11 items-center rounded-sm border border-line bg-white px-4 font-body text-xs font-semibold text-navy hover:bg-cloud"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!title.trim()}
              onClick={handleAdd}
              className="inline-flex min-h-11 items-center rounded-sm bg-action px-4 font-body text-xs font-semibold text-white hover:bg-action-hover disabled:opacity-50"
            >
              Tambahkan ke daftar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

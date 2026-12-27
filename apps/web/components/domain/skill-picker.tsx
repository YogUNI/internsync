"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";

import skillsData from "@/lib/data/skills.json";
import { normalizeSkills } from "@/lib/profile/schema";
import { cn } from "@/lib/utils";

const MAX_SKILLS = 20;

const SUGGESTED_SKILLS = skillsData.skills.map((item) => item.key);

/**
 * Interactive skill chip selector shared across onboarding and account settings.
 */
export function SkillPicker({
  id = "skills",
  skills,
  onChange,
}: {
  id?: string;
  skills: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const normalized = normalizeSkills(skills, MAX_SKILLS);
  const selectedSet = new Set(normalized);
  const customSelected = normalized.filter(
    (item) => !SUGGESTED_SKILLS.includes(item),
  );

  function toggleSkill(skill: string) {
    if (selectedSet.has(skill)) {
      onChange(normalized.filter((item) => item !== skill));
      return;
    }
    onChange(normalizeSkills([...normalized, skill], MAX_SKILLS));
  }

  function addDraft() {
    const parts = draft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    onChange(normalizeSkills([...normalized, ...parts], MAX_SKILLS));
    setDraft("");
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Pilihan keterampilan">
        {SUGGESTED_SKILLS.map((skill) => {
          const active = selectedSet.has(skill);
          return (
            <button
              key={skill}
              type="button"
              aria-pressed={active}
              onClick={() => toggleSkill(skill)}
              className={cn(
                "min-h-11 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                active
                  ? "border-action bg-action text-white"
                  : "border-line bg-white text-ink hover:border-line-strong hover:bg-cloud",
              )}
            >
              {skill}
            </button>
          );
        })}
      </div>

      {customSelected.length > 0 ? (
        <div className="flex flex-wrap gap-2" aria-label="Keterampilan tambahan">
          {customSelected.map((skill) => (
            <span
              key={skill}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-blue/40 bg-cloud px-3 font-body text-xs font-semibold text-navy"
            >
              {skill}
              <button
                type="button"
                aria-label={`Hapus ${skill}`}
                onClick={() => toggleSkill(skill)}
                className="inline-flex size-7 items-center justify-center rounded-pill text-ink-muted hover:bg-white hover:text-navy"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addDraft();
            }
          }}
          placeholder="Tambah keterampilan lain (mis. react, tableau)…"
          className="min-h-11 flex-1 rounded-sm border border-line bg-white px-3 font-body text-sm text-ink"
        />
        <button
          type="button"
          onClick={addDraft}
          disabled={!draft.trim() || normalized.length >= MAX_SKILLS}
          className="inline-flex min-h-11 items-center gap-1 rounded-sm border border-line-strong bg-white px-3.5 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud disabled:opacity-50"
        >
          <Plus className="size-4" aria-hidden="true" />
          Tambah
        </button>
      </div>
      <p className="font-body text-xs text-ink-muted">
        Terpilih {normalized.length} dari maksimal {MAX_SKILLS} keterampilan.
      </p>
    </div>
  );
}

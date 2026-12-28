"use client";

import { Plus, Search, X } from "lucide-react";
import { useMemo, useState } from "react";

import skillsData from "@/lib/data/skills.json";
import { normalizeSkills } from "@/lib/profile/schema";
import { cn } from "@/lib/utils";

const MAX_SKILLS = 20;

type TaxonomySkill = {
  key: string;
  aliases: string[];
  category: string;
};

const ALL_SKILLS: TaxonomySkill[] = skillsData.skills;

const POPULAR_KEYS = new Set([
  "excel",
  "canva",
  "figma",
  "python",
  "sql",
  "javascript",
  "react",
  "data analysis",
  "copywriting",
  "social media management",
  "public speaking",
  "media relations",
  "event management",
  "seo",
  "project management",
  "autocad",
  "bahasa inggris",
  "kerja tim",
]);

type CategoryTab = {
  id: string;
  label: string;
  categories?: readonly string[];
};

const CATEGORY_TABS: readonly CategoryTab[] = [
  { id: "populer", label: "Populer" },
  {
    id: "teknologi",
    label: "Teknologi",
    categories: ["pemrograman", "web_mobile", "devops", "qa_security"],
  },
  { id: "data", label: "Data & AI", categories: ["data"] },
  { id: "desain", label: "Desain & Media", categories: ["desain"] },
  {
    id: "komunikasi",
    label: "Komunikasi & PR",
    categories: ["komunikasi", "pr", "pemasaran"],
  },
  {
    id: "bisnis",
    label: "Bisnis & Hukum",
    categories: ["bisnis", "manajemen", "hukum"],
  },
  { id: "teknik", label: "Teknik", categories: ["teknik"] },
  {
    id: "perkantoran",
    label: "Perkantoran & Soft",
    categories: ["tools", "bahasa", "soft"],
  },
];

/**
 * Categorized, searchable skill chip selector backed by schema/skills_taxonomy.yaml.
 * Shared across onboarding (/mulai) and account settings (/akun).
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
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<string>("populer");

  const normalized = normalizeSkills(skills, MAX_SKILLS);
  const selectedSet = new Set(normalized);
  const trimmedQuery = query.trim().toLowerCase();

  const visibleSkills = useMemo(() => {
    if (trimmedQuery) {
      return ALL_SKILLS.filter(
        (item) =>
          item.key.toLowerCase().includes(trimmedQuery) ||
          item.aliases.some((alias) =>
            alias.toLowerCase().includes(trimmedQuery),
          ),
      ).slice(0, 24);
    }

    if (activeTab === "populer") {
      return ALL_SKILLS.filter((item) => POPULAR_KEYS.has(item.key));
    }

    const tab = CATEGORY_TABS.find((entry) => entry.id === activeTab);
    if (!tab?.categories) return ALL_SKILLS.slice(0, 18);
    return ALL_SKILLS.filter((item) => tab.categories?.includes(item.category));
  }, [activeTab, trimmedQuery]);

  function toggleSkill(skill: string) {
    if (selectedSet.has(skill)) {
      onChange(normalized.filter((item) => item !== skill));
      return;
    }
    onChange(normalizeSkills([...normalized, skill], MAX_SKILLS));
  }

  function addQueryAsCustom() {
    const parts = query
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    onChange(normalizeSkills([...normalized, ...parts], MAX_SKILLS));
    setQuery("");
  }

  const canAddCustom =
    Boolean(trimmedQuery) &&
    normalized.length < MAX_SKILLS &&
    !selectedSet.has(trimmedQuery);

  return (
    <div className="flex flex-col gap-3.5">
      {normalized.length > 0 ? (
        <ul
          className="flex flex-wrap gap-2"
          aria-label="Keterampilan dipilih"
        >
          {normalized.map((skill) => (
            <li key={skill}>
              <button
                type="button"
                aria-label={`Hapus ${skill}`}
                onClick={() => toggleSkill(skill)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-navy px-3.5 font-body text-xs font-semibold text-white transition-colors hover:bg-navy-2"
              >
                {skill}
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            id={id}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addQueryAsCustom();
              }
            }}
            placeholder="Cari dari 120+ keterampilan atau ketik tambahan (mis. react, autocad)…"
            className="min-h-11 w-full rounded-xl border border-line bg-white pl-10 pr-3.5 font-body text-sm text-ink transition-colors focus:border-action"
          />
        </div>
        <button
          type="button"
          onClick={addQueryAsCustom}
          disabled={!canAddCustom}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud disabled:opacity-50"
        >
          <Plus className="size-4" aria-hidden="true" />
          Tambah
        </button>
      </div>

      {!trimmedQuery ? (
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Kategori keterampilan"
        >
          {CATEGORY_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "min-h-11 rounded-pill px-3.5 font-body text-xs font-semibold transition-colors",
                  active
                    ? "bg-cloud text-navy ring-1 ring-inset ring-blue/40"
                    : "text-ink-muted hover:bg-cloud/60 hover:text-navy",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {visibleSkills.length > 0 ? (
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Pilihan keterampilan"
        >
          {visibleSkills.map((item) => {
            const active = selectedSet.has(item.key);
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleSkill(item.key)}
                className={cn(
                  "min-h-11 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                  active
                    ? "border-action bg-action text-white"
                    : "border-line bg-white text-ink hover:border-line-strong hover:bg-cloud",
                )}
              >
                {item.key}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-line bg-cloud/30 px-4 py-3 font-body text-xs text-ink-muted">
          Tidak ada di daftar saran. Tekan{" "}
          <span className="font-semibold text-navy">Tambah</span> atau{" "}
          <span className="font-semibold text-navy">Enter</span> untuk memasukkan{" "}
          <span className="font-semibold text-navy">&ldquo;{query.trim()}&rdquo;</span>{" "}
          sebagai keterampilan tambahan.
        </p>
      )}

      <p className="font-body text-xs text-ink-muted">
        Terpilih {normalized.length} dari maksimal {MAX_SKILLS} keterampilan.
      </p>
    </div>
  );
}

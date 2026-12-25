"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Minus, Plus } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { CriterionRow } from "@/components/domain/criterion-row";
import { EligibilityBanner } from "@/components/domain/eligibility-banner";
import { MetricBar } from "@/components/domain/metric-bar";
import {
  INITIAL_LAB_STATE,
  LAB_SKILL_OPTIONS,
  evaluateLabProfile,
  type LabProfileState,
} from "@/lib/copy/landing";
import { cn } from "@/lib/utils";

/**
 * Interactive Deterministic Eligibility Lab with a REACTIVE 3D Owl Mascot:
 * adjusts live between owl-pass.jpg (happy emerald check) and owl-think.jpg
 * (thoughtful clipboard) as visitors tweak semester, GPA, documents, or skills.
 */
export function EligibilityLab() {
  const [profile, setProfile] = useState<LabProfileState>(INITIAL_LAB_STATE);
  const reduced = useReducedMotion();
  const result = evaluateLabProfile(profile);
  const gpaLabel = profile.gpa.toFixed(2).replace(".", ",");
  const isPassing = result.overallTone === "ok";

  function toggleSkill(skillKey: string) {
    setProfile((prev) => ({
      ...prev,
      skills: prev.skills.includes(skillKey)
        ? prev.skills.filter((s) => s !== skillKey)
        : [...prev.skills, skillKey],
    }));
  }

  return (
    <section
      aria-labelledby="heading-simulator"
      className="border-t border-line bg-cloud py-20 sm:py-28"
    >
      <div className="mx-auto flex max-w-[1200px] flex-col gap-10 px-4 sm:px-8 lg:px-10">
        <div className="max-w-xl">
          <h2
            id="heading-simulator"
            className="text-balance font-head text-3xl leading-[1.14] text-navy sm:text-[2.5rem]"
          >
            Kelayakan dihitung kode, bukan tebakan AI.
          </h2>
          <p className="mt-2.5 font-body text-base text-ink-muted">
            Geser IPK atau ubah semester di bawah dan lihat hasilnya bereaksi
            langsung.
          </p>
        </div>

        <div
          data-testid="eligibility-lab"
          className="grid gap-6 lg:grid-cols-12 lg:items-start"
        >
          {/* Left: Interactive Student Profile Controls */}
          <div className="flex flex-col gap-6 rounded-lg border border-line-strong bg-white p-5 shadow-card sm:p-6 lg:col-span-5">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
              <span className="font-head text-base text-navy">
                Kartu profil contoh
              </span>
              <span className="rounded-pill bg-cloud px-2.5 py-0.5 font-mono text-xs text-ink-muted">
                Contoh · PR Intern
              </span>
            </div>

            {/* Stepper: Semester */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-body text-sm font-semibold text-navy">
                  Semester saat ini
                </p>
                <p className="font-body text-xs text-ink-muted">
                  Syarat lowongan: min. 5
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Kurangi semester"
                  disabled={profile.semester <= 1}
                  onClick={() =>
                    setProfile((p) => ({
                      ...p,
                      semester: Math.max(1, p.semester - 1),
                    }))
                  }
                  className="flex size-11 items-center justify-center rounded-sm border border-line-strong bg-cloud/50 text-navy transition-colors hover:bg-cloud disabled:opacity-40"
                >
                  <Minus className="size-4" aria-hidden="true" />
                </button>
                <span
                  data-testid="lab-semester-value"
                  className="min-w-10 text-center font-head text-2xl tabular-nums text-navy"
                >
                  {profile.semester}
                </span>
                <button
                  type="button"
                  aria-label="Tambah semester"
                  disabled={profile.semester >= 14}
                  onClick={() =>
                    setProfile((p) => ({
                      ...p,
                      semester: Math.min(14, p.semester + 1),
                    }))
                  }
                  className="flex size-11 items-center justify-center rounded-sm border border-line-strong bg-cloud/50 text-navy transition-colors hover:bg-cloud disabled:opacity-40"
                >
                  <Plus className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Slider: IPK */}
            <div className="flex flex-col gap-2 border-t border-line pt-5">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="lab-gpa-slider"
                  className="font-body text-sm font-semibold text-navy"
                >
                  IPK terakhir
                </label>
                <span
                  data-testid="lab-gpa-value"
                  className="font-head text-2xl tabular-nums text-navy"
                >
                  {gpaLabel}
                </span>
              </div>
              <input
                id="lab-gpa-slider"
                type="range"
                min={2.0}
                max={4.0}
                step={0.05}
                value={profile.gpa}
                onChange={(e) =>
                  setProfile((p) => ({ ...p, gpa: Number(e.target.value) }))
                }
                className="h-11 w-full cursor-pointer accent-action"
              />
              <div className="flex justify-between font-mono text-xs text-ink-muted">
                <span>2,00</span>
                <span>Batas: 3,00</span>
                <span>4,00</span>
              </div>
            </div>

            {/* Checkboxes: Documents */}
            <div className="flex flex-col gap-2.5 border-t border-line pt-5">
              <p className="font-body text-sm font-semibold text-navy">
                Dokumen yang sudah siap
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { key: "hasCv" as const, label: "CV" },
                  { key: "hasPortfolio" as const, label: "Portofolio" },
                ].map((doc) => {
                  const checked = profile[doc.key];
                  return (
                    <button
                      key={doc.key}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() =>
                        setProfile((p) => ({ ...p, [doc.key]: !p[doc.key] }))
                      }
                      className={cn(
                        "flex min-h-11 items-center gap-2.5 rounded-sm border px-3 font-body text-sm font-medium transition-colors",
                        checked
                          ? "border-action bg-cloud text-navy"
                          : "border-line-strong bg-white text-ink-muted hover:bg-cloud/40",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-5 items-center justify-center rounded-sm border",
                          checked
                            ? "border-action bg-action text-white"
                            : "border-line-strong bg-white text-transparent",
                        )}
                      >
                        <Check className="size-3.5" />
                      </span>
                      {doc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Skills toggle chips */}
            <div className="flex flex-col gap-2.5 border-t border-line pt-5">
              <p className="font-body text-sm font-semibold text-navy">
                Keterampilan di profilmu
              </p>
              <div className="flex flex-wrap gap-2">
                {LAB_SKILL_OPTIONS.map((skill) => {
                  const active = profile.skills.includes(skill.key);
                  return (
                    <button
                      key={skill.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleSkill(skill.key)}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-1.5 rounded-sm border px-3 font-body text-xs font-semibold transition-colors",
                        active
                          ? "border-action bg-action text-white"
                          : "border-line-strong bg-white text-navy hover:bg-cloud",
                      )}
                    >
                      <span>{skill.label}</span>
                      <span
                        className={cn(
                          "font-mono text-xs",
                          active ? "text-white/95" : "text-ink-muted",
                        )}
                      >
                        {skill.weight.toFixed(1).replace(".", ",")}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Reactive 3D Owl Mascot + Live Deterministic Ledger */}
          <div className="flex flex-col gap-5 rounded-lg border border-line bg-white p-5 shadow-card sm:p-6 lg:col-span-7">
            <div className="grid gap-4 sm:grid-cols-[148px_1fr] sm:items-center">
              {/* Reactive Owl Portrait */}
              <div
                data-testid="lab-mascot"
                data-mood={result.overallTone}
                className="mx-auto size-36 overflow-hidden rounded-lg border border-line bg-cloud sm:mx-0 sm:size-[148px]"
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={isPassing ? "pass" : "think"}
                    initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.94 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
                    }
                    className="h-full w-full"
                  >
                    <Image
                      src={
                        isPassing
                          ? "/images/mascot/owl-pass.jpg"
                          : "/images/mascot/owl-think.jpg"
                      }
                      alt={
                        isPassing
                          ? "Maskot burung hantu tersenyum memegang lencana centang hijau karena syarat terpenuhi"
                          : "Maskot burung hantu berpikir memegang papan catatan karena ada syarat yang belum terpenuhi"
                      }
                      width={400}
                      height={400}
                      className="h-full w-full object-cover"
                    />
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-mono text-xs text-ink-muted">
                    Mesin aturan e1 · tanpa LLM
                  </span>
                  <span
                    data-testid="lab-passed-count"
                    className="font-head text-sm text-navy"
                  >
                    {result.passedCount} dari {result.totalCount} syarat
                    terpenuhi
                  </span>
                </div>
                <EligibilityBanner
                  tone={result.overallTone}
                  title={result.overallTitle}
                  description={result.overallDescription}
                />
              </div>
            </div>

            <div className="rounded-sm border border-line px-4 py-1">
              {result.criteria.map((row) => (
                <CriterionRow
                  key={row.title}
                  tone={row.tone}
                  title={row.title}
                  reason={row.reason}
                />
              ))}
            </div>

            <MetricBar
              label="Skor kecocokan keterampilan"
              value={result.skillScore}
              hint={result.skillHint}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

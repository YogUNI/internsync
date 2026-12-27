"use client";

import { QueryClientContext } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Plus, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useContext, useState, type FormEvent } from "react";

import { CvImportCard } from "@/components/domain/cv-import-card";
import { ExperienceEditor } from "@/components/domain/experience-editor";
import { onboardingCopy as copy } from "@/lib/copy/onboarding";
import { DOCUMENT_OPTIONS } from "@/lib/data/documents";
import skillsData from "@/lib/data/skills.json";
import type { ParsedCvProfile } from "@/lib/profile/cv-parser";
import {
  gpaError,
  normalizeExperiences,
  normalizeSkills,
  parseGpa,
  semesterError,
  type ProfileExperience,
} from "@/lib/profile/schema";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const SEMESTERS = Array.from({ length: 14 }, (_, index) => String(index + 1));
const MAX_SKILLS = 20;

export type StartingProfile = {
  programName: string;
  semester: string;
  finalYear?: boolean;
  gpa?: string;
  interests?: string[];
  skills: string[];
  documents: string[];
  experiences?: ProfileExperience[];
};

function toggleValue(values: string[], value: string): string[] {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}

export function MulaiWizard({
  userId,
  initial,
}: {
  userId: string;
  initial: StartingProfile;
}) {
  const router = useRouter();
  const queryClient = useContext(QueryClientContext);
  const [step, setStep] = useState(1);
  const [programName, setProgramName] = useState(initial.programName);
  const [semester, setSemester] = useState(initial.semester);
  const [finalYear, setFinalYear] = useState(Boolean(initial.finalYear));
  const [gpa, setGpa] = useState(initial.gpa ?? "");
  const [interests, setInterests] = useState<string[]>(initial.interests ?? []);
  const [skills, setSkills] = useState(initial.skills);
  const [documents, setDocuments] = useState(initial.documents);
  const [experiences, setExperiences] = useState<ProfileExperience[]>(
    initial.experiences ?? [],
  );
  const [customSkill, setCustomSkill] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function applyParsedCv(parsed: ParsedCvProfile) {
    if (parsed.programName) setProgramName(parsed.programName);
    if (parsed.semester) setSemester(parsed.semester);
    if (parsed.finalYear) setFinalYear(true);
    if (parsed.gpa) setGpa(parsed.gpa);
    if (parsed.skills.length > 0) {
      setSkills((current) =>
        normalizeSkills([...current, ...parsed.skills], MAX_SKILLS),
      );
    }
    if (parsed.interests.length > 0) {
      setInterests((current) =>
        normalizeSkills([...current, ...parsed.interests], 10),
      );
    }
    if (parsed.documents.length > 0) {
      setDocuments((current) =>
        Array.from(new Set([...current, ...parsed.documents])),
      );
    }
    if (parsed.experiences.length > 0) {
      setExperiences((current) =>
        normalizeExperiences([...current, ...parsed.experiences]),
      );
    }
  }

  function addCustomSkill() {
    const key = customSkill.trim().toLowerCase().replace(/\s+/g, " ");
    if (!key) return;
    if (!skills.includes(key) && skills.length >= MAX_SKILLS) {
      setError(`Maksimal ${MAX_SKILLS} keterampilan.`);
      return;
    }
    setSkills((current) => normalizeSkills([...current, key], MAX_SKILLS));
    setCustomSkill("");
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (step === 1) {
      const message = semesterError(semester) ?? gpaError(gpa);
      if (message) {
        setError(message);
        return;
      }
      setError(null);
      setStep(2);
      return;
    }

    if (step === 2) {
      setError(null);
      setStep(3);
      return;
    }

    setSaving(true);
    setError(null);

    const supabase = createClient();
    const { error: saveError } = await supabase.from("profiles").upsert(
      {
        user_id: userId,
        program_name: programName.trim() || null,
        semester: semester === "" ? null : Number(semester),
        final_year: finalYear,
        gpa: parseGpa(gpa),
        interests: normalizeSkills(interests, 10),
        skills: normalizeSkills(skills, MAX_SKILLS),
        documents_owned: documents,
        experiences: normalizeExperiences(experiences),
      },
      { onConflict: "user_id" },
    );

    if (saveError) {
      setError(copy.errors.save);
      setSaving(false);
      return;
    }

    void queryClient?.invalidateQueries({ queryKey: ["eligibility"] });
    router.push("/beranda");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="relative overflow-hidden rounded-lg bg-navy p-5 text-white shadow-card sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 size-4 border-t-2 border-r-2 border-sky/50"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-3 size-4 border-b-2 border-l-2 border-sky/50"
        />

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1.5">
            <p
              className="font-mono text-xs tracking-wide text-sky"
              aria-live="polite"
            >
              {copy.stepLabel(step)} · {copy.steps[step - 1]}
            </p>
            <h1 className="font-head text-2xl leading-tight text-white sm:text-3xl">
              {copy.title}
            </h1>
            <p className="max-w-md font-body text-sm leading-relaxed text-cloud">
              {copy.intro}
            </p>
          </div>
          <Image
            src="/images/mascot/owl-cta.jpg"
            alt="Maskot menyambut pengisian profil singkat"
            width={72}
            height={72}
            data-testid="mulai-mascot"
            className="size-16 shrink-0 rounded-md border border-white/15 object-cover sm:size-[72px]"
          />
        </div>

        <ol className="mt-5 grid grid-cols-3 gap-2" aria-label="Progres profil">
          {copy.steps.map((label, idx) => {
            const num = idx + 1;
            const done = num < step;
            const current = num === step;
            return (
              <li
                key={label}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-sm border px-2.5 py-2 font-body text-xs",
                  current
                    ? "border-sky bg-navy-2 font-semibold text-white"
                    : done
                      ? "border-white/15 bg-navy-2/70 text-sky"
                      : "border-white/10 bg-navy/50 text-cloud",
                )}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-pill font-mono text-xs",
                    done
                      ? "bg-ok text-white"
                      : current
                        ? "bg-sky font-semibold text-navy"
                        : "bg-navy-2 text-cloud",
                  )}
                >
                  {done ? <Check className="size-3" aria-hidden="true" /> : num}
                </span>
                <span className="truncate">{label}</span>
              </li>
            );
          })}
        </ol>
      </header>

      <CvImportCard onApply={applyParsedCv} />

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-6 rounded-lg border border-line bg-white p-5 shadow-card sm:p-6"
        noValidate
      >
        {step === 1 ? (
          <section className="flex flex-col gap-4">
            <h2 className="font-head text-xl text-navy">
              {copy.study.heading}
            </h2>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="program"
                className="font-body text-sm font-medium text-ink"
              >
                {copy.study.programLabel}
              </label>
              <input
                id="program"
                name="program"
                type="text"
                value={programName}
                onChange={(event) => setProgramName(event.target.value)}
                maxLength={120}
                placeholder={copy.study.programPlaceholder}
                className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="semester"
                className="font-body text-sm font-medium text-ink"
              >
                {copy.study.semesterLabel}
              </label>
              <select
                id="semester"
                name="semester"
                value={semester}
                onChange={(event) => setSemester(event.target.value)}
                className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
              >
                <option value="">{copy.study.semesterEmpty}</option>
                {SEMESTERS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="gpa"
                  className="font-body text-sm font-medium text-ink"
                >
                  IPK terakhir (opsional)
                </label>
                <input
                  id="gpa"
                  name="gpa"
                  type="text"
                  inputMode="decimal"
                  value={gpa}
                  onChange={(event) => setGpa(event.target.value)}
                  placeholder="Contoh: 3,45"
                  className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
                />
              </div>

              <div className="flex items-end">
                <label className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-sm border border-line bg-white px-3 font-body text-sm text-ink transition-colors hover:border-line-strong has-checked:border-blue has-checked:bg-cloud">
                  <input
                    id="final-year"
                    name="final_year"
                    type="checkbox"
                    checked={finalYear}
                    onChange={(event) => setFinalYear(event.target.checked)}
                    className="size-4 accent-blue"
                  />
                  Saya tingkat akhir
                </label>
              </div>
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-head text-xl text-navy">
                {copy.skills.heading}
              </h2>
              <p className="font-body text-sm text-ink-muted">
                {copy.skills.hint}
              </p>
            </div>

            {skills.length > 0 ? (
              <ul
                className="flex flex-wrap gap-2"
                aria-label="Keterampilan dipilih"
              >
                {skills.map((skill) => (
                  <li key={skill}>
                    <button
                      type="button"
                      onClick={() => setSkills(toggleValue(skills, skill))}
                      aria-label={copy.skills.remove(skill)}
                      className="flex min-h-11 items-center gap-1.5 rounded-pill bg-navy px-3.5 font-body text-sm font-medium text-white transition-colors hover:bg-navy-2"
                    >
                      {skill}
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="flex flex-wrap gap-2">
              {skillsData.skills
                .filter((skill) => !skills.includes(skill.key))
                .map((skill) => (
                  <button
                    key={skill.key}
                    type="button"
                    onClick={() =>
                      setSkills(
                        normalizeSkills([...skills, skill.key], MAX_SKILLS),
                      )
                    }
                    className="flex min-h-11 items-center gap-1 rounded-pill border border-line bg-white px-3.5 font-body text-sm text-ink-muted transition-colors hover:border-action hover:text-action"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    {skill.key}
                  </button>
                ))}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="custom-skill"
                className="font-body text-sm font-medium text-ink"
              >
                {copy.skills.inputLabel}
              </label>
              <div className="flex gap-2">
                <input
                  id="custom-skill"
                  value={customSkill}
                  onChange={(event) => setCustomSkill(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addCustomSkill();
                    }
                  }}
                  placeholder={copy.skills.inputPlaceholder}
                  className="min-h-11 min-w-0 flex-1 rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
                />
                <button
                  type="button"
                  onClick={addCustomSkill}
                  className="flex min-h-11 items-center rounded-sm border border-line bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
                >
                  {copy.skills.add}
                </button>
              </div>
            </div>

            <div className="border-t border-line pt-4">
              <ExperienceEditor
                experiences={experiences}
                onChange={setExperiences}
              />
            </div>
          </section>
        ) : null}

        {step === 3 ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-head text-xl text-navy">
                {copy.documents.heading}
              </h2>
              <p className="font-body text-sm text-ink-muted">
                {copy.documents.hint}
              </p>
            </div>

            <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <legend className="sr-only">{copy.documents.heading}</legend>
              {DOCUMENT_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm border border-line bg-white px-3.5 font-body text-sm text-ink transition-colors hover:border-line-strong has-checked:border-blue has-checked:bg-cloud"
                >
                  <input
                    type="checkbox"
                    checked={documents.includes(option.value)}
                    onChange={() =>
                      setDocuments(toggleValue(documents, option.value))
                    }
                    className="size-4 accent-blue"
                  />
                  {option.label}
                </label>
              ))}
            </fieldset>
          </section>
        ) : null}

        {error ? (
          <p role="alert" className="font-body text-sm text-danger">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          {step === 1 ? (
            <Link
              href="/beranda"
              className="flex min-h-11 items-center font-body text-sm text-ink-muted underline-offset-4 hover:text-navy hover:underline"
            >
              {copy.buttons.skip}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(step - 1);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-sm border border-line bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              {copy.buttons.back}
            </button>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-60"
          >
            {saving
              ? copy.buttons.saving
              : step === 3
                ? copy.buttons.save
                : copy.buttons.next}
            {!saving ? (
              <ArrowRight className="size-4" aria-hidden="true" />
            ) : null}
          </button>
        </div>
      </form>
    </div>
  );
}

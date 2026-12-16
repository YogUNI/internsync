"use client";

import { Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { onboardingCopy as copy } from "@/lib/copy/onboarding";
import { DOCUMENT_OPTIONS } from "@/lib/data/documents";
import skillsData from "@/lib/data/skills.json";
import { normalizeSkills, semesterError } from "@/lib/profile/schema";
import { createClient } from "@/lib/supabase/client";

const SEMESTERS = Array.from({ length: 14 }, (_, index) => String(index + 1));
const MAX_SKILLS = 20;

export type StartingProfile = {
  programName: string;
  semester: string;
  skills: string[];
  documents: string[];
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
  const [step, setStep] = useState(1);
  const [programName, setProgramName] = useState(initial.programName);
  const [semester, setSemester] = useState(initial.semester);
  const [skills, setSkills] = useState(initial.skills);
  const [documents, setDocuments] = useState(initial.documents);
  const [customSkill, setCustomSkill] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
      const message = semesterError(semester);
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
        skills: normalizeSkills(skills, MAX_SKILLS),
        documents_owned: documents,
      },
      { onConflict: "user_id" },
    );

    if (saveError) {
      setError(copy.errors.save);
      setSaving(false);
      return;
    }

    router.push("/beranda");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs tracking-wide text-ink-muted">
          {copy.eyebrow}
        </p>
        <h1 className="font-head text-3xl leading-tight text-navy">
          {copy.title}
        </h1>
        <p className="max-w-lg font-body text-sm text-ink-muted">{copy.intro}</p>
      </header>

      <div>
        <div className="flex gap-2" aria-hidden="true">
          {[1, 2, 3].map((item) => (
            <span
              key={item}
              className={`h-1 flex-1 rounded-pill ${
                item <= step ? "bg-blue" : "bg-line"
              }`}
            />
          ))}
        </div>
        <p className="mt-2 font-mono text-xs text-ink-muted" aria-live="polite">
          {copy.stepLabel(step)} · {copy.steps[step - 1]}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
        {step === 1 ? (
          <section className="flex flex-col gap-4">
            <h2 className="font-head text-xl text-navy">{copy.study.heading}</h2>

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
                className="h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink outline-none focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue"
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
                className="h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink outline-none focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue"
              >
                <option value="">{copy.study.semesterEmpty}</option>
                {SEMESTERS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-head text-xl text-navy">{copy.skills.heading}</h2>
              <p className="font-body text-sm text-ink-muted">{copy.skills.hint}</p>
            </div>

            {skills.length > 0 ? (
              <ul className="flex flex-wrap gap-2" aria-label="Keterampilan dipilih">
                {skills.map((skill) => (
                  <li key={skill}>
                    <button
                      type="button"
                      onClick={() => setSkills(toggleValue(skills, skill))}
                      aria-label={copy.skills.remove(skill)}
                      className="flex min-h-9 items-center gap-1.5 rounded-pill bg-navy px-3 font-body text-sm text-white"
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
                    onClick={() => setSkills(normalizeSkills([...skills, skill.key], MAX_SKILLS))}
                    className="flex min-h-9 items-center gap-1 rounded-pill border border-line px-3 font-body text-sm text-ink-muted hover:border-blue hover:text-blue"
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
                  className="h-11 min-w-0 flex-1 rounded-sm border border-line bg-white px-3 font-body text-base text-ink outline-none focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue"
                />
                <button
                  type="button"
                  onClick={addCustomSkill}
                  className="flex min-h-11 items-center rounded-sm border border-line px-4 font-body text-sm font-semibold text-navy"
                >
                  {copy.skills.add}
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {step === 3 ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-head text-xl text-navy">{copy.documents.heading}</h2>
              <p className="font-body text-sm text-ink-muted">
                {copy.documents.hint}
              </p>
            </div>

            <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <legend className="sr-only">{copy.documents.heading}</legend>
              {DOCUMENT_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border border-line px-3 font-body text-sm text-ink has-checked:border-blue has-checked:bg-cloud"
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

        <div className="flex items-center justify-between gap-3">
          {step === 1 ? (
            <Link
              href="/beranda"
              className="flex min-h-11 items-center font-body text-sm text-ink-muted underline-offset-4 hover:underline"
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
              className="flex min-h-11 items-center rounded-sm border border-line px-4 font-body text-sm font-semibold text-navy"
            >
              {copy.buttons.back}
            </button>
          )}

          <button
            type="submit"
            disabled={saving}
            className="flex min-h-11 items-center rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-60"
          >
            {saving
              ? copy.buttons.saving
              : step === 3
                ? copy.buttons.save
                : copy.buttons.next}
          </button>
        </div>
      </form>
    </div>
  );
}
"use client";

import { QueryClientContext } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, CheckCircle2 } from "lucide-react";
import { Mascot } from "@/components/brand/mascot";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useContext, useState, type FormEvent } from "react";

import { CvImportCard } from "@/components/domain/cv-import-card";
import { ExperienceEditor } from "@/components/domain/experience-editor";
import { SkillPicker } from "@/components/domain/skill-picker";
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
const MAJOR_SUGGESTIONS = skillsData.majors.map((item) =>
  item.key.replace(/\b\w/g, (ch) => ch.toUpperCase()),
);

export type StartingProfile = {
  displayName?: string;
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
  const [displayName, setDisplayName] = useState(initial.displayName ?? "");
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
  const [cvAppliedSummary, setCvAppliedSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function applyParsedCv(parsed: ParsedCvProfile) {
    const filled: string[] = [];
    if (parsed.programName) {
      setProgramName(parsed.programName);
      filled.push("program studi");
    }
    if (parsed.semester) {
      setSemester(parsed.semester);
      filled.push(`semester ${parsed.semester}`);
    }
    if (parsed.finalYear) setFinalYear(true);
    if (parsed.gpa) {
      setGpa(parsed.gpa);
      filled.push(`IPK ${parsed.gpa}`);
    }
    if (parsed.skills.length > 0) {
      setSkills((current) =>
        normalizeSkills([...current, ...parsed.skills], MAX_SKILLS),
      );
      filled.push(`${parsed.skills.length} keterampilan`);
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
      filled.push(`${parsed.documents.length} dokumen`);
    }
    if (parsed.experiences.length > 0) {
      setExperiences((current) =>
        normalizeExperiences([...current, ...parsed.experiences]),
      );
      filled.push(`${parsed.experiences.length} pengalaman`);
    }
    if (filled.length > 0) {
      setCvAppliedSummary(
        `CV berhasil dibaca otomatis: ${filled.join(", ")} sudah terisi untuk Langkah 1 sampai 3. Periksa sekilas lalu klik Lanjut.`,
      );
    }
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
    const trimmedName = displayName.trim();
    const initialName = (initial.displayName ?? "").trim();

    if (trimmedName && trimmedName !== initialName) {
      await supabase.auth.updateUser({
        data: { full_name: trimmedName },
      });
    }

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
      <header className="relative overflow-hidden rounded-[32px] bg-navy p-6 text-white shadow-card sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-sky/12 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <p
              className="inline-flex w-fit rounded-pill border border-white/15 bg-navy-2/80 px-3 py-1 font-mono text-xs tracking-wide text-sky"
              aria-live="polite"
            >
              {copy.stepLabel(step)} · {copy.steps[step - 1]}
            </p>
            <h1 className="font-head text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
              {copy.title}
            </h1>
            <p className="max-w-md font-body text-sm leading-relaxed text-cloud/90">
              {copy.intro}
            </p>
          </div>
          <Mascot
            pose="cheerful"
            alt="Maskot INTERNSYNC menyambut pengisian profil singkat"
            size={96}
            priority
            data-testid="mulai-mascot"
            className="w-20 shrink-0 sm:w-24"
          />
        </div>

        <ol className="relative mt-6 grid grid-cols-3 gap-2" aria-label="Progres profil">
          {copy.steps.map((label, idx) => {
            const num = idx + 1;
            const done = num < step;
            const current = num === step;
            return (
              <li
                key={label}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-pill border px-3 py-2 font-body text-xs",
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

      {step === 1 ? (
        <>
          <CvImportCard onApply={applyParsedCv} />
          {cvAppliedSummary ? (
            <div
              role="status"
              data-testid="mulai-cv-summary"
              className="flex items-start gap-2.5 rounded-2xl border border-ok/35 bg-ok-bg/65 px-4 py-3 font-body text-xs leading-relaxed text-navy"
            >
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0 text-ok"
                aria-hidden="true"
              />
              <span>{cvAppliedSummary}</span>
            </div>
          ) : null}
          <div className="flex items-center gap-3 px-1">
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
            <span className="font-mono text-xs text-ink-muted">
              Atau isi manual di bawah
            </span>
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
          </div>
        </>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-6 rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6"
        noValidate
      >
        {step === 1 ? (
          <section className="flex flex-col gap-4">
            <h2 className="font-head text-xl text-navy">
              {copy.study.heading}
            </h2>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="display-name"
                className="font-body text-sm font-medium text-ink"
              >
                Nama panggilan atau nama lengkap (opsional)
              </label>
              <input
                id="display-name"
                name="display_name"
                type="text"
                autoComplete="name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={80}
                placeholder="Contoh: Yoga Pratama"
                className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
              />
            </div>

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
                list="mulai-major-suggestions"
                value={programName}
                onChange={(event) => setProgramName(event.target.value)}
                maxLength={120}
                placeholder={copy.study.programPlaceholder}
                className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
              />
              <datalist id="mulai-major-suggestions">
                {MAJOR_SUGGESTIONS.map((major) => (
                  <option key={major} value={major} />
                ))}
              </datalist>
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

            <SkillPicker
              id="custom-skill"
              skills={skills}
              onChange={setSkills}
            />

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

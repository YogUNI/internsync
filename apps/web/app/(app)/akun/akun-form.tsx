"use client";

import { QueryClientContext } from "@tanstack/react-query";
import {
  Check,
  Download,
  ExternalLink,
  LogOut,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useContext, useState, type FormEvent } from "react";

import { CvImportCard } from "@/components/domain/cv-import-card";
import { DataFlowNote } from "@/components/domain/data-flow-note";
import { ExperienceEditor } from "@/components/domain/experience-editor";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { deleteAccount, exportMyData } from "@/lib/api/client";
import { problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import {
  CONSENT_PURPOSES,
  POLICY_VERSION,
  type ConsentPurpose,
} from "@/lib/consents";
import { accountCopy as copy } from "@/lib/copy/account";
import { DOCUMENT_OPTIONS } from "@/lib/data/documents";
import { downloadJson, exportFilename } from "@/lib/export";
import type { ParsedCvProfile } from "@/lib/profile/cv-parser";
import {
  buildProfilePayload,
  gpaError,
  normalizeExperiences,
  normalizeSkills,
  semesterError,
  type ProfileExperience,
  type ProfilePayload,
} from "@/lib/profile/schema";
import { createClient } from "@/lib/supabase/client";

const SEMESTERS = Array.from({ length: 14 }, (_, index) => String(index + 1));

function toggleValue(values: string[], value: string): string[] {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}

export function AkunForm({
  userId,
  email,
  initial,
  initialConsents,
}: {
  userId: string;
  email: string;
  initial: {
    programName: string;
    semester: string;
    finalYear?: boolean;
    gpa?: string;
    interests?: string[];
    skills: string[];
    documents: string[];
    experiences?: ProfileExperience[];
  };
  initialConsents: Record<ConsentPurpose, boolean>;
}) {
  const queryClient = useContext(QueryClientContext);
  const [programName, setProgramName] = useState(initial.programName);
  const [semester, setSemester] = useState(initial.semester);
  const [finalYear, setFinalYear] = useState(Boolean(initial.finalYear));
  const [gpa, setGpa] = useState(initial.gpa ?? "");
  const [interestsText, setInterestsText] = useState(
    (initial.interests ?? []).join(", "),
  );
  const [skillsText, setSkillsText] = useState(initial.skills.join(", "));
  const [documents, setDocuments] = useState(initial.documents);
  const [experiences, setExperiences] = useState<ProfileExperience[]>(
    initial.experiences ?? [],
  );
  const [consents, setConsents] = useState(initialConsents);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingConsent, setSavingConsent] = useState<ConsentPurpose | null>(
    null,
  );
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteWord, setDeleteWord] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const { token, ready } = useAccessToken();
  const router = useRouter();
  const { show } = useToast();

  async function signOut() {
    setSigningOut(true);
    await createClient().auth.signOut({ scope: "local" });
    show("Kamu sudah keluar.");
    router.replace("/");
    router.refresh();
  }

  async function confirmDeleteAccount() {
    if (!token || deleteWord.trim() !== copy.danger.deleteWord) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      // Delete on the server first so any transient error (503/429/network) keeps
      // the local session intact and allows the user to retry cleanly (docs/15 P1-17).
      await deleteAccount(token);
      await createClient()
        .auth.signOut({ scope: "local" })
        .catch(() => {});
      show(copy.danger.deleted);
      router.replace("/");
    } catch (deleteFailure) {
      setDeleteError(problemMessage(deleteFailure));
      setDeleting(false);
    }
  }

  async function exportAccount() {
    if (!token) return;
    setExporting(true);
    setError(null);
    setExportNotice(null);
    try {
      const archive = await exportMyData(token);
      downloadJson(exportFilename(), archive);
      setExportNotice(copy.danger.exported);
    } catch (exportError) {
      setError(problemMessage(exportError));
    } finally {
      setExporting(false);
    }
  }

  function applyParsedCv(parsed: ParsedCvProfile) {
    if (parsed.programName) setProgramName(parsed.programName);
    if (parsed.semester) setSemester(parsed.semester);
    if (parsed.finalYear) setFinalYear(true);
    if (parsed.gpa) setGpa(parsed.gpa);
    if (parsed.skills.length > 0) {
      const mergedSkills = normalizeSkills([
        ...skillsText.split(","),
        ...parsed.skills,
      ]);
      setSkillsText(mergedSkills.join(", "));
    }
    if (parsed.interests.length > 0) {
      const mergedInterests = normalizeSkills(
        [...interestsText.split(","), ...parsed.interests],
        10,
      );
      setInterestsText(mergedInterests.join(", "));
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
    setNotice(null);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const semesterMessage = semesterError(semester);
    if (semesterMessage) {
      setError(semesterMessage);
      setNotice(null);
      return;
    }
    const gpaMessage = gpaError(gpa);
    if (gpaMessage) {
      setError(gpaMessage);
      setNotice(null);
      return;
    }

    setSavingProfile(true);
    setError(null);
    setNotice(null);

    const payload: ProfilePayload = buildProfilePayload({
      programName,
      semester,
      finalYear,
      gpa,
      interests: interestsText.split(","),
      skills: skillsText.split(","),
      documents,
      experiences,
    });

    const supabase = createClient();
    const { error: saveError } = await supabase
      .from("profiles")
      .upsert({ user_id: userId, ...payload }, { onConflict: "user_id" });

    setSavingProfile(false);
    if (saveError) {
      setError(copy.errors.profile);
      return;
    }
    setSkillsText(payload.skills.join(", "));
    setInterestsText(payload.interests.join(", "));
    void queryClient?.invalidateQueries({ queryKey: ["eligibility"] });
    setNotice(copy.profile.saved);
  }

  async function toggleConsent(purpose: ConsentPurpose) {
    const next = !consents[purpose];
    setSavingConsent(purpose);
    setError(null);

    const supabase = createClient();
    const { error: saveError } = await supabase.from("consents").insert({
      user_id: userId,
      purpose,
      policy_version: POLICY_VERSION,
      granted: next,
    });

    setSavingConsent(null);
    if (saveError) {
      setError(copy.errors.consent);
      return;
    }
    setConsents((current) => ({ ...current, [purpose]: next }));
    void queryClient?.invalidateQueries({ queryKey: ["consents"] });
  }

  return (
    <section className="flex flex-col gap-6 pb-12">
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
          <div className="flex items-center gap-4">
            <Image
              src="/images/mascot/owl-vault.jpg"
              alt="Maskot menjaga data profil dan privasi akunmu"
              width={68}
              height={68}
              className="size-16 shrink-0 rounded-md border border-white/15 object-cover"
            />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-mono text-xs tracking-wide text-sky">
                {copy.eyebrow} · Kebijakan {POLICY_VERSION}
              </p>
              <h1 className="font-head text-2xl leading-tight text-white sm:text-3xl">
                {copy.title}
              </h1>
              <p className="truncate font-body text-sm text-cloud">
                {copy.intro(email)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signOut()}
            disabled={signingOut}
            className="inline-flex min-h-11 w-fit items-center gap-2 rounded-sm border border-white/20 bg-navy-2 px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-navy disabled:opacity-60"
          >
            <LogOut className="size-4 text-sky" aria-hidden="true" />
            {signingOut ? "Keluar…" : "Keluar"}
          </button>
        </div>
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-md border border-danger/30 bg-danger-bg px-4 py-3 font-body text-sm font-medium text-danger"
        >
          {error}
        </p>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <CvImportCard onApply={applyParsedCv} />

          <form
            onSubmit={saveProfile}
            className="flex flex-col gap-5 rounded-lg border border-line bg-white p-5 shadow-card sm:p-6"
            noValidate
          >
            <div className="flex items-start gap-2.5 border-b border-line pb-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-cloud text-action">
                <User className="size-4" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-0.5">
                <h2 className="font-head text-lg text-navy">
                  {copy.profile.heading}
                </h2>
                <p className="font-body text-sm text-ink-muted">
                  {copy.profile.hint}
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="program"
                  className="font-body text-sm font-medium text-ink"
                >
                  {copy.profile.programLabel}
                </label>
                <input
                  id="program"
                  value={programName}
                  onChange={(event) => setProgramName(event.target.value)}
                  maxLength={120}
                  className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="semester"
                  className="font-body text-sm font-medium text-ink"
                >
                  {copy.profile.semesterLabel}
                </label>
                <select
                  id="semester"
                  value={semester}
                  onChange={(event) => setSemester(event.target.value)}
                  className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
                >
                  <option value="">{copy.profile.semesterEmpty}</option>
                  {SEMESTERS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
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
                  type="text"
                  inputMode="decimal"
                  value={gpa}
                  onChange={(event) => setGpa(event.target.value)}
                  placeholder="Contoh: 3,45"
                  className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
                />
                <p className="font-body text-xs text-ink-muted">
                  Skala 0,00–4,00. Dipakai hanya untuk cek kelayakan IPK secara
                  lokal; tidak pernah dikirim ke AI.
                </p>
              </div>

              <div className="flex flex-col justify-center gap-1.5">
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm border border-line bg-white px-3 font-body text-sm text-ink transition-colors hover:border-line-strong has-checked:border-blue has-checked:bg-cloud">
                  <input
                    id="final-year"
                    type="checkbox"
                    checked={finalYear}
                    onChange={(event) => setFinalYear(event.target.checked)}
                    className="size-4 accent-blue"
                  />
                  Saya mahasiswa tingkat akhir (D3/D4/S1)
                </label>
                <p className="font-body text-xs text-ink-muted">
                  Aktifkan bila kamu sudah di semester akhir agar syarat
                  &ldquo;tingkat akhir&rdquo; cocok otomatis.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="interests"
                className="font-body text-sm font-medium text-ink"
              >
                Minat bidang magang (opsional)
              </label>
              <input
                id="interests"
                value={interestsText}
                onChange={(event) => setInterestsText(event.target.value)}
                placeholder="Contoh: data analytics, public relations, ui/ux"
                className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
              />
              <p className="font-body text-xs text-ink-muted">
                Pisahkan dengan koma (maksimal 10). Membantu skor kecocokan
                bidang lowongan.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="skills"
                className="font-body text-sm font-medium text-ink"
              >
                {copy.profile.skillsLabel}
              </label>
              <input
                id="skills"
                value={skillsText}
                onChange={(event) => setSkillsText(event.target.value)}
                placeholder="figma, copywriting"
                className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
              />
              <p className="font-body text-xs text-ink-muted">
                {copy.profile.skillsHint}
              </p>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 font-body text-sm font-medium text-ink">
                {copy.profile.documentsLabel}
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DOCUMENT_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm border border-line bg-white px-3 font-body text-sm text-ink transition-colors hover:border-line-strong has-checked:border-blue has-checked:bg-cloud"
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
              </div>
            </fieldset>

            <div className="border-t border-line pt-4">
              <ExperienceEditor
                experiences={experiences}
                onChange={setExperiences}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-60"
              >
                <Check className="size-4" aria-hidden="true" />
                {savingProfile ? copy.profile.saving : copy.profile.save}
              </button>
              {notice ? (
                <p
                  role="status"
                  className="font-body text-sm font-medium text-ok"
                >
                  {notice}
                </p>
              ) : null}
            </div>
          </form>

          <section className="flex flex-col gap-4 rounded-lg border border-line bg-white p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-4">
              <div className="flex items-start gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-cloud text-action">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-head text-lg text-navy">
                    {copy.consents.heading}
                  </h2>
                  <p className="font-body text-sm text-ink-muted">
                    {copy.consents.hint}
                  </p>
                </div>
              </div>
              <Link
                href="/privasi"
                className="inline-flex min-h-11 items-center gap-1 rounded-sm px-2 font-body text-sm font-semibold text-action hover:bg-cloud"
              >
                Baca kebijakan privasi
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            </div>

            <ul className="flex flex-col divide-y divide-line">
              {CONSENT_PURPOSES.map((purpose) => {
                const item = copy.consents.items[purpose];
                return (
                  <li
                    key={purpose}
                    className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex flex-col gap-0.5">
                      <p className="font-body text-sm font-semibold text-ink">
                        {item.label}
                      </p>
                      <p className="font-body text-sm text-ink-muted">
                        {item.description}
                      </p>
                    </div>
                    <Switch
                      checked={consents[purpose]}
                      disabled={savingConsent === purpose}
                      aria-label={item.label}
                      onCheckedChange={() => toggleConsent(purpose)}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
          <DataFlowNote />

          <section className="flex flex-col gap-3 rounded-lg border border-line bg-white p-5 shadow-card">
            <h2 className="font-head text-base text-navy">
              {copy.danger.heading}
            </h2>
            <p className="font-body text-xs leading-relaxed text-ink-muted">
              {copy.danger.hint}
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => void exportAccount()}
                disabled={!ready || !token || exporting}
                aria-busy={exporting}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-sm border border-line bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud disabled:opacity-70"
              >
                <Download className="size-4" aria-hidden="true" />
                {exporting ? copy.danger.exporting : copy.danger.export}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteWord("");
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
                disabled={!ready || !token}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-sm border border-danger bg-white px-4 font-body text-sm font-semibold text-danger transition-colors hover:bg-danger-bg disabled:opacity-70"
              >
                <Trash2 className="size-4" aria-hidden="true" />
                {copy.danger.delete}
              </button>
            </div>
            {exportNotice ? (
              <p role="status" className="font-body text-sm font-medium text-ok">
                {exportNotice}
              </p>
            ) : null}
          </section>
        </aside>
      </div>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{copy.danger.deleteTitle}</DialogTitle>
            <DialogDescription>{copy.danger.deleteBody}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void confirmDeleteAccount();
            }}
            className="flex flex-col gap-3"
          >
            <label
              htmlFor="hapus-akun"
              className="flex flex-col gap-1.5 font-body text-sm text-ink"
            >
              {copy.danger.deletePrompt}
              <input
                id="hapus-akun"
                name="hapus-akun"
                value={deleteWord}
                onChange={(event) => setDeleteWord(event.target.value)}
                autoComplete="off"
                disabled={deleting}
                aria-label={copy.danger.deleteInputLabel}
                className="min-h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
              />
            </label>
            {deleteError ? (
              <p role="alert" className="font-body text-sm text-danger">
                {deleteError}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                disabled={deleting}
                className="flex min-h-11 items-center rounded-sm border border-line px-4 font-body text-sm font-semibold text-ink disabled:opacity-70"
              >
                {copy.danger.deleteCancel}
              </button>
              <button
                type="submit"
                disabled={
                  deleting || deleteWord.trim() !== copy.danger.deleteWord
                }
                aria-busy={deleting}
                className="flex min-h-11 items-center rounded-sm bg-danger px-4 font-body text-sm font-semibold text-white disabled:opacity-50"
              >
                {deleting ? copy.danger.deleting : copy.danger.deleteConfirm}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

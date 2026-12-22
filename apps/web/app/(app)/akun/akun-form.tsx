"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { DataFlowNote } from "@/components/domain/data-flow-note";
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
import {
  buildProfilePayload,
  semesterError,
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
    skills: string[];
    documents: string[];
  };
  initialConsents: Record<ConsentPurpose, boolean>;
}) {
  const [programName, setProgramName] = useState(initial.programName);
  const [semester, setSemester] = useState(initial.semester);
  const [skillsText, setSkillsText] = useState(initial.skills.join(", "));
  const [documents, setDocuments] = useState(initial.documents);
  const [consents, setConsents] = useState(initialConsents);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingConsent, setSavingConsent] = useState<ConsentPurpose | null>(null);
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

  async function confirmDeleteAccount() {
    if (!token || deleteWord.trim() !== copy.danger.deleteWord) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      // Sign out while the token is still valid: GoTrue rejects logout for a user
      // that no longer exists, which would leave a console error behind.
      await createClient().auth.signOut({ scope: "local" });
      await deleteAccount(token);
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

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const semesterMessage = semesterError(semester);
    if (semesterMessage) {
      setError(semesterMessage);
      setNotice(null);
      return;
    }

    setSavingProfile(true);
    setError(null);
    setNotice(null);

    const payload: ProfilePayload = buildProfilePayload({
      programName,
      semester,
      skills: skillsText.split(","),
      documents,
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
  }

  return (
    <div className="flex w-full max-w-2xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs tracking-wide text-ink-muted">
          {copy.eyebrow}
        </p>
        <h1 className="font-head text-3xl text-navy">{copy.title}</h1>
        <p className="font-body text-sm text-ink-muted">{copy.intro(email)}</p>
      </header>

      <form onSubmit={saveProfile} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1">
          <h2 className="font-head text-xl text-navy">{copy.profile.heading}</h2>
          <p className="font-body text-sm text-ink-muted">{copy.profile.hint}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="program" className="font-body text-sm font-medium text-ink">
            {copy.profile.programLabel}
          </label>
          <input
            id="program"
            value={programName}
            onChange={(event) => setProgramName(event.target.value)}
            maxLength={120}
            className="h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="semester" className="font-body text-sm font-medium text-ink">
            {copy.profile.semesterLabel}
          </label>
          <select
            id="semester"
            value={semester}
            onChange={(event) => setSemester(event.target.value)}
            className="h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
          >
            <option value="">{copy.profile.semesterEmpty}</option>
            {SEMESTERS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="skills" className="font-body text-sm font-medium text-ink">
            {copy.profile.skillsLabel}
          </label>
          <input
            id="skills"
            value={skillsText}
            onChange={(event) => setSkillsText(event.target.value)}
            placeholder="figma, copywriting"
            className="h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
          />
          <p className="font-body text-xs text-ink-muted">{copy.profile.skillsHint}</p>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-body text-sm font-medium text-ink">
            {copy.profile.documentsLabel}
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {DOCUMENT_OPTIONS.map((option) => (
              <label
                key={option.value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border border-line px-3 font-body text-sm text-ink has-checked:border-blue has-checked:bg-cloud"
              >
                <input
                  type="checkbox"
                  checked={documents.includes(option.value)}
                  onChange={() => setDocuments(toggleValue(documents, option.value))}
                  className="size-4 accent-blue"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={savingProfile}
            className="flex min-h-11 items-center rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-60"
          >
            {savingProfile ? copy.profile.saving : copy.profile.save}
          </button>
          {notice ? (
            <p role="status" className="font-body text-sm text-ok">
              {notice}
            </p>
          ) : null}
        </div>
      </form>

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-head text-xl text-navy">{copy.consents.heading}</h2>
          <p className="font-body text-sm text-ink-muted">{copy.consents.hint}</p>
          <Link
            href="/privasi"
            className="flex min-h-11 w-fit items-center font-body text-sm font-semibold text-action hover:underline"
          >
            Baca kebijakan privasi
          </Link>
        </div>

        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
          {CONSENT_PURPOSES.map((purpose) => {
            const item = copy.consents.items[purpose];
            return (
              <li
                key={purpose}
                className="flex items-start justify-between gap-4 p-4"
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

      <DataFlowNote />

      <section className="flex flex-col gap-3">
        <h2 className="font-head text-xl text-navy">{copy.danger.heading}</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void exportAccount()}
            disabled={!ready || !token || exporting}
            aria-busy={exporting}
            className="flex min-h-11 items-center gap-2 rounded-sm border border-line px-4 font-body text-sm font-semibold text-ink disabled:opacity-70"
          >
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
            className="flex min-h-11 items-center gap-2 rounded-sm border border-danger px-4 font-body text-sm font-semibold text-danger disabled:opacity-70"
          >
            {copy.danger.delete}
          </button>
        </div>
        <p className="font-body text-xs text-ink-muted">{copy.danger.hint}</p>
        {exportNotice ? (
          <p role="status" className="font-body text-sm text-ok">
            {exportNotice}
          </p>
        ) : null}
      </section>

      {error ? (
        <p role="alert" className="font-body text-sm text-danger">
          {error}
        </p>
      ) : null}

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
                className="h-11 w-full rounded-sm border border-line bg-white px-3 font-body text-base text-ink"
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
    </div>
  );
}
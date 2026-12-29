"use client";

import { QueryClientContext } from "@tanstack/react-query";
import {
  Briefcase,
  Check,
  CheckCircle2,
  Circle,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  GraduationCap,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  Mic,
  Pencil,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useContext,
  useMemo,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";

import { Mascot } from "@/components/brand/mascot";
import { CvImportCard } from "@/components/domain/cv-import-card";
import { DataFlowNote } from "@/components/domain/data-flow-note";
import { ExperienceEditor } from "@/components/domain/experience-editor";
import { SkillPicker } from "@/components/domain/skill-picker";
import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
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
import { setPendingTourStart } from "@/lib/onboarding/tour";
import {
  CONSENT_PURPOSES,
  POLICY_VERSION,
  type ConsentPurpose,
} from "@/lib/consents";
import { accountCopy as copy } from "@/lib/copy/account";
import { DOCUMENT_OPTIONS } from "@/lib/data/documents";
import skillsData from "@/lib/data/skills.json";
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
import { cn } from "@/lib/utils";

const SEMESTERS = Array.from({ length: 14 }, (_, index) => String(index + 1));
const MAJOR_SUGGESTIONS = skillsData.majors.map((item) =>
  item.key.replace(/\b\w/g, (ch) => ch.toUpperCase()),
);
const EASE_EDITORIAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

function toggleValue(values: string[], value: string): string[] {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}

function formatJoinedDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat("id-ID", {
      month: "short",
      year: "numeric",
    }).format(date);
  } catch {
    return null;
  }
}

export function AkunForm({
  userId,
  email,
  joinedAt,
  stats,
  initial,
  initialConsents,
}: {
  userId: string;
  email: string;
  joinedAt?: string | null;
  stats?: {
    activeApplications: number;
    practiceSessions: number;
  };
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
  const reduced = useReducedMotion();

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

  // Password update state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPass, setShowNewPass] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);

  // Export & delete state
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteWord, setDeleteWord] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Hero subtle cursor spotlight
  const [heroPointerActive, setHeroPointerActive] = useState(false);
  const heroMouseX = useMotionValue(680);
  const heroMouseY = useMotionValue(110);
  const smoothHeroX = useSpring(heroMouseX, { stiffness: 180, damping: 28 });
  const smoothHeroY = useSpring(heroMouseY, { stiffness: 180, damping: 28 });
  const heroSpotlight = useMotionTemplate`radial-gradient(460px circle at ${smoothHeroX}px ${smoothHeroY}px, color-mix(in srgb, var(--sky) 18%, transparent) 0%, transparent 72%)`;

  const { token, ready } = useAccessToken();
  const router = useRouter();
  const { show } = useToast();

  const skillList = useMemo(
    () =>
      skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [skillsText],
  );

  const interestList = useMemo(
    () =>
      interestsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [interestsText],
  );

  const completenessItems = useMemo(
    () => [
      { key: "program", label: "Program studi", done: programName.trim().length > 0 },
      { key: "semester", label: "Semester / tingkat akhir", done: semester !== "" || finalYear },
      { key: "gpa", label: "IPK terakhir", done: gpa.trim().length > 0 },
      { key: "skills", label: "Keterampilan", done: skillList.length > 0 },
      { key: "documents", label: "Dokumen siap", done: documents.length > 0 },
      { key: "experiences", label: "Pengalaman / proyek", done: experiences.length > 0 },
    ],
    [programName, semester, finalYear, gpa, skillList.length, documents.length, experiences.length],
  );

  const completedCount = completenessItems.filter((item) => item.done).length;
  const completenessPct = Math.round(
    (completedCount / completenessItems.length) * 100,
  );
  const joinedLabel = useMemo(() => formatJoinedDate(joinedAt), [joinedAt]);
  const docLabelMap = useMemo(
    () => new Map<string, string>(DOCUMENT_OPTIONS.map((d) => [d.value, d.label])),
    [],
  );

  function handleHeroMouseMove(event: MouseEvent<HTMLElement>) {
    if (reduced) return;
    const rect = event.currentTarget.getBoundingClientRect();
    heroMouseX.set(event.clientX - rect.left);
    heroMouseY.set(event.clientY - rect.top);
    if (!heroPointerActive) setHeroPointerActive(true);
  }

  async function signOut() {
    setSigningOut(true);
    await createClient().auth.signOut({ scope: "local" });
    show("Kamu sudah keluar.");
    triggerRouteTransition();
    router.replace("/");
    router.refresh();
  }

  async function confirmDeleteAccount() {
    if (!token || deleteWord.trim() !== copy.danger.deleteWord) return;
    setDeleting(true);
    setDeleteError(null);
    try {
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
    show("Profil berhasil disimpan.");
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordNotice(null);

    if (newPassword.length < 8) {
      setPasswordError("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi kata sandi belum sama.");
      return;
    }

    setSavingPassword(true);
    const { error: updateError } = await createClient().auth.updateUser({
      password: newPassword,
    });
    setSavingPassword(false);

    if (updateError) {
      setPasswordError(
        "Kata sandi belum bisa diperbarui. Coba muat ulang halaman atau masuk ulang.",
      );
      return;
    }

    setNewPassword("");
    setConfirmPassword("");
    setPasswordNotice(
      "Kata sandi berhasil diperbarui. Kamu bisa memakainya saat masuk berikutnya.",
    );
    show("Kata sandi diperbarui.");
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
    <section className="flex flex-col gap-6 pb-14">
      {/* Sculpted Atmospheric Navy Profile Hero */}
      <motion.header
        initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          reduced ? { duration: 0 } : { duration: 0.45, ease: EASE_EDITORIAL }
        }
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={() => setHeroPointerActive(false)}
        className="relative overflow-hidden rounded-[28px] bg-navy p-6 text-white shadow-float sm:rounded-[32px] sm:p-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 56% 75% at 90% 42%, color-mix(in srgb, var(--sky) 18%, transparent) 0%, transparent 72%)",
          }}
        />
        {!reduced ? (
          <motion.div
            aria-hidden="true"
            style={{
              background: heroSpotlight,
              opacity: heroPointerActive ? 1 : 0,
            }}
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          />
        ) : null}

        <div className="relative z-10 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex size-16 shrink-0 items-center justify-center rounded-full border-2 border-sky/50 bg-navy-2 font-head text-2xl font-bold text-white shadow-card">
              {email.slice(0, 1).toUpperCase()}
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <p className="inline-flex w-fit items-center gap-2 font-mono text-xs tracking-wide text-sky">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-sky"
                />
                {copy.eyebrow} · Kebijakan {POLICY_VERSION}
                {joinedLabel ? ` · Sejak ${joinedLabel}` : ""}
              </p>
              <h1 className="font-head text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
                {programName.trim() || copy.title}
              </h1>
              <p className="truncate font-body text-sm text-cloud">
                {copy.intro(email)}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {semester ? (
                  <span className="rounded-pill border border-white/18 bg-white/10 px-3 py-1 font-body text-xs font-medium text-cloud">
                    Semester {semester}
                  </span>
                ) : null}
                {finalYear ? (
                  <span className="rounded-pill bg-sky px-3 py-1 font-body text-xs font-semibold text-navy">
                    Tingkat akhir
                  </span>
                ) : null}
                {gpa ? (
                  <span className="rounded-pill border border-white/18 bg-white/10 px-3 py-1 font-mono text-xs text-cloud">
                    IPK {gpa}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
            <div className="flex items-center gap-3.5 rounded-2xl border border-white/15 bg-navy-2/85 p-3.5 sm:min-w-72">
              <Mascot
                pose="kind"
                alt="Maskot INTERNSYNC menjaga data profil dan privasi akunmu"
                size={76}
                priority
                className="w-16 shrink-0"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-head text-lg font-bold text-white">
                    {completenessPct}%
                  </span>
                  <span className="font-mono text-xs text-sky">
                    {completedCount}/{completenessItems.length} terisi
                  </span>
                </div>
                <p className="font-body text-xs text-cloud">
                  Kelengkapan profilmu
                </p>
                <div
                  className="h-2 w-full overflow-hidden rounded-pill bg-navy"
                  aria-hidden="true"
                >
                  <motion.div
                    initial={
                      reduced ? { width: `${completenessPct}%` } : { width: 0 }
                    }
                    animate={{ width: `${completenessPct}%` }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { duration: 0.6, ease: EASE_EDITORIAL }
                    }
                    className="h-full rounded-pill bg-sky"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href="#edit-profil"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-sky px-4 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud"
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                Edit profil
              </a>
              <button
                type="button"
                onClick={() => void signOut()}
                disabled={signingOut}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-white/25 bg-white/10 px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-white/18 disabled:opacity-60"
              >
                <LogOut className="size-3.5 text-sky" aria-hidden="true" />
                {signingOut ? "Keluar…" : "Keluar"}
              </button>
            </div>
          </div>
        </div>
      </motion.header>

      {/* Quick-jump pill sub-navigation matching Landing Page & /hasil */}
      <nav
        aria-label="Bagian halaman profil"
        className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-line bg-white/95 p-1.5 shadow-card sm:w-fit sm:rounded-pill"
      >
        <a
          href="#ringkasan-profil"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-4 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud"
        >
          <User className="size-3.5 text-action" aria-hidden="true" />
          Ringkasan profil
        </a>
        <a
          href="#edit-profil"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-4 font-body text-xs font-semibold text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
        >
          <Pencil className="size-3.5 text-action" aria-hidden="true" />
          Edit profil & CV
        </a>
        <a
          href="#keamanan-privasi"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-4 font-body text-xs font-semibold text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
        >
          <ShieldCheck className="size-3.5 text-action" aria-hidden="true" />
          Keamanan & privasi
        </a>
      </nav>

      {error ? (
        <p
          role="alert"
          className="rounded-2xl border border-danger/30 bg-danger-bg px-4 py-3 font-body text-sm font-medium text-danger"
        >
          {error}
        </p>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* 01. View Profile Overview Card (Professional Student Profile) */}
          <section
            id="ringkasan-profil"
            aria-labelledby="heading-ringkasan"
            className="flex scroll-mt-28 flex-col gap-5 rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-7 w-9 shrink-0 items-center justify-center rounded-pill border border-line bg-cloud font-mono text-xs font-medium text-action">
                  01
                </span>
                <div>
                  <h2
                    id="heading-ringkasan"
                    className="font-head text-lg font-bold tracking-tight text-navy"
                  >
                    Ringkasan profil mahasiswa
                  </h2>
                  <p className="mt-0.5 font-body text-xs text-ink-muted">
                    Gambaran kesiapan magangmu yang dipakai mesin kelayakan
                    deterministik.
                  </p>
                </div>
              </div>
              <a
                href="#edit-profil"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-line bg-white px-4 font-body text-xs font-semibold text-navy transition-colors hover:border-line-strong hover:bg-cloud"
              >
                <Pencil className="size-3.5 text-action" aria-hidden="true" />
                Ubah data
              </a>
            </div>

            {/* 3 Activity & Readiness Tiles */}
            <div className="grid gap-3 sm:grid-cols-3">
              <Link
                href="/papan"
                className="group flex items-center gap-3 rounded-2xl border border-line bg-cloud/45 p-3.5 transition-colors hover:border-line-strong hover:bg-cloud"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-action shadow-card">
                  <LayoutGrid className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-head text-xl font-bold text-navy">
                    {stats?.activeApplications ?? 0}
                  </p>
                  <p className="truncate font-body text-xs text-ink-muted group-hover:text-navy">
                    Lamaran aktif
                  </p>
                </div>
              </Link>

              <div className="flex items-center gap-3 rounded-2xl border border-line bg-cloud/45 p-3.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-ok shadow-card">
                  <FileCheck2 className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-head text-xl font-bold text-navy">
                    {documents.length}
                    <span className="font-mono text-xs font-normal text-ink-muted">
                      /{DOCUMENT_OPTIONS.length}
                    </span>
                  </p>
                  <p className="truncate font-body text-xs text-ink-muted">
                    Dokumen siap
                  </p>
                </div>
              </div>

              <Link
                href="/latihan"
                className="group flex items-center gap-3 rounded-2xl border border-line bg-cloud/45 p-3.5 transition-colors hover:border-line-strong hover:bg-cloud"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-action shadow-card">
                  <Mic className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-head text-xl font-bold text-navy">
                    {stats?.practiceSessions ?? 0}
                  </p>
                  <p className="truncate font-body text-xs text-ink-muted group-hover:text-navy">
                    Sesi latihan
                  </p>
                </div>
              </Link>
            </div>

            {/* Academic, Skills, Interests & Experience Snapshot */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2 rounded-2xl border border-line bg-cloud/25 p-4">
                <p className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-ink-muted">
                  <GraduationCap
                    className="size-3.5 text-action"
                    aria-hidden="true"
                  />
                  Akademik & dokumen
                </p>
                <p className="font-head text-base font-semibold text-navy">
                  {programName.trim() || "Program studi belum diisi"}
                </p>
                <p className="font-body text-xs text-ink-muted">
                  {semester ? `Semester ${semester}` : "Semester belum diisi"}
                  {finalYear ? " · Tingkat akhir" : ""}
                  {gpa ? ` · IPK ${gpa} / 4,00` : ""}
                </p>
                {documents.length > 0 ? (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {documents.map((doc) => (
                      <span
                        key={doc}
                        className="rounded-pill border border-line bg-white px-2.5 py-0.5 font-body text-xs text-navy"
                      >
                        {docLabelMap.get(doc) ?? doc}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-col gap-2 rounded-2xl border border-line bg-cloud/25 p-4">
                <p className="font-mono text-xs font-medium text-ink-muted">
                  Keterampilan ({skillList.length}) & minat
                </p>
                {skillList.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {skillList.slice(0, 10).map((skill) => (
                      <span
                        key={skill}
                        className="rounded-pill bg-navy px-2.5 py-0.5 font-body text-xs font-medium text-white"
                      >
                        {skill}
                      </span>
                    ))}
                    {skillList.length > 10 ? (
                      <span className="rounded-pill bg-cloud px-2.5 py-0.5 font-mono text-xs text-ink-muted">
                        +{skillList.length - 10} lainnya
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <p className="font-body text-xs text-ink-muted">
                    Belum ada keterampilan. Unggah CV atau pilih di formulir
                    bawah.
                  </p>
                )}
                {interestList.length > 0 ? (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {interestList.map((interest) => (
                      <span
                        key={interest}
                        className="rounded-pill border border-line bg-white px-2.5 py-0.5 font-body text-xs text-ink-muted"
                      >
                        {interest}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            {experiences.length > 0 ? (
              <div className="flex flex-col gap-2.5 border-t border-line pt-4">
                <p className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-ink-muted">
                  <Briefcase
                    className="size-3.5 text-action"
                    aria-hidden="true"
                  />
                  Pengalaman & proyek ({experiences.length})
                </p>
                <ol className="flex flex-col gap-2">
                  {experiences.map((exp, idx) => (
                    <li
                      key={`${exp.title}-${idx}`}
                      className="rounded-xl border border-line bg-cloud/25 px-3.5 py-2.5"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-body text-sm font-semibold text-navy">
                          {exp.title}
                          {exp.organization ? (
                            <span className="font-normal text-ink-muted">
                              {" "}
                              · {exp.organization}
                            </span>
                          ) : null}
                        </p>
                        {exp.period ? (
                          <span className="font-mono text-xs text-ink-muted">
                            {exp.period}
                          </span>
                        ) : null}
                      </div>
                      {exp.highlight ? (
                        <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
                          {exp.highlight}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </section>

          {/* 02. Edit Profile & CV PDF Auto-fill */}
          <div id="edit-profil" className="flex scroll-mt-28 flex-col gap-5">
            <CvImportCard onApply={applyParsedCv} />

            <form
              onSubmit={saveProfile}
              className="flex flex-col gap-5 rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6"
              noValidate
            >
              <div className="flex items-start gap-3 border-b border-line pb-4">
                <span className="mt-0.5 inline-flex h-7 w-9 shrink-0 items-center justify-center rounded-pill border border-line bg-cloud font-mono text-xs font-medium text-action">
                  02
                </span>
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-head text-lg font-bold tracking-tight text-navy">
                    {copy.profile.heading}
                  </h2>
                  <p className="font-body text-xs text-ink-muted sm:text-sm">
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
                    list="akun-major-suggestions"
                    value={programName}
                    onChange={(event) => setProgramName(event.target.value)}
                    maxLength={120}
                    className="min-h-11 w-full rounded-xl border border-line bg-cloud/25 px-3.5 font-body text-base text-ink transition-colors focus:border-action focus:bg-white"
                  />
                  <datalist id="akun-major-suggestions">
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
                    {copy.profile.semesterLabel}
                  </label>
                  <select
                    id="semester"
                    value={semester}
                    onChange={(event) => setSemester(event.target.value)}
                    className="min-h-11 w-full rounded-xl border border-line bg-cloud/25 px-3.5 font-body text-base text-ink transition-colors focus:border-action focus:bg-white"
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
                    className="min-h-11 w-full rounded-xl border border-line bg-cloud/25 px-3.5 font-body text-base text-ink transition-colors focus:border-action focus:bg-white"
                  />
                  <p className="font-body text-xs text-ink-muted">
                    Skala 0,00–4,00. Dipakai hanya untuk cek kelayakan IPK
                    secara lokal; tidak pernah dikirim ke AI.
                  </p>
                </div>

                <div className="flex flex-col justify-center gap-1.5">
                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-white px-3.5 font-body text-sm text-ink transition-colors hover:border-line-strong has-checked:border-action has-checked:bg-cloud">
                    <input
                      id="final-year"
                      type="checkbox"
                      checked={finalYear}
                      onChange={(event) => setFinalYear(event.target.checked)}
                      className="size-4 accent-action"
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
                  className="min-h-11 w-full rounded-xl border border-line bg-cloud/25 px-3.5 font-body text-base text-ink transition-colors focus:border-action focus:bg-white"
                />
                <p className="font-body text-xs text-ink-muted">
                  Pisahkan dengan koma (maksimal 10). Membantu skor kecocokan
                  bidang lowongan.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="skills"
                  className="font-body text-sm font-medium text-ink"
                >
                  {copy.profile.skillsLabel}
                </label>
                <SkillPicker
                  id="skills"
                  skills={skillList}
                  onChange={(next) => setSkillsText(next.join(", "))}
                />
              </div>

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 font-body text-sm font-medium text-ink">
                  {copy.profile.documentsLabel}
                </legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {DOCUMENT_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-white px-3.5 font-body text-sm text-ink transition-colors hover:border-line-strong has-checked:border-action has-checked:bg-cloud"
                    >
                      <input
                        type="checkbox"
                        checked={documents.includes(option.value)}
                        onChange={() =>
                          setDocuments(toggleValue(documents, option.value))
                        }
                        className="size-4 accent-action"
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
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-action px-6 font-body text-sm font-semibold text-white shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:bg-action-hover active:translate-y-0 disabled:opacity-60"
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
          </div>

          {/* 03. Security (Password) & Privacy Consents */}
          <div
            id="keamanan-privasi"
            className="flex scroll-mt-28 flex-col gap-5"
          >
            {/* Account Security & Password Management */}
            <form
              onSubmit={updatePassword}
              className="flex flex-col gap-4 rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6"
              noValidate
            >
              <div className="flex items-start gap-3 border-b border-line pb-4">
                <span className="mt-0.5 inline-flex h-7 w-9 shrink-0 items-center justify-center rounded-pill border border-line bg-cloud font-mono text-xs font-medium text-action">
                  03
                </span>
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-head text-lg font-bold tracking-tight text-navy">
                    Keamanan & kata sandi
                  </h2>
                  <p className="font-body text-xs text-ink-muted sm:text-sm">
                    Atur atau ganti kata sandi akunmu agar bisa masuk instan
                    tanpa menunggu tautan email.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="new-password"
                    className="font-body text-sm font-medium text-ink"
                  >
                    Kata sandi baru
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="new-password"
                      type={showNewPass ? "text" : "password"}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder="Minimal 8 karakter"
                      className="min-h-11 w-full rounded-xl border border-line bg-cloud/25 pr-11 pl-10 font-body text-base text-ink transition-colors focus:border-action focus:bg-white"
                    />
                    <button
                      type="button"
                      aria-label={
                        showNewPass
                          ? "Sembunyikan kata sandi baru"
                          : "Tampilkan kata sandi baru"
                      }
                      onClick={() => setShowNewPass((v) => !v)}
                      className="absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-pill text-ink-muted hover:text-navy"
                    >
                      {showNewPass ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="confirm-new-password"
                    className="font-body text-sm font-medium text-ink"
                  >
                    Ulangi kata sandi baru
                  </label>
                  <div className="relative">
                    <KeyRound
                      className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="confirm-new-password"
                      type={showNewPass ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      placeholder="Ketik ulang kata sandi"
                      className="min-h-11 w-full rounded-xl border border-line bg-cloud/25 pr-3.5 pl-10 font-body text-base text-ink transition-colors focus:border-action focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {passwordError ? (
                <p
                  role="alert"
                  className="font-body text-xs font-medium text-danger"
                >
                  {passwordError}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={savingPassword || !newPassword}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-line-strong bg-white px-5 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud disabled:opacity-60"
                >
                  <KeyRound className="size-4 text-action" aria-hidden="true" />
                  {savingPassword ? "Menyimpan…" : "Perbarui kata sandi"}
                </button>
                {passwordNotice ? (
                  <p
                    role="status"
                    className="font-body text-xs font-medium text-ok"
                  >
                    {passwordNotice}
                  </p>
                ) : null}
              </div>
            </form>

            {/* Privacy Consent Switches */}
            <section className="flex flex-col gap-4 rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-4">
                <div className="flex items-start gap-2.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-cloud text-action">
                    <ShieldCheck className="size-4" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <h2 className="font-head text-lg font-bold tracking-tight text-navy">
                      {copy.consents.heading}
                    </h2>
                    <p className="font-body text-xs text-ink-muted sm:text-sm">
                      {copy.consents.hint}
                    </p>
                  </div>
                </div>
                <Link
                  href="/privasi"
                  className="inline-flex min-h-11 items-center gap-1 rounded-pill px-3 font-body text-xs font-semibold text-action hover:bg-cloud"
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
        </div>

        {/* Sticky Sidebar: Checklist + DataFlow + Export/Delete */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-head text-base font-bold text-navy">
                Checklist kesiapan profil
              </h2>
              <span className="rounded-pill bg-cloud px-2.5 py-0.5 font-mono text-xs font-semibold text-action">
                {completenessPct}%
              </span>
            </div>
            <ul className="flex flex-col gap-2">
              {completenessItems.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center justify-between gap-2 font-body text-xs"
                >
                  <span
                    className={cn(
                      "inline-flex items-center gap-2",
                      item.done ? "text-navy font-medium" : "text-ink-muted",
                    )}
                  >
                    {item.done ? (
                      <CheckCircle2
                        className="size-4 shrink-0 text-ok"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className="size-4 shrink-0 text-line-strong"
                        aria-hidden="true"
                      />
                    )}
                    {item.label}
                  </span>
                  {!item.done ? (
                    <a
                      href="#edit-profil"
                      className="font-semibold text-action hover:underline"
                    >
                      Isi
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>

          <DataFlowNote />

          <section className="flex flex-col gap-2.5 rounded-[24px] border border-line bg-white p-5 shadow-card">
            <h2 className="font-head text-base font-bold text-navy">
              Panduan ruang kerja
            </h2>
            <p className="font-body text-xs leading-relaxed text-ink-muted">
              Butuh melihat ulang alur fitur dari awal? Jalankan tur panduan
              singkat 4 langkah di Beranda.
            </p>
            <button
              type="button"
              data-testid="akun-replay-tour-btn"
              onClick={() => {
                setPendingTourStart();
                triggerRouteTransition();
                router.push("/beranda");
              }}
              className="mt-1 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-pill border border-line-strong bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
            >
              <HelpCircle className="size-4 text-action" aria-hidden="true" />
              Ulangi tur panduan
            </button>
          </section>

          <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-card">
            <h2 className="font-head text-base font-bold text-navy">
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
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-pill border border-line-strong bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud disabled:opacity-70"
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
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-pill border border-danger bg-white px-4 font-body text-sm font-semibold text-danger transition-colors hover:bg-danger-bg disabled:opacity-70"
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
                className="min-h-11 w-full rounded-xl border border-line bg-white px-3.5 font-body text-base text-ink"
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
                className="flex min-h-11 items-center rounded-pill border border-line px-4 font-body text-sm font-semibold text-ink disabled:opacity-70"
              >
                {copy.danger.deleteCancel}
              </button>
              <button
                type="submit"
                disabled={
                  deleting || deleteWord.trim() !== copy.danger.deleteWord
                }
                aria-busy={deleting}
                className="flex min-h-11 items-center rounded-pill bg-danger px-5 font-body text-sm font-semibold text-white disabled:opacity-50"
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

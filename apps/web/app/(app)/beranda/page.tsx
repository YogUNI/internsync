import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Compass,
  FileSearch,
  FolderKanban,
  Mic,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import {
  filterUrgentApplications,
  urgentCountdownLabel,
  type UrgentApplication,
} from "@/lib/applications/urgent";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

import { BerandaSkeleton } from "./_components/beranda-skeleton";
import {
  BerandaSummary,
  computeProfileCompletionPct,
  type ProfileSummary,
  type RecentApplication,
} from "./_components/beranda-summary";

type AppRow = {
  id: string;
  status: string;
  deadline: string | null;
  posting_id: string;
  postings: {
    title: string;
    company: string | null;
    deadline: string | null;
  } | null;
};

function greetingNameFromUser(
  fullName: unknown,
  email: string | null | undefined,
): string | null {
  if (typeof fullName === "string" && fullName.trim()) {
    return fullName.trim().split(/\s+/)[0];
  }
  if (typeof email === "string" && email.includes("@")) {
    const raw = email.split("@")[0].replace(/[._-]+/g, " ").trim();
    const first = raw.split(/\s+/)[0];
    if (first) {
      return first.charAt(0).toUpperCase() + first.slice(1);
    }
  }
  return null;
}

const SUPPORTING_SHORTCUTS = [
  {
    href: "/latihan",
    title: "Ruang Latihan 3D",
    description:
      "Latihan wawancara magang atau presentasi studi kasus bersama penguji virtual 3D.",
    cta: "Mulai latihan",
    Icon: Mic,
    badge: null,
  },
  {
    href: "/lowongan",
    title: "Eksplor Magang",
    description:
      "Temukan info lowongan magang nyata yang otomatis dicocokkan dengan profilmu.",
    cta: "Lihat pratinjau",
    Icon: Compass,
    badge: "Segera aktif",
  },
  {
    href: "/portofolio",
    title: "Buat Portofolio",
    description:
      "Susun halaman portofolio publik INTERNSYNC dan berkas PDF rapi dari profil & CV-mu.",
    cta: "Lihat pratinjau",
    Icon: FolderKanban,
    badge: "Segera aktif",
  },
] as const;

async function BerandaContent() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profile: ProfileSummary | null = null;
  let recent: RecentApplication[] = [];
  let urgent: UrgentApplication[] = [];
  let activeCount = 0;
  let practiceCount = 0;

  if (user) {
    const [profileRes, appsRes, practiceRes] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "program_name, semester, final_year, gpa, skills, documents_owned, experiences",
        )
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("applications")
        .select(
          "id, status, deadline, posting_id, postings(title, company, deadline)",
        )
        .neq("status", "withdrawn")
        .order("updated_at", { ascending: false })
        .limit(20),
      supabase
        .from("practice_sessions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id),
    ]);

    if (profileRes.data) {
      profile = {
        programName: profileRes.data.program_name ?? null,
        semester: profileRes.data.semester ?? null,
        finalYear: Boolean(profileRes.data.final_year),
        gpa:
          typeof profileRes.data.gpa === "number"
            ? profileRes.data.gpa
            : profileRes.data.gpa !== null && profileRes.data.gpa !== undefined
              ? Number(profileRes.data.gpa)
              : null,
        skillsCount: profileRes.data.skills?.length ?? 0,
        documentsCount: profileRes.data.documents_owned?.length ?? 0,
        experiencesCount: Array.isArray(profileRes.data.experiences)
          ? profileRes.data.experiences.length
          : 0,
      };
    }

    const rows = (appsRes.data ?? []) as unknown as AppRow[];
    const mapped: RecentApplication[] = rows.map((row) => ({
      id: row.id,
      postingId: row.posting_id,
      title: row.postings?.title ?? "Lowongan",
      company: row.postings?.company ?? null,
      status: row.status,
      deadline: row.deadline ?? row.postings?.deadline ?? null,
    }));
    activeCount = mapped.length;
    recent = mapped.slice(0, 4);
    urgent = filterUrgentApplications(mapped);
    practiceCount = practiceRes.count ?? 0;
  }

  const firstName = greetingNameFromUser(
    user?.user_metadata?.full_name,
    user?.email,
  );
  const completionPct = computeProfileCompletionPct(profile);

  const hasProfile = Boolean(
    profile && (profile.programName || profile.semester || profile.skillsCount > 0),
  );
  const onboardingSteps = [
    {
      id: "profile",
      done: hasProfile,
      title: "Lengkapi profil atau unggah CV",
      cta: "Atur profil",
      href: hasProfile ? "/akun#edit-profil" : "/mulai",
    },
    {
      id: "bedah",
      done: activeCount > 0,
      title: "Bedah 1 lowongan magang",
      cta: "Bedah sekarang",
      href: "/bedah",
    },
    {
      id: "latihan",
      done: practiceCount > 0,
      title: "Coba 1 sesi Ruang Latihan 3D",
      cta: "Mulai latihan",
      href: "/latihan",
    },
  ];
  const completedStepsCount = onboardingSteps.filter((s) => s.done).length;

  return (
    <section className="flex flex-col gap-6 pb-8">
      {/* Calm Editorial Welcome Strip with Real Numbers Only */}
      <header className="flex flex-col justify-between gap-5 rounded-[24px] border border-line bg-white p-6 sm:p-7 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="font-head text-2xl font-bold tracking-tight text-navy sm:text-3xl">
            {firstName ? `Halo, ${firstName}` : "Selamat datang di INTERNSYNC"}
          </h1>
          <p className="max-w-xl font-body text-sm leading-relaxed text-ink-muted">
            {user
              ? "Pilih langkah persiapan magang yang ingin kamu kerjakan hari ini."
              : "Bedah syarat lowongan magang dengan kutipan bukti, lalu cek kelayakanmu secara transparan."}
          </p>
        </div>

        {user ? (
          <dl className="grid shrink-0 grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-xl border border-line bg-cloud/45 px-3.5 py-2.5">
              <dt className="font-mono text-xs text-ink-muted">Profil</dt>
              <dd className="mt-0.5 font-head text-lg font-bold text-navy">
                {completionPct}%
              </dd>
            </div>
            <div className="rounded-xl border border-line bg-cloud/45 px-3.5 py-2.5">
              <dt className="font-mono text-xs text-ink-muted">Lamaran</dt>
              <dd className="mt-0.5 font-head text-lg font-bold text-navy">
                {activeCount}
              </dd>
            </div>
            <div className="rounded-xl border border-line bg-cloud/45 px-3.5 py-2.5">
              <dt className="font-mono text-xs text-ink-muted">Latihan</dt>
              <dd className="mt-0.5 font-head text-lg font-bold text-navy">
                {practiceCount}
              </dd>
            </div>
          </dl>
        ) : (
          <Link
            href="/masuk"
            className="inline-flex min-h-11 w-fit shrink-0 items-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
          >
            Masuk ke akun
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </header>

      {/* Urgent Deadline Alert (shown only when real deadlines <= 3 days exist) */}
      {urgent.length > 0 ? (
        <div
          data-testid="beranda-urgent-strip"
          className="flex flex-col gap-3 rounded-[20px] border border-warn/35 bg-warn-bg/65 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-pill bg-warn text-white">
              <AlertTriangle className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-head text-sm font-bold text-navy">
                Perlu perhatian: {urgent.length} lamaran tenggat ≤ 3 hari
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {urgent.slice(0, 3).map((item) => (
                  <Link
                    key={item.id}
                    href={`/peta/${item.postingId}`}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-warn/30 bg-white px-3 font-body text-xs font-semibold text-navy transition-colors hover:border-warn hover:bg-cloud"
                  >
                    <span className="max-w-[180px] truncate">{item.title}</span>
                    <span className="font-mono text-warn">
                      · {urgentCountdownLabel(item.daysLeft)}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          <Link
            href="/papan"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 self-start rounded-pill bg-navy px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-navy-2 sm:self-center"
          >
            Lihat papan
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      {/* Progressive Quick-Start Checklist for signed-in students */}
      {user && completedStepsCount < onboardingSteps.length ? (
        <section
          aria-label="Langkah awal persiapan"
          data-testid="beranda-quickstart-checklist"
          className="rounded-[20px] border border-line bg-white p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-head text-base font-bold text-navy">
                Langkah awal untuk mulai
              </h2>
              <p className="mt-0.5 font-body text-xs text-ink-muted">
                Selesaikan tiga langkah singkat ini agar semua fitur bekerja
                optimal untukmu.
              </p>
            </div>
            <span className="rounded-pill bg-cloud px-3 py-1 font-mono text-xs font-semibold text-navy">
              {completedStepsCount} / {onboardingSteps.length} selesai
            </span>
          </div>

          <ol className="mt-4 grid gap-3 md:grid-cols-3">
            {onboardingSteps.map((step, idx) => (
              <li
                key={step.id}
                className={cn(
                  "flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors",
                  step.done
                    ? "border-ok/25 bg-ok-bg/35"
                    : "border-line bg-cloud/30",
                )}
              >
                <div className="flex items-start gap-2.5">
                  {step.done ? (
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-ok"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="mt-0.5 size-4 shrink-0 text-ink-muted"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-ink-muted">
                      Langkah {idx + 1}
                    </p>
                    <p
                      className={cn(
                        "mt-0.5 font-head text-sm font-semibold",
                        step.done ? "text-ok" : "text-navy",
                      )}
                    >
                      {step.title}
                    </p>
                  </div>
                </div>
                {!step.done ? (
                  <Link
                    href={step.href}
                    className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-pill border border-line bg-white px-3.5 font-body text-xs font-semibold text-action transition-colors hover:border-action hover:bg-cloud"
                  >
                    {step.cta}
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <span className="font-mono text-xs font-semibold text-ok">
                    Sudah selesai
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* Primary Focal Feature + 3 Supporting Shortcuts (deliberate hierarchy, anti copy-paste cards) */}
      <section
        aria-label="Pintasan fitur utama"
        data-tour-target="quick-actions"
        className="flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-head text-base font-bold text-navy">
            Mau mulai dari mana hari ini?
          </h2>
          <p className="font-body text-xs text-ink-muted">
            Pilih langsung fitur yang kamu butuhkan
          </p>
        </div>

        {/* Flagship Primary Action Card (Deep Navy anchor) */}
        <div className="flex flex-col justify-between gap-5 rounded-[24px] bg-navy p-6 text-white sm:p-7 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex size-10 items-center justify-center rounded-xl bg-navy-2 text-sky">
                <FileSearch className="size-5" strokeWidth={1.85} aria-hidden="true" />
              </span>
              <h3 className="font-head text-lg font-bold text-white sm:text-xl">
                Bedah Lowongan Magang
              </h3>
            </div>
            <p className="max-w-2xl font-body text-sm leading-relaxed text-cloud/90">
              Tempel teks, tautan publik, atau foto poster lowongan. Sistem
              membacakan 17 bidang syarat dengan kutipan bukti asli lalu
              menghitung kecocokan profilmu secara deterministik.
            </p>
          </div>
          <Link
            href="/bedah"
            className="inline-flex min-h-11 w-fit shrink-0 items-center gap-2 rounded-pill bg-sky px-5 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
          >
            Mulai bedah lowongan
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        {/* 3 Calm Supporting Shortcuts */}
        <div className="grid gap-4 md:grid-cols-3">
          {SUPPORTING_SHORTCUTS.map(({ href, title, description, cta, Icon, badge }) => (
            <Link
              key={href}
              href={href}
              className="group flex flex-col justify-between gap-4 rounded-[20px] border border-line bg-white p-5 transition-colors hover:border-action/50"
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-cloud text-action">
                    <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  {badge ? (
                    <span className="rounded-pill bg-cloud px-2.5 py-0.5 font-mono text-xs text-ink-muted">
                      {badge}
                    </span>
                  ) : null}
                </div>
                <div>
                  <h3 className="font-head text-base font-bold text-navy group-hover:text-action">
                    {title}
                  </h3>
                  <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
                    {description}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 font-body text-xs font-semibold text-action">
                {cta}
                <ArrowRight
                  className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none"
                  aria-hidden="true"
                />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Bottom 2-Column Workspace Summary */}
      <BerandaSummary
        email={user?.email ?? null}
        profile={profile}
        recent={recent}
        activeCount={activeCount}
      />
    </section>
  );
}

export default function BerandaPage() {
  return (
    <Suspense fallback={<BerandaSkeleton />}>
      <BerandaContent />
    </Suspense>
  );
}

import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Circle,
  Compass,
  FileSearch,
  FolderKanban,
  LayoutGrid,
  Mic,
  UserCheck,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { Mascot } from "@/components/brand/mascot";
import { formatIndonesianDate } from "@/lib/api/fields";
import { statusLabel } from "@/lib/applications/status";
import {
  filterUrgentApplications,
  urgentCountdownLabel,
  type UrgentApplication,
} from "@/lib/applications/urgent";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

import {
  AnnouncementBanner,
  type PublicAnnouncement,
} from "./_components/announcement-banner";
import { BerandaGreeting } from "./_components/beranda-greeting";
import { BerandaRecommendations } from "./_components/beranda-recommendations";
import { BerandaSkeleton } from "./_components/beranda-skeleton";
import {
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

function indonesianTimeMeta(now: Date): { timeGreeting: string; dateLabel: string } {
  const hourStr = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(now);
  const hour = Number(hourStr);

  let timeGreeting = "Selamat malam";
  if (hour >= 4 && hour < 11) timeGreeting = "Selamat pagi";
  else if (hour >= 11 && hour < 15) timeGreeting = "Selamat siang";
  else if (hour >= 15 && hour < 18) timeGreeting = "Selamat sore";

  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(now);

  return { timeGreeting, dateLabel };
}

const QUICK_DOCK_ITEMS = [
  {
    code: "01",
    href: "/bedah",
    title: "Bedah Lowongan",
    description: "Tempel teks, link, atau poster loker untuk baca 17 syarat.",
    Icon: FileSearch,
    featured: true,
  },
  {
    code: "02",
    href: "/lowongan",
    title: "Eksplor Magang",
    description: "Cari peluang magang nyata yang otomatis dicocokkan profilmu.",
    Icon: Compass,
    featured: false,
  },
  {
    code: "03",
    href: "/portofolio",
    title: "Auto-Portofolio",
    description: "Susun web portofolio studio otomatis dari profil dan CV-mu.",
    Icon: FolderKanban,
    featured: false,
  },
  {
    code: "04",
    href: "/latihan",
    title: "Ruang Latihan 3D",
    description: "Simulasi wawancara magang & studi kasus bareng penguji 3D.",
    Icon: Mic,
    featured: false,
  },
] as const;

function ProfileProgressRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex size-16 shrink-0 items-center justify-center">
      <svg
        width={64}
        height={64}
        viewBox="0 0 60 60"
        className="size-16 -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          className="text-cloud"
        />
        <circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={cn(
            "transition-all duration-500 motion-reduce:transition-none",
            clamped >= 80 ? "text-ok" : "text-action",
          )}
        />
      </svg>
      <span className="absolute font-head text-xs font-bold text-navy">
        {clamped}%
      </span>
    </div>
  );
}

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
  let announcements: PublicAnnouncement[] = [];

  try {
    const annRes = await supabase
      .from("site_announcements")
      .select("id, title, body, tone, cta_label, cta_href")
      .order("starts_at", { ascending: false })
      .limit(2);
    if (annRes.data) {
      announcements = annRes.data;
    }
  } catch {
    announcements = [];
  }

  if (user) {
    const [profileRes, appsRes, practiceRes] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "display_name, program_name, semester, final_year, gpa, skills, documents_owned, experiences",
        )
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("applications")
        .select(
          "id, status, deadline, posting_id, postings(title, company, deadline)",
          { count: "exact" },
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
    activeCount = appsRes.count ?? mapped.length;
    recent = mapped.slice(0, 4);
    urgent = filterUrgentApplications(mapped);
    practiceCount = practiceRes.count ?? 0;
  }

  const firstName = greetingNameFromUser(
    user?.user_metadata?.full_name,
    user?.email,
  );
  const { timeGreeting, dateLabel } = indonesianTimeMeta(new Date());
  const completionPct = computeProfileCompletionPct(profile);

  const hasProfile = Boolean(
    profile &&
      (profile.programName ||
        profile.semester ||
        profile.skillsCount > 0 ||
        profile.documentsCount > 0),
  );
  const onboardingSteps = [
    {
      id: "profile",
      done: hasProfile,
      title: "Lengkapi profil atau unggah CV",
      detail: "Dasar pencocokan syarat & rekomendasi magang.",
      cta: "Atur profil",
      href: hasProfile ? "/akun#edit-profil" : "/mulai",
    },
    {
      id: "bedah",
      done: activeCount > 0,
      title: "Bedah 1 lowongan magang",
      detail: "Baca 17 syarat dengan kutipan asli dan cek kelayakan.",
      cta: "Bedah loker",
      href: "/bedah",
    },
    {
      id: "latihan",
      done: practiceCount > 0,
      title: "Coba 1 sesi Ruang Latihan 3D",
      detail: "Latih struktur STAR & tempo bicara sebelum wawancara.",
      cta: "Mulai latihan",
      href: "/latihan",
    },
  ];
  const completedStepsCount = onboardingSteps.filter((s) => s.done).length;
  const allStepsDone = completedStepsCount === onboardingSteps.length;

  return (
    <section className="flex flex-col gap-6 pb-16">
      <AnnouncementBanner items={announcements} />

      {/* 1. Open Editorial Greeting Header (No heavy dark shape box, smooth one-shot typewriter) */}
      <BerandaGreeting
        timeGreeting={timeGreeting}
        dateLabel={dateLabel}
        firstName={firstName}
        isSignedIn={Boolean(user)}
        completionPct={completionPct}
        activeCount={activeCount}
        practiceCount={practiceCount}
      />

      {/* Urgent Deadline Alert (only when real deadlines <= 3 days exist) */}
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

      {/* 2. Compact 4-Column Quick Launch Dock (1 clean row on desktop -> brings recommendations above fold) */}
      <section
        aria-label="Pintasan fitur utama"
        data-tour-target="quick-actions"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {QUICK_DOCK_ITEMS.map(({ code, href, title, description, Icon, featured }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "group flex flex-col justify-between gap-3 rounded-[18px] border p-4 transition-all duration-150",
              featured
                ? "border-action/35 bg-cloud/55 hover:border-action hover:bg-cloud/85"
                : "border-line bg-white hover:border-line-strong hover:bg-cloud/25",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-[12px] transition-colors",
                    featured
                      ? "bg-navy text-sky"
                      : "bg-cloud text-action group-hover:bg-navy group-hover:text-sky",
                  )}
                >
                  <Icon className="size-4" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <span className="font-mono text-[11px] text-ink-muted">{code}</span>
              </div>
              <ArrowUpRight
                className="size-4 text-ink-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-action motion-reduce:transform-none"
                aria-hidden="true"
              />
            </div>

            <div>
              <h2 className="font-head text-sm font-bold text-navy group-hover:text-action">
                {title}
              </h2>
              <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
                {description}
              </p>
            </div>
          </Link>
        ))}
      </section>

      {/* 3. Balanced 2-Column Workspace Grid (Left: Opportunities + Applications | Right: Profile + Steps) */}
      <div className="grid items-start gap-6 lg:grid-cols-[1.45fr_1fr]">
        {/* LEFT COLUMN: Actionable Opportunities & Recent Applications */}
        <div className="flex min-w-0 flex-col gap-5">
          {/* 3 Profile-Matched Internship Recommendations */}
          <BerandaRecommendations />

          {/* Recent Applications Card */}
          <section
            aria-label="Lamaran terakhir"
            className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <LayoutGrid
                  className="size-4 shrink-0 text-action"
                  aria-hidden="true"
                />
                <h2 className="font-head text-base font-bold text-navy">
                  Lamaran terakhir
                </h2>
              </div>
              {user ? (
                <Link
                  href="/papan"
                  className="inline-flex min-h-11 items-center gap-1 rounded-pill px-3 font-body text-xs font-semibold text-action transition-colors hover:bg-cloud"
                >
                  Buka papan ({activeCount})
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            {!user ? (
              <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-line-strong bg-cloud/35 p-4 sm:flex-row sm:items-center">
                <p className="font-body text-xs leading-relaxed text-ink-muted">
                  Masuk dengan akun mahasiswa untuk menyimpan hasil bedah
                  lowongan ke Papan Lamaran dan menyalakan pengingat tenggat.
                </p>
                <Link
                  href="/masuk"
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-pill bg-action px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover"
                >
                  Masuk sekarang
                </Link>
              </div>
            ) : recent.length === 0 ? (
              <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-dashed border-line-strong bg-cloud/35 p-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <Mascot
                    pose="curious"
                    alt="Maskot INTERNSYNC menunggu lamaran pertama"
                    size={52}
                    className="w-11 shrink-0"
                  />
                  <p className="font-body text-xs leading-relaxed text-ink-muted">
                    Belum ada lamaran tersimpan. Bedah satu lowongan magang
                    pertamamu untuk mulai memantau progres di sini.
                  </p>
                </div>
                <Link
                  href="/bedah"
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-pill bg-action px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover"
                >
                  <FileSearch className="size-3.5" aria-hidden="true" />
                  Bedah sekarang
                </Link>
              </div>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {recent.map((item) => (
                  <li key={item.id} className="py-2 first:pt-0 last:pb-0">
                    <Link
                      href={`/peta/${item.postingId}`}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-cloud/55"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-head text-sm font-semibold text-navy">
                          {item.title}
                        </p>
                        <p className="truncate font-body text-xs text-ink-muted">
                          {item.company ?? "Organisasi tidak disebutkan"}
                          {item.deadline
                            ? ` · ${formatIndonesianDate(item.deadline)}`
                            : ""}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-pill bg-cloud px-2.5 py-1 font-body text-xs font-semibold text-navy">
                        {statusLabel(item.status)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* RIGHT COMPANION COLUMN: Profile Readiness Card (with Ring) + Adaptive Checklist */}
        <aside className="flex min-w-0 flex-col gap-5">
          <section
            aria-label="Ringkasan profil kelayakan"
            className="flex flex-col gap-4 rounded-[20px] border border-line bg-white p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {user ? (
                  <ProfileProgressRing pct={completionPct} />
                ) : (
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-cloud text-action">
                    <UserPlus className="size-5" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {hasProfile ? (
                      <UserCheck
                        className="size-4 shrink-0 text-ok"
                        aria-hidden="true"
                      />
                    ) : null}
                    <h2 className="font-head text-base font-bold text-navy">
                      Profil kelayakan
                    </h2>
                  </div>
                  <p className="mt-0.5 font-body text-xs text-ink-muted">
                    {!user
                      ? "Dasar pencocokan syarat magang"
                      : completionPct >= 80
                        ? "Siap untuk pencocokan akurat"
                        : "Lengkapi agar skor kecocokan tepat"}
                  </p>
                </div>
              </div>

              {user ? (
                <Link
                  href={hasProfile ? "/akun#edit-profil" : "/mulai"}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-pill border border-line px-3.5 font-body text-xs font-semibold text-action transition-colors hover:border-action hover:bg-cloud/50"
                >
                  {hasProfile ? "Ubah" : "Lengkapi"}
                </Link>
              ) : null}
            </div>

            {hasProfile && profile ? (
              <div className="flex flex-wrap gap-2 border-t border-line pt-3.5">
                {profile.programName ? (
                  <span className="rounded-pill border border-line bg-cloud px-3 py-1 font-body text-xs font-medium text-navy">
                    {profile.programName}
                  </span>
                ) : null}
                {profile.semester ? (
                  <span className="inline-flex items-center gap-1 rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
                    <Calendar className="size-3" aria-hidden="true" />
                    Semester {profile.semester}
                  </span>
                ) : null}
                {profile.finalYear ? (
                  <span className="rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
                    Tingkat akhir
                  </span>
                ) : null}
                {typeof profile.gpa === "number" && !Number.isNaN(profile.gpa) ? (
                  <span className="rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
                    IPK {profile.gpa.toFixed(2).replace(".", ",")}
                  </span>
                ) : null}
                <span className="rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
                  {profile.skillsCount} keterampilan
                </span>
                <span className="rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
                  {profile.documentsCount} dokumen
                </span>
                {profile.experiencesCount && profile.experiencesCount > 0 ? (
                  <span className="rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
                    {profile.experiencesCount} pengalaman
                  </span>
                ) : null}
              </div>
            ) : (
              <p className="border-t border-line pt-3.5 font-body text-xs leading-relaxed text-ink-muted">
                {user
                  ? "Profilmu masih kosong. Isi program studi, semester, keterampilan, dan dokumen agar pemeriksaan kelayakan berjalan tepat."
                  : "Masuk dan lengkapi profilmu untuk mengaktifkan pemeriksaan kelayakan otomatis serta rekomendasi magang personal."}
              </p>
            )}
          </section>

          {user ? (
            allStepsDone ? (
              <section
                aria-label="Langkah awal persiapan"
                data-testid="beranda-quickstart-checklist"
                className="flex items-center justify-between gap-3 rounded-[18px] border border-ok/30 bg-ok-bg/40 px-4 py-3.5"
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="size-4 shrink-0 text-ok" aria-hidden="true" />
                  <p className="font-body text-xs font-semibold text-navy">
                    Semua langkah awal persiapan sudah tuntas.
                  </p>
                </div>
                <span className="rounded-pill bg-white px-2.5 py-0.5 font-mono text-xs font-semibold text-ok">
                  3/3
                </span>
              </section>
            ) : (
              <section
                aria-label="Langkah awal persiapan"
                data-testid="beranda-quickstart-checklist"
                className="flex flex-col gap-3.5 rounded-[20px] border border-line bg-white p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-head text-base font-bold text-navy">
                      Langkah awal
                    </h2>
                    <p className="mt-0.5 font-body text-xs text-ink-muted">
                      Ikuti urutan singkat ini untuk mulai.
                    </p>
                  </div>
                  <span className="rounded-pill bg-cloud px-2.5 py-1 font-mono text-xs font-semibold text-navy">
                    {completedStepsCount}/{onboardingSteps.length}
                  </span>
                </div>

                <div
                  aria-hidden="true"
                  className="h-1.5 w-full overflow-hidden rounded-pill bg-cloud"
                >
                  <div
                    className="h-full rounded-pill bg-action transition-all duration-300"
                    style={{
                      width: `${Math.round((completedStepsCount / onboardingSteps.length) * 100)}%`,
                    }}
                  />
                </div>

                <ol className="flex flex-col gap-2">
                  {onboardingSteps.map((step) => (
                    <li
                      key={step.id}
                      className={cn(
                        "flex items-start justify-between gap-3 rounded-xl border p-3 transition-colors",
                        step.done
                          ? "border-ok/25 bg-ok-bg/30"
                          : "border-line bg-cloud/25",
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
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
                          <p
                            className={cn(
                              "font-head text-xs font-semibold",
                              step.done ? "text-ok" : "text-navy",
                            )}
                          >
                            {step.title}
                          </p>
                          <p className="mt-0.5 font-body text-xs leading-relaxed text-ink-muted">
                            {step.detail}
                          </p>
                        </div>
                      </div>

                      {!step.done ? (
                        <Link
                          href={step.href}
                          className="inline-flex min-h-11 shrink-0 items-center rounded-pill border border-line bg-white px-3 font-body text-xs font-semibold text-action transition-colors hover:border-action hover:bg-cloud"
                        >
                          {step.cta}
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </section>
            )
          ) : null}
        </aside>
      </div>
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

import { FileText, LayoutGrid, UserCog } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { S0Workbench } from "@/app/_components/s0-workbench";
import { Mascot } from "@/components/brand/mascot";
import { createClient } from "@/lib/supabase/server";

import { BerandaSkeleton } from "./_components/beranda-skeleton";
import {
  BerandaSummary,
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

async function BerandaContent() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profile: ProfileSummary | null = null;
  let recent: RecentApplication[] = [];
  let activeCount = 0;

  if (user) {
    const [profileRes, appsRes] = await Promise.all([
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
    activeCount = rows.length;
    recent = rows.slice(0, 4).map((row) => ({
      id: row.id,
      postingId: row.posting_id,
      title: row.postings?.title ?? "Lowongan",
      company: row.postings?.company ?? null,
      status: row.status,
      deadline: row.deadline ?? row.postings?.deadline ?? null,
    }));
  }

  return (
    <section className="flex flex-col gap-6 pb-10">
      <header className="relative overflow-hidden rounded-lg bg-navy p-5 text-white shadow-card sm:p-6">
        <div className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="flex min-w-0 max-w-full items-center gap-1.5 font-mono text-xs tracking-wide text-sky">
              <FileText className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {user ? "Beranda kerja · Akun aktif" : "Beranda · Mode tamu"}
              </span>
            </p>
            <h1 className="font-head text-2xl leading-tight text-white sm:text-3xl">
              {user
                ? "Siap bedah lowongan berikutnya?"
                : "Tempel lowongan, kami bacakan syaratnya."}
            </h1>
            <p className="max-w-xl font-body text-sm leading-relaxed text-cloud">
              Tempel teks, tautan publik, atau unggah poster untuk membedah 17
              bidang syarat dengan kutipan asli, lalu cek kelayakanmu.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Mascot
              pose="happy"
              alt="Maskot INTERNSYNC siap membantumu membedah lowongan magang"
              size={88}
              priority
              className="hidden w-20 sm:block"
            />
            <div className="flex flex-col gap-2">
              {user ? (
                <>
                  <Link
                    href="/papan"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-sm bg-sky px-3.5 font-body text-xs font-semibold text-navy transition-colors hover:bg-cloud"
                  >
                    <LayoutGrid className="size-3.5" aria-hidden="true" />
                    Buka papan ({activeCount})
                  </Link>
                  <Link
                    href="/akun"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-sm border border-white/20 px-3.5 font-body text-xs font-semibold text-white transition-colors hover:bg-navy-2"
                  >
                    <UserCog className="size-3.5 text-sky" aria-hidden="true" />
                    Atur profil & privasi
                  </Link>
                </>
              ) : (
                <Link
                  href="/masuk"
                  className="inline-flex min-h-11 items-center rounded-sm bg-sky px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
                >
                  Masuk ke akun
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="min-w-0">
          <S0Workbench signedIn={Boolean(user)} />
        </div>
        <div className="min-w-0">
          <BerandaSummary
            email={user?.email ?? null}
            profile={profile}
            recent={recent}
            activeCount={activeCount}
          />
        </div>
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

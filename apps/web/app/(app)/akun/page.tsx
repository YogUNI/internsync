import Link from "next/link";
import { Suspense } from "react";

import { ErrorState } from "@/components/domain/error-state";
import { requireUser } from "@/lib/auth/require-user";
import { latestConsents } from "@/lib/consents";
import { parseExperiences } from "@/lib/profile/schema";
import { createClient } from "@/lib/supabase/server";

import { AkunSkeleton } from "./_components/akun-skeleton";
import { AkunForm } from "./akun-form";

async function AkunContent() {
  const user = await requireUser("/akun");

  const supabase = await createClient();
  const [profileResult, consentResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("program_name, semester, final_year, gpa, interests, skills, documents_owned, experiences")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("consents")
      .select("purpose, granted, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (profileResult.error || consentResult.error) {
    return (
      <ErrorState
        title="Data akun belum bisa dimuat"
        description="Koneksi ke penyimpanan sedang terganggu. Muat ulang halaman sebelum mengubah profil atau persetujuan."
        action={
          <Link
            href="/akun"
            className="inline-flex min-h-11 items-center rounded-sm bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
          >
            Muat ulang
          </Link>
        }
      />
    );
  }

  const profile = profileResult.data;

  return (
    <AkunForm
      userId={user.id}
      email={user.email ?? "akun ini"}
      initial={{
        programName: profile?.program_name ?? "",
        semester: profile?.semester ? String(profile.semester) : "",
        finalYear: Boolean(profile?.final_year),
        gpa: profile?.gpa != null ? String(profile.gpa).replace(".", ",") : "",
        interests: profile?.interests ?? [],
        skills: profile?.skills ?? [],
        documents: profile?.documents_owned ?? [],
        experiences: parseExperiences(profile?.experiences),
      }}
      initialConsents={latestConsents(consentResult.data ?? [])}
    />
  );
}

export default function AkunPage() {
  return (
    <Suspense fallback={<AkunSkeleton />}>
      <AkunContent />
    </Suspense>
  );
}

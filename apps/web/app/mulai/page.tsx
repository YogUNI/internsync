import Link from "next/link";
import { Suspense } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { ErrorState } from "@/components/domain/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/require-user";
import { parseExperiences } from "@/lib/profile/schema";
import { createClient } from "@/lib/supabase/server";

import { MulaiWizard } from "./mulai-wizard";

async function MulaiContent() {
  const user = await requireUser("/mulai");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("program_name, semester, final_year, gpa, interests, skills, documents_owned, experiences")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return (
      <ErrorState
        title="Profil belum bisa dimuat"
        description="Koneksi ke penyimpanan sedang terganggu. Muat ulang halaman agar data profilmu tidak tertimpa kosong."
        action={
          <Button asChild variant="primary">
            <Link href="/mulai">Muat ulang</Link>
          </Button>
        }
      />
    );
  }

  return (
    <MulaiWizard
      userId={user.id}
      initial={{
        programName: data?.program_name ?? "",
        semester: data?.semester ? String(data.semester) : "",
        finalYear: Boolean(data?.final_year),
        gpa: data?.gpa != null ? String(data.gpa).replace(".", ",") : "",
        interests: data?.interests ?? [],
        skills: data?.skills ?? [],
        documents: data?.documents_owned ?? [],
        experiences: parseExperiences(data?.experiences),
      }}
    />
  );
}

export default function MulaiPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-cloud">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 w-full max-w-2xl items-center justify-between px-4 sm:px-6">
          <Link href="/beranda" aria-label="INTERNSYNC Beranda" className="flex min-h-11 items-center">
            <BrandLogo tone="light" size="md" />
          </Link>

          <Link
            href="/beranda"
            className="inline-flex min-h-11 items-center rounded-sm px-2 font-body text-sm font-medium text-ink-muted transition-colors hover:text-navy"
          >
            Lewati ke beranda
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8 sm:px-6">
        <Suspense
          fallback={
            <div className="flex flex-col gap-4">
              <Skeleton className="h-32 w-full rounded-lg" />
              <Skeleton className="h-64 w-full rounded-lg" />
            </div>
          }
        >
          <MulaiContent />
        </Suspense>
      </main>
    </div>
  );
}

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

import { MulaiWizard } from "./mulai-wizard";

async function MulaiContent() {
  const user = await requireUser("/mulai");

  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("program_name, semester, skills, documents_owned")
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    <MulaiWizard
      userId={user.id}
      initial={{
        programName: data?.program_name ?? "",
        semester: data?.semester ? String(data.semester) : "",
        skills: data?.skills ?? [],
        documents: data?.documents_owned ?? [],
      }}
    />
  );
}

export default function MulaiPage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-8 px-4 py-8 sm:px-6">
      <Link href="/beranda" className="flex min-h-11 w-fit items-center gap-2">
        <span className="flex size-8 items-center justify-center rounded-sm bg-navy">
          <RefreshCw
            className="size-4 text-sky"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </span>
        <span className="font-head text-base tracking-wide text-navy">
          INTERNSYNC
        </span>
      </Link>

      <Suspense
        fallback={
          <p className="font-body text-sm text-ink-muted">Memuat formulir…</p>
        }
      >
        <MulaiContent />
      </Suspense>
    </div>
  );
}
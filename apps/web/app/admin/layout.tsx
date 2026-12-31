import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";

import { isAdminUser } from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";

import { AdminShell } from "./_components/admin-shell";

async function AdminGuardSlot({ children }: { children: ReactNode }) {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/masuk?next=/admin");
  }

  if (!isAdminUser(user)) {
    redirect("/beranda");
  }

  return <AdminShell email={user.email ?? "admin@internsync.id"}>{children}</AdminShell>;
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="relative flex min-h-dvh w-full bg-cloud/35 lg:h-dvh lg:overflow-hidden">
          <div className="hidden h-full w-[256px] shrink-0 bg-navy lg:block" />
          <div className="relative flex min-h-dvh min-w-0 flex-1 flex-col lg:h-full lg:min-h-0 lg:overflow-y-auto">
            <div className="h-16 border-b border-line bg-white lg:hidden" />
            <main className="relative mx-auto w-full max-w-[1200px] flex-1 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
              <div className="space-y-4">
                <div className="h-9 w-60 rounded-lg bg-cloud/80" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="h-28 rounded-xl border border-line bg-white" />
                  <div className="h-28 rounded-xl border border-line bg-white" />
                  <div className="h-28 rounded-xl border border-line bg-white" />
                  <div className="h-28 rounded-xl border border-line bg-white" />
                </div>
              </div>
            </main>
          </div>
        </div>
      }
    >
      <AdminGuardSlot>{children}</AdminGuardSlot>
    </Suspense>
  );
}

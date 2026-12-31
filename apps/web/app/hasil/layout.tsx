import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";

import { isAdminUser } from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";

import { AppWorkspaceShell } from "../(app)/_components/app-workspace-shell";

async function HasilShellSlot({ children }: { children: ReactNode }) {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <AppWorkspaceShell
      email={user?.email ?? null}
      isAdmin={isAdminUser(user)}
      contentClassName="bg-cloud"
      mainClassName="pt-5 pb-44 sm:pb-32"
    >
      {children}
    </AppWorkspaceShell>
  );
}

export default function HasilLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="relative flex min-h-dvh w-full bg-cloud lg:h-dvh lg:overflow-hidden">
          <div className="hidden h-full w-[256px] shrink-0 bg-navy lg:block" />
          <div className="relative flex min-h-dvh min-w-0 flex-1 flex-col lg:h-full lg:min-h-0 lg:overflow-y-auto">
            <div className="h-16 border-b border-line bg-white lg:hidden" />
            <main className="relative mx-auto w-full max-w-[1140px] flex-1 px-4 pt-5 pb-44 sm:px-6 lg:px-8">
              {children}
            </main>
          </div>
        </div>
      }
    >
      <HasilShellSlot>{children}</HasilShellSlot>
    </Suspense>
  );
}

import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";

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
        <div className="flex min-h-dvh w-full bg-cloud">
          <div className="hidden h-dvh w-[260px] shrink-0 bg-navy lg:block" />
          <div className="flex flex-1 flex-col">
            <div className="h-16 border-b border-line bg-white" />
            <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pt-5 pb-44 sm:px-6 lg:px-8">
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

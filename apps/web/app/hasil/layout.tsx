import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

import { AppHeader } from "../(app)/_components/app-header";
import { AppTabBar } from "../(app)/_components/app-tab-bar";

async function HeaderSlot() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <AppHeader email={user?.email ?? null} />;
}

export default function HasilLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-cloud">
      <Suspense
        fallback={<div className="h-14 border-b border-line bg-white" />}
      >
        <HeaderSlot />
      </Suspense>
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-5 pb-40 sm:px-6 sm:pb-28">
        {children}
      </main>
      <Suspense
        fallback={
          <div className="h-14 border-t border-line bg-white sm:hidden" />
        }
      >
        <AppTabBar />
      </Suspense>
    </div>
  );
}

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
        fallback={
          <div className="px-4 pt-3 pb-1 sm:px-6 sm:pt-4">
            <div className="mx-auto h-16 max-w-[1160px] rounded-pill border border-line bg-white/80" />
          </div>
        }
      >
        <HeaderSlot />
      </Suspense>
      <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 pt-5 pb-44 sm:px-6 sm:pb-32">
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

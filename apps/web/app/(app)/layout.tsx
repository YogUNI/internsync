import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

import { AppHeader } from "./_components/app-header";
import { AppTabBar } from "./_components/app-tab-bar";

async function HeaderSlot() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <AppHeader email={user?.email ?? null} />;
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Suspense fallback={<div className="h-14 border-b border-line bg-white" />}>
        <HeaderSlot />
      </Suspense>
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-6 pb-24 sm:px-6 sm:pb-10">
        {children}
      </main>
      {/* usePathname() blocks prerendering, so the tab bar needs its own boundary. */}
      <Suspense fallback={<div className="h-14 border-t border-line bg-white sm:hidden" />}>
        <AppTabBar />
      </Suspense>
    </div>
  );
}
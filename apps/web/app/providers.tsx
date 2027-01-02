"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, useState, type ReactNode } from "react";

import { AssistantProvider } from "@/components/assistant/assistant-context";
import { AssistantShell } from "@/components/assistant/assistant-shell";
import { OfflineBanner } from "@/components/layout/offline-banner";
import { PresenceBeacon } from "@/components/layout/presence-beacon";
import { RouteTransitionLoader } from "@/components/layout/route-transition-loader";
import { ToastProvider } from "@/components/ui/toast";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false },
          mutations: { retry: 0 },
        },
      }),
  );

  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AssistantProvider>
          <OfflineBanner />
          <Suspense fallback={null}>
            <RouteTransitionLoader />
            <PresenceBeacon />
          </Suspense>
          {children}
          <Suspense fallback={null}>
            <AssistantShell />
          </Suspense>
        </AssistantProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
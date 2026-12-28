"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, useState, type ReactNode } from "react";

import { OfflineBanner } from "@/components/layout/offline-banner";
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
        <OfflineBanner />
        <Suspense fallback={null}>
          <RouteTransitionLoader />
        </Suspense>
        {children}
      </ToastProvider>
    </QueryClientProvider>
  );
}
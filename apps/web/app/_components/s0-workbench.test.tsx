// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";

import { S0Workbench } from "./s0-workbench";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/auth/use-access-token", () => ({
  useAccessToken: () => ({ token: null, ready: true }),
}));

afterEach(() => {
  cleanup();
});

function renderWorkbench() {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <S0Workbench />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe("S0Workbench (Teks | Tautan publik | Unggah poster)", () => {
  it("switches cleanly between text, URL, and poster upload tabs", () => {
    renderWorkbench();

    // Default tab is Tempel teks
    expect(screen.getByRole("tab", { name: /Tempel teks/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Tautan publik/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Unggah poster/i })).toBeTruthy();

    // Switch to Tautan publik
    fireEvent.click(screen.getByRole("tab", { name: /Tautan publik/i }));
    const urlInput = screen.getByLabelText(/Tautan halaman lowongan publik/i);
    fireEvent.change(urlInput, {
      target: { value: "https://karir.contoh.id/magang" },
    });
    const submitUrl = screen.getByRole("button", { name: /Baca tautan/i });
    expect((submitUrl as HTMLButtonElement).disabled).toBe(false);

    // Switch to Unggah poster
    fireEvent.click(screen.getByRole("tab", { name: /Unggah poster/i }));
    expect(
      screen.getByRole("button", { name: /Pilih poster lowongan/i }),
    ).toBeTruthy();
  });
});

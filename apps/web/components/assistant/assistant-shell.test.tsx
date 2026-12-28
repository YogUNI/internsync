// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const pushSpy = vi.fn();
const refreshSpy = vi.fn();
let mockPathname = "/beranda";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushSpy, refresh: refreshSpy }),
  usePathname: () => mockPathname,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
    },
  }),
}));

import { AssistantProvider } from "./assistant-context";
import { AssistantShell } from "./assistant-shell";

function renderShell() {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <AssistantProvider>
        <AssistantShell />
      </AssistantProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  pushSpy.mockClear();
  refreshSpy.mockClear();
  mockPathname = "/beranda";
});

describe("AssistantShell hybrid UI (MAT-19)", () => {
  it("stays hidden on public landing page /", () => {
    mockPathname = "/";
    renderShell();
    expect(screen.queryByTestId("assistant-launcher")).toBeNull();
  });

  it("opens Popout from floating launcher, switches to Full-Screen, and closes on Escape", async () => {
    mockPathname = "/beranda";
    renderShell();

    const launcher = screen.getByTestId("assistant-launcher");
    fireEvent.click(launcher);

    const panel = screen.getByTestId("assistant-panel");
    expect(panel.getAttribute("data-mode")).toBe("popout");

    fireEvent.click(screen.getByTestId("assistant-mode-toggle"));
    expect(screen.getByTestId("assistant-panel").getAttribute("data-mode")).toBe("fullscreen");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByTestId("assistant-launcher")).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByTestId("assistant-panel")).toBeNull();
    });
  });

  it("runs a real local command, displays Live Action Log & slang badges, and auto-navigates", async () => {
    mockPathname = "/beranda";
    renderShell();

    fireEvent.click(screen.getByTestId("assistant-launcher"));
    const input = screen.getByTestId("assistant-input");
    fireEvent.change(input, { target: { value: "buka papan lamaran dong" } });
    fireEvent.click(screen.getByTestId("assistant-send"));

    await waitFor(() => {
      expect(pushSpy).toHaveBeenCalledWith("/papan");
    });

    expect(screen.getByText(/membukakan halaman \/papan/i)).toBeTruthy();
    expect(screen.getByLabelText("Log aksi asisten")).toBeTruthy();
  });

  it("rejects out-of-scope prompts politely without executing navigation", async () => {
    mockPathname = "/papan";
    renderShell();

    fireEvent.click(screen.getByTestId("assistant-launcher"));
    const input = screen.getByTestId("assistant-input");
    fireEvent.change(input, { target: { value: "berapa harga bitcoin hari ini?" } });
    fireEvent.click(screen.getByTestId("assistant-send"));

    await waitFor(() => {
      expect(screen.getByText(/di luar ruang lingkup INTERNSYNC/i)).toBeTruthy();
    });
    expect(pushSpy).not.toHaveBeenCalled();
  });
});

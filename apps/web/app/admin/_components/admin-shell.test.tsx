// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppWorkspaceShell } from "@/app/(app)/_components/app-workspace-shell";
import { ToastProvider } from "@/components/ui/toast";

import { LivePresenceStrip, MonthlyGrowthSvgChart } from "./admin-charts";
import { AdminPageHeader, AdminShell } from "./admin-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/lowongan",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      signOut: vi.fn(async () => ({ error: null })),
    },
  }),
}));

describe("AdminShell & AppWorkspaceShell role-based visibility", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders all 5 admin routes, viewport-locked classes, and permanent Zero-PII badge", () => {
    render(
      <ToastProvider>
        <AdminShell email="tim@internsync.id">
          <AdminPageHeader
            title="Kurator Eksplor Magang"
            description="Kelola katalog lowongan terverifikasi."
          />
        </AdminShell>
      </ToastProvider>,
    );

    const shell = screen.getByTestId("admin-shell");
    expect(shell.className).toContain("relative");
    expect(shell.className).toContain("lg:h-dvh");
    expect(shell.className).toContain("lg:overflow-hidden");

    expect(screen.getByRole("link", { name: "Ikhtisar" }).getAttribute("href")).toBe(
      "/admin",
    );
    expect(
      screen.getByRole("link", { name: "Pertumbuhan" }).getAttribute("href"),
    ).toBe("/admin/pertumbuhan");
    const activeLink = screen.getByRole("link", { name: "Kurator Lowongan" });
    expect(activeLink.getAttribute("aria-current")).toBe("page");
    expect(
      screen.getByRole("link", { name: "Telemetri AI" }).getAttribute("href"),
    ).toBe("/admin/ai");
    expect(
      screen.getByRole("link", { name: "Umpan Balik" }).getAttribute("href"),
    ).toBe("/admin/umpan-balik");
    expect(
      screen.getByRole("link", { name: "Operasi & Audit" }).getAttribute("href"),
    ).toBe("/admin/operasi");
    expect(
      screen.getByRole("link", { name: "Ke Ruang Mahasiswa" }).getAttribute("href"),
    ).toBe("/beranda");

    expect(screen.getByTestId("admin-zero-pii-badge").textContent).toContain(
      "Mode Zero-PII Aktif",
    );

    // Collapsing the sidebar keeps toggle accessible and updates aria-expanded
    const toggle = screen.getByTestId("admin-sidebar-collapse-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("hides Pusat Tim link in AppWorkspaceShell for regular students and shows it for admins", () => {
    const { rerender } = render(
      <ToastProvider>
        <AppWorkspaceShell email="mhs@kampus.ac.id" isAdmin={false}>
          <div>Konten mahasiswa</div>
        </AppWorkspaceShell>
      </ToastProvider>,
    );

    expect(screen.queryByTestId("sidebar-admin-link")).toBeNull();

    rerender(
      <ToastProvider>
        <AppWorkspaceShell email="tim@internsync.id" isAdmin={true}>
          <div>Konten admin</div>
        </AppWorkspaceShell>
      </ToastProvider>,
    );

    const adminLink = screen.getByTestId("sidebar-admin-link");
    expect(adminLink.getAttribute("href")).toBe("/admin");
    expect(adminLink.textContent).toContain("Pusat Tim");
  });

  it("renders LivePresenceStrip counts & interactive MonthlyGrowthSvgChart hover tooltip", () => {
    render(
      <div>
        <LivePresenceStrip
          presence={{
            online_total: 4,
            online_logged_in: 3,
            online_guests: 1,
            active_tabs: 5,
            window_seconds: 90,
            active_pages: [
              { route_group: "/beranda", label: "Beranda", count: 2 },
              { route_group: "/lowongan", label: "Eksplor Magang", count: 1 },
            ],
            measured_at: "2027-01-01T17:00:00Z",
          }}
        />
        <MonthlyGrowthSvgChart
          metric="new_users"
          data={[
            {
              month: "2026-12",
              new_users: 6,
              cumulative_users: 6,
              active_users: 5,
              extractions: 13,
              eligibility_runs: 25,
              applications_applied: 2,
              practice_sessions: 8,
              portfolios_published: 1,
              llm_cost_usd: 0.12,
            },
            {
              month: "2027-01",
              new_users: 9,
              cumulative_users: 15,
              active_users: 11,
              extractions: 20,
              eligibility_runs: 30,
              applications_applied: 5,
              practice_sessions: 9,
              portfolios_published: 3,
              llm_cost_usd: 0.18,
            },
          ]}
        />
      </div>,
    );

    expect(screen.getByTestId("live-online-total").textContent).toBe("4");
    expect(screen.getByTestId("live-online-logged-in").textContent).toBe("3");
    expect(screen.getByTestId("live-online-guests").textContent).toBe("1");
    expect(screen.getByTestId("live-presence-strip").textContent).toContain("Beranda");

    const janBar = screen.getByRole("button", { name: /Jan 2027/i });
    fireEvent.focus(janBar);
    const tooltip = screen.getByTestId("monthly-growth-floating-tooltip");
    expect(tooltip.textContent).toContain("Jan 2027");
    expect(tooltip.textContent).toContain("9 akun");
    expect(tooltip.textContent).toContain("+50,0% vs bulan lalu");
  });
});

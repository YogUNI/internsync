// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppWorkspaceShell } from "@/app/(app)/_components/app-workspace-shell";
import { ToastProvider } from "@/components/ui/toast";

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
});

// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";

import { AppHeader } from "./app-header";

vi.mock("next/navigation", () => ({
  usePathname: () => "/beranda",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("AppWorkspaceShell / AppHeader Deep Navy Sidebar & account popout (G1.2)", () => {
  it("renders chronological sidebar navigation, collapsible toggle, guide dialog, and account popout menu", async () => {
    render(
      <ToastProvider>
        <AppHeader email="yoga@kampus.ac.id" />
      </ToastProvider>,
    );

    // Chronological Deep Navy sidebar links
    const sidebar = screen.getByTestId("workspace-sidebar");
    expect(sidebar).toBeInTheDocument();
    expect(within(sidebar).getByText("Utama")).toBeInTheDocument();
    expect(within(sidebar).getByText("Cari & siapkan")).toBeInTheDocument();
    expect(within(sidebar).getByText("Eksekusi")).toBeInTheDocument();
    expect(
      within(sidebar).getByRole("link", { name: /Bedah Lowongan/i }),
    ).toHaveAttribute("href", "/bedah");
    expect(
      within(sidebar).getByRole("link", { name: /Eksplor Magang/i }),
    ).toHaveAttribute("href", "/lowongan");
    expect(
      within(sidebar).getByRole("link", { name: /Portofolio/i }),
    ).toHaveAttribute("href", "/portofolio");

    // Collapse toggle works cleanly
    const collapseBtn = screen.getByTestId("sidebar-collapse-toggle");
    expect(collapseBtn).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(collapseBtn);
    expect(collapseBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(collapseBtn);
    expect(collapseBtn).toHaveAttribute("aria-expanded", "true");

    // Panduan alur button launches the interactive Spotlight Tour and closes cleanly on Lewati (G1.3)
    fireEvent.click(screen.getByTestId("sidebar-guide-trigger"));
    expect(await screen.findByTestId("spotlight-tour-dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("spotlight-skip-btn"));
    await waitFor(() => {
      expect(screen.queryByTestId("spotlight-tour-dialog")).toBeNull();
    });

    // Account popout menu opens on avatar click and closes on Escape
    const trigger = screen.getByTestId("account-menu-trigger");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const popout = screen.getByTestId("account-menu-popout");
    expect(popout).toBeInTheDocument();
    expect(within(popout).getByText("yoga@kampus.ac.id")).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Lihat profil" }),
    ).toHaveAttribute("href", "/akun#ringkasan-profil");
    expect(
      screen.getByRole("menuitem", { name: "Edit profil" }),
    ).toHaveAttribute("href", "/akun#edit-profil");
    expect(
      screen.getByRole("menuitem", { name: "Keamanan & privasi" }),
    ).toHaveAttribute("href", "/akun#keamanan-privasi");
    expect(
      screen.getByRole("menuitem", { name: "Keluar" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("account-menu-popout")).toBeNull();
    });
  });

  it("renders Masuk button when user is not signed in", () => {
    render(
      <ToastProvider>
        <AppHeader email={null} />
      </ToastProvider>,
    );

    expect(screen.getByRole("link", { name: "Masuk" })).toHaveAttribute(
      "href",
      "/masuk",
    );
    expect(screen.queryByTestId("account-menu-trigger")).toBeNull();
  });
});

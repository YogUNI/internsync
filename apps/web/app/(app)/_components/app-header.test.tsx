// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";

import { AppHeader } from "./app-header";

vi.mock("next/navigation", () => ({
  usePathname: () => "/beranda",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

afterEach(cleanup);

describe("AppHeader account popout menu", () => {
  it("opens popout menu on avatar click with Lihat profil, Edit profil, Keamanan & privasi, and Keluar", async () => {
    render(
      <ToastProvider>
        <AppHeader email="yoga@kampus.ac.id" />
      </ToastProvider>,
    );

    const trigger = screen.getByTestId("account-menu-trigger");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("account-menu-popout")).toBeInTheDocument();
    expect(screen.getByText("yoga@kampus.ac.id")).toBeInTheDocument();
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

    // Closes cleanly on Escape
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

// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MasukForm } from "./masuk-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(cleanup);

describe("MasukForm (Email + Kata Sandi & Tautan Email)", () => {
  it("switches cleanly between Masuk, Daftar, Tautan email, and Lupa kata sandi", async () => {
    render(<MasukForm />);

    // Default tab: Masuk (email + password)
    expect(
      screen.getByRole("heading", { level: 2, name: "Masuk dengan kata sandi" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Kata sandi")).toBeInTheDocument();

    // Switch to Daftar
    fireEvent.click(screen.getByTestId("auth-tab-signup"));
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 2, name: "Buat akun baru" }),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByLabelText("Nama panggilan atau nama lengkap"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Ulangi kata sandi")).toBeInTheDocument();

    // Switch to Tautan email (Magic Link)
    fireEvent.click(screen.getByTestId("auth-tab-magic"));
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 2, name: "Kirim tautan masuk" }),
      ).toBeInTheDocument();
    });

    // Back to Masuk -> open Lupa kata sandi
    fireEvent.click(screen.getByTestId("auth-tab-signin"));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Lupa kata sandi?" }),
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Lupa kata sandi?" }));
    expect(
      screen.getByRole("heading", { level: 2, name: "Atur ulang kata sandi" }),
    ).toBeInTheDocument();
  });

  it("shows Indonesian validation messages when submitted empty", async () => {
    render(<MasukForm />);
    fireEvent.click(screen.getByRole("button", { name: "Masuk ke akun" }));

    await waitFor(() => {
      expect(screen.getByText("Isi emailmu dulu.")).toBeInTheDocument();
      expect(screen.getByText("Isi kata sandimu dulu.")).toBeInTheDocument();
    });
  });
});

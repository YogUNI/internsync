// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/lib/auth/use-access-token", () => ({
  useAccessToken: () => ({ token: "test-token", ready: true }),
}));

import { ToastProvider } from "@/components/ui/toast";

import { AkunForm } from "./akun-form";

afterEach(cleanup);

describe("AkunForm (S9 Akun, Data, dan Privasi)", () => {
  it("renders profile hero, overview stats, edit form, password section, consents, and two-step delete dialog", () => {
    render(
      <ToastProvider>
        <AkunForm
          userId="u-1"
          email="mahasiswa@kampus.ac.id"
          stats={{ activeApplications: 4, practiceSessions: 2 }}
          initial={{
            programName: "Ilmu Komunikasi",
            semester: "6",
            gpa: "3,75",
            skills: ["copywriting", "canva"],
            documents: ["cv"],
          }}
          initialConsents={{
            reminders: true,
            store_posting_text: false,
            store_practice_transcript: false,
          }}
        />
      </ToastProvider>,
    );

    expect(screen.getByText(/mahasiswa@kampus\.ac\.id/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Keluar/ })).toBeInTheDocument();
    expect(screen.getByDisplayValue("Ilmu Komunikasi")).toBeInTheDocument();
    expect(screen.getByText("Ringkasan profil mahasiswa")).toBeInTheDocument();
    expect(screen.getByText("Keamanan & kata sandi")).toBeInTheDocument();
    expect(screen.getAllByRole("switch")).toHaveLength(3);

    // Open two-step delete dialog and verify HAPUS gate
    fireEvent.click(screen.getByRole("button", { name: "Hapus akun" }));
    const dialog = screen.getByRole("dialog");
    const confirmBtn = within(dialog).getByRole("button", {
      name: "Hapus akun",
    });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(within(dialog).getByRole("textbox"), {
      target: { value: "HAPUS" },
    });
    expect(confirmBtn).toBeEnabled();
  });

  it("validates password minimum length and confirmation match in Keamanan & kata sandi", () => {
    render(
      <ToastProvider>
        <AkunForm
          userId="u-1"
          email="mahasiswa@kampus.ac.id"
          initial={{
            programName: "Teknik Informatika",
            semester: "6",
            skills: [],
            documents: [],
          }}
          initialConsents={{
            reminders: true,
            store_posting_text: false,
            store_practice_transcript: false,
          }}
        />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByLabelText("Kata sandi baru"), {
      target: { value: "pendek" },
    });
    fireEvent.change(screen.getByLabelText("Ulangi kata sandi baru"), {
      target: { value: "pendek" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Perbarui kata sandi" }));
    expect(
      screen.getByText("Kata sandi baru minimal 8 karakter."),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Kata sandi baru"), {
      target: { value: "sandikuat123" },
    });
    fireEvent.change(screen.getByLabelText("Ulangi kata sandi baru"), {
      target: { value: "sandibeda456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Perbarui kata sandi" }));
    expect(
      screen.getByText("Konfirmasi kata sandi belum sama."),
    ).toBeInTheDocument();
  });
});

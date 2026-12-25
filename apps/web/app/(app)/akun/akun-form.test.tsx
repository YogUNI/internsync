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
  it("renders account header, sign-out button, profile fields, consents, and two-step delete dialog", () => {
    render(
      <ToastProvider>
        <AkunForm
          userId="u-1"
          email="mahasiswa@kampus.ac.id"
          initial={{
            programName: "Ilmu Komunikasi",
            semester: "6",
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
});

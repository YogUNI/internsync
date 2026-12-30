// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}));

import { MulaiWizard } from "./mulai-wizard";

afterEach(cleanup);

describe("MulaiWizard (S1 Onboarding)", () => {
  it("shows CV import + display name on Step 1 only and advances through all three steps", () => {
    render(
      <MulaiWizard
        userId="u-1"
        initial={{
          displayName: "Yoga Pratama",
          programName: "Ilmu Komunikasi",
          semester: "6",
          skills: ["copywriting"],
          documents: ["cv"],
        }}
      />,
    );

    expect(screen.getByTestId("mulai-mascot").getAttribute("src")).toContain(
      "cheerful.webp",
    );
    expect(screen.getByDisplayValue("Yoga Pratama")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Ilmu Komunikasi")).toBeInTheDocument();
    expect(screen.getByText(/Isi otomatis dari CV/i)).toBeInTheDocument();

    // Step 1 -> Step 2 (CV import card hidden to keep focus on skills & experience)
    fireEvent.click(screen.getByRole("button", { name: /Lanjut/ }));
    expect(screen.getByText(/Langkah 2 dari 3/)).toBeInTheDocument();
    expect(screen.queryByText(/Isi otomatis dari CV/i)).toBeNull();
    expect(
      screen.getByRole("button", { name: /Hapus copywriting/ }),
    ).toBeInTheDocument();

    // Step 2 -> Step 3
    fireEvent.click(screen.getByRole("button", { name: /Lanjut/ }));
    expect(screen.getByText(/Langkah 3 dari 3/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Simpan/ })).toBeInTheDocument();
  });
});

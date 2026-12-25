// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { LatihanPreview } from "./latihan-preview";

afterEach(cleanup);

describe("LatihanPreview (S6 Ruang Latihan)", () => {
  it("renders all three scenarios, interactive style selector, privacy guarantee, and honest Fase 8 CTA", () => {
    render(<LatihanPreview />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Ruang Latihan" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Wawancara magang")).toBeInTheDocument();
    expect(screen.getByText("Sidang tugas akhir")).toBeInTheDocument();
    expect(screen.getByText("Presentasi singkat")).toBeInTheDocument();

    // Privacy rule #7
    expect(
      screen.getByText(/Rekaman suara tidak pernah disimpan/i),
    ).toBeInTheDocument();

    // Interactive style switcher updates description
    const tegasBtn = screen.getByRole("button", { name: "Tegas" });
    fireEvent.click(tegasBtn);
    expect(tegasBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("style-description")).toHaveTextContent(
      /pertanyaan lanjutan tajam/i,
    );

    // Honest disabled start button until Fase 8
    expect(
      screen.getByRole("button", { name: /Mulai latihan/ }),
    ).toBeDisabled();
  });
});

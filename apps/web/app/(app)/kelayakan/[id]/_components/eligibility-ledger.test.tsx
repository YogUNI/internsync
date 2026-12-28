// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { EligibilityRun } from "@/lib/api/client";

import { EligibilityLedger } from "./eligibility-ledger";

afterEach(() => {
  cleanup();
});

function run(overrides: Partial<EligibilityRun> = {}): EligibilityRun {
  return {
    run_id: "run-1",
    posting_id: "posting-1",
    overall: "perlu_verifikasi",
    skill_score: 0.7778,
    engine_version: "e1",
    criteria: [
      {
        criterion: "min_semester",
        kind: "hard",
        status: "pass",
        requirement: "minimal semester 5",
        profile_value: "6",
        reason_code: "semester_ok",
        action_code: null,
      },
      {
        criterion: "document:portofolio",
        kind: "hard",
        status: "fail",
        requirement: "Dokumen: CV, portofolio",
        profile_value: "",
        reason_code: "doc_missing",
        action_code: "make_portfolio",
      },
      {
        criterion: "min_gpa",
        kind: "hard",
        status: "unknown",
        requirement: "",
        profile_value: "",
        reason_code: "gpa_scale_unknown",
        action_code: null,
      },
      {
        criterion: "accepted_majors",
        kind: "hard",
        status: "not_applicable",
        requirement: "",
        profile_value: "",
        reason_code: "requirement_not_stated",
        action_code: null,
      },
    ],
    skill_breakdown: [{ skill: "Excel", weight: 0.5, match: 1, via: "exact" }],
    ...overrides,
  };
}

describe("EligibilityLedger", () => {
  it("shows the banner, progress and all four criterion states", () => {
    render(<EligibilityLedger run={run()} postingId="posting-1" />);

    const banner = screen.getByTestId("eligibility-banner");
    expect(banner).toHaveAttribute("data-tone", "warn");
    expect(within(banner).getByText("Hampir memenuhi")).toBeInTheDocument();

    expect(screen.getByText("1 dari 4 syarat terpenuhi")).toBeInTheDocument();

    const tones = screen
      .getAllByTestId("criterion-row")
      .map((row) => row.getAttribute("data-tone"));
    expect(tones).toEqual(["ok", "danger", "warn", "neutral"]);
    expect(screen.getByText("Jurusan · Tidak berlaku")).toBeInTheDocument();
    expect(
      screen.getByText("Dokumen ini belum kamu tandai sebagai milikmu."),
    ).toBeInTheDocument();
  });

  it("links the follow-up action and the plan CTA", () => {
    render(<EligibilityLedger run={run()} postingId="posting-1" />);

    expect(
      screen.getByRole("link", { name: /Susun portofolio/ }),
    ).toHaveAttribute("href", "/peta/posting-1");
    expect(
      screen.getByRole("link", { name: /Lihat peta persiapan/ }),
    ).toHaveAttribute("href", "/peta/posting-1");
    expect(
      screen.getByRole("link", { name: /Latihan wawancara untuk posisi ini/ }),
    ).toHaveAttribute("href", "/latihan?posting=posting-1");
  });

  it("explains the scoring with weights and match percentages", () => {
    render(<EligibilityLedger run={run()} postingId="posting-1" />);

    fireEvent.click(
      screen.getByRole("button", { name: /Bagaimana ini dihitung/ }),
    );

    expect(screen.getByText(/Skor keterampilan · 78%/)).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Excel" })).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByText("Cocok persis")).toBeInTheDocument();
    expect(screen.getByText(/Versi mesin e1/)).toBeInTheDocument();
    const requirements = screen
      .getAllByRole("listitem")
      .map((item) => item.textContent ?? "");
    expect(requirements).toContain(
      "Semester minimum: Terpenuhi · minimal semester 5 · punyamu 6",
    );
    expect(requirements).toContain("Jurusan: Tidak berlaku");
  });

  it("mentions when the posting lists no skills and shows neutral status instead of 0%", () => {
    render(
      <EligibilityLedger
        run={run({ skill_breakdown: [], skill_score: 0, overall: "layak" })}
        postingId="posting-1"
      />,
    );

    const skillCard = screen.getByTestId("skill-readiness-card");
    expect(within(skillCard).getByText("Tidak disebutkan")).toBeInTheDocument();
    expect(within(skillCard).queryByText("0%")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Bagaimana ini dihitung/ }),
    );

    expect(
      screen.getByText("Skor keterampilan · Tidak disebutkan di lowongan"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Lowongan ini tidak menyebut keterampilan khusus."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("eligibility-banner")).toHaveAttribute(
      "data-tone",
      "ok",
    );
  });

  it("swaps mascot pose reactively between layak and non-layak states", () => {
    const { rerender } = render(
      <EligibilityLedger run={run({ overall: "layak" })} postingId="posting-1" />,
    );
    const passMascot = screen.getByTestId("kelayakan-mascot");
    expect(passMascot.getAttribute("src")).toContain("confident.webp");

    rerender(
      <EligibilityLedger
        run={run({ overall: "belum_layak" })}
        postingId="posting-1"
      />,
    );
    const thinkMascot = screen.getByTestId("kelayakan-mascot");
    expect(thinkMascot.getAttribute("src")).toContain("determined.webp");
  });

  it("shows posting header metadata, extraction back-link, skill readiness card, and profile shortcut", () => {
    render(
      <EligibilityLedger
        run={run()}
        postingId="posting-1"
        posting={{
          title: "PR Intern",
          company: "PT Contoh Media Nusantara",
          deadline: "2027-01-20",
          extractionId: "ext-99",
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "PR Intern" }),
    ).toBeInTheDocument();
    expect(screen.getByText("PT Contoh Media Nusantara")).toBeInTheDocument();
    expect(screen.getByText("Tenggat 20 Jan 2027")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Lihat lembar bedah/ }),
    ).toHaveAttribute("href", "/hasil/ext-99");

    // Skill readiness card is visible without opening accordion
    const skillCard = screen.getByTestId("skill-readiness-card");
    expect(within(skillCard).getByText("78%")).toBeInTheDocument();
    expect(within(skillCard).getByText("Excel")).toBeInTheDocument();

    // Secondary profile update shortcut
    expect(
      screen.getByRole("link", { name: /Perbarui profilku/ }),
    ).toHaveAttribute("href", "/akun#edit-profil");
  });
});
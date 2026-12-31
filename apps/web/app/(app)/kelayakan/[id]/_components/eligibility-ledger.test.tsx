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
  it("excludes unstated requirements from penalty math and renders neutral status", () => {
    render(<EligibilityLedger run={run()} postingId="posting-1" />);

    const banner = screen.getByTestId("eligibility-banner");
    expect(banner).toHaveAttribute("data-tone", "warn");
    expect(within(banner).getByText("Hampir memenuhi")).toBeInTheDocument();

    // 1 pass out of 3 evaluated criteria (accepted_majors is unstated -> excluded)
    expect(screen.getByTestId("eligibility-score-ratio")).toHaveTextContent("1 / 3");
    expect(screen.getByText("1 dari 3 syarat terpenuhi")).toBeInTheDocument();

    const tones = screen
      .getAllByTestId("criterion-row")
      .map((row) => row.getAttribute("data-tone"));
    expect(tones).toEqual(["ok", "danger", "warn", "neutral"]);
    expect(screen.getByText("Tidak disyaratkan")).toBeInTheDocument();
    expect(
      screen.getByText("Dokumen ini belum kamu tandai sebagai milikmu."),
    ).toBeInTheDocument();
  });

  it("links follow-up actions, clickable stepper, and plan CTA", () => {
    render(
      <EligibilityLedger
        run={run()}
        postingId="posting-1"
        posting={{ extractionId: "ext-99" }}
      />,
    );

    expect(
      screen.getByRole("link", { name: /Susun portofolio/ }),
    ).toHaveAttribute("href", "/peta/posting-1");
    expect(
      screen.getAllByRole("link", { name: /Lihat peta persiapan/ })[0],
    ).toHaveAttribute("href", "/peta/posting-1");
    expect(
      screen.getByRole("link", { name: /Lembar bedah/ }),
    ).toHaveAttribute("href", "/hasil/ext-99");
    expect(
      screen.getByRole("link", { name: /Peta persiapan/ }),
    ).toHaveAttribute("href", "/peta/posting-1");
    expect(
      screen.getByRole("link", { name: /Latihan wawancara untuk posisi ini/ }),
    ).toHaveAttribute("href", "/latihan?posting=posting-1");
  });

  it("prioritizes /lowongan CTA and empathetic guidance for static profile blockers (min_semester)", () => {
    render(
      <EligibilityLedger
        run={run({
          overall: "belum_layak",
          criteria: [
            {
              criterion: "min_semester",
              kind: "hard",
              status: "fail",
              requirement: "minimal semester 7",
              profile_value: "5",
              reason_code: "semester_low",
              action_code: "wait_semester",
            },
            {
              criterion: "document",
              kind: "hard",
              status: "unknown",
              requirement: "",
              profile_value: "",
              reason_code: "requirement_not_stated",
              action_code: null,
            },
          ],
        })}
        postingId="posting-1"
      />,
    );

    // Wait_semester routes to /lowongan, NOT /peta
    expect(
      screen.getByRole("link", { name: /Cari lowongan yang sesuai semestermu/ }),
    ).toHaveAttribute("href", "/lowongan");
    expect(
      screen.getAllByRole("link", { name: /Cari lowongan yang cocok/ })[0],
    ).toHaveAttribute("href", "/lowongan");
    // Unstated document is excluded from denominator (0 / 1, not 0 / 2)
    expect(screen.getByTestId("eligibility-score-ratio")).toHaveTextContent("0 / 1");
  });

  it("explains scoring cleanly without developer jargon or raw weights", () => {
    render(<EligibilityLedger run={run()} postingId="posting-1" />);

    fireEvent.click(
      screen.getByRole("button", { name: /Bagaimana ini dihitung/ }),
    );

    expect(screen.getByText(/Skor keterampilan · 78%/)).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Excel" })).toBeInTheDocument();
    expect(screen.getAllByText("Skill utama").length).toBeGreaterThan(0);
    expect(screen.getAllByText("100%").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Cocok persis").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Versi mesin/)).toBeNull();
    expect(screen.queryByText(/tanpa tebakan AI/i)).toBeNull();
    const requirements = screen
      .getAllByRole("listitem")
      .map((item) => item.textContent ?? "");
    expect(requirements).toContain(
      "Semester minimum: Terpenuhi · minimal semester 5 · profilmu 6",
    );
    expect(requirements).toContain("Jurusan: Tidak disyaratkan");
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

  it("shows posting header metadata, clickable extraction stepper, skill readiness card, and profile shortcut", () => {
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
      screen.getByRole("link", { name: /Lembar bedah/ }),
    ).toHaveAttribute("href", "/hasil/ext-99");

    const skillCard = screen.getByTestId("skill-readiness-card");
    expect(within(skillCard).getByText("78%")).toBeInTheDocument();
    expect(within(skillCard).getByText("Excel")).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /Perbarui profilku/ }),
    ).toHaveAttribute("href", "/akun#edit-profil");
  });
});

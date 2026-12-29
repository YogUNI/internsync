// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  filterUrgentApplications,
  urgentCountdownLabel,
} from "@/lib/applications/urgent";

import {
  BerandaSummary,
  computeProfileCompletionPct,
} from "./beranda-summary";

afterEach(cleanup);

describe("BerandaSummary (Dashboard signed-in & guest)", () => {
  it("renders recent applications and profile summary for signed-in users", () => {
    render(
      <BerandaSummary
        email="mahasiswa@kampus.ac.id"
        profile={{
          programName: "Ilmu Komunikasi",
          semester: 6,
          skillsCount: 3,
          documentsCount: 2,
        }}
        recent={[
          {
            id: "a1",
            postingId: "p1",
            title: "PR Intern",
            company: "PT Contoh Media Nusantara",
            status: "preparing",
            deadline: "2027-01-20",
          },
        ]}
        activeCount={3}
      />,
    );

    expect(screen.getByText("PR Intern")).toBeInTheDocument();
    expect(screen.getByText(/PT Contoh Media Nusantara/)).toBeInTheDocument();
    expect(screen.getByText(/Ilmu Komunikasi/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Buka papan/ })).toHaveAttribute(
      "href",
      "/papan",
    );
  });

  it("renders guest prompt when not signed in", () => {
    render(
      <BerandaSummary email={null} profile={null} recent={[]} activeCount={0} />,
    );

    expect(
      screen.getByRole("link", { name: /Masuk untuk menyimpan/ }),
    ).toHaveAttribute("href", "/masuk");
  });

  it("filters urgent pre-apply applications within 3 days and ignores applied or distant deadlines", () => {
    const today = new Date(2026, 11, 28); // 2026-12-28 local
    const urgent = filterUrgentApplications(
      [
        {
          id: "a-far",
          postingId: "p-far",
          title: "Jauh",
          company: "PT A",
          status: "preparing",
          deadline: "2027-01-05",
        },
        {
          id: "a-applied",
          postingId: "p-applied",
          title: "Sudah Lamar",
          company: "PT B",
          status: "applied",
          deadline: "2026-12-29",
        },
        {
          id: "a-past",
          postingId: "p-past",
          title: "Lewat",
          company: "PT C",
          status: "saved",
          deadline: "2026-12-27",
        },
        {
          id: "a-three",
          postingId: "p-three",
          title: "Data Intern",
          company: "PT D",
          status: "ready",
          deadline: "2026-12-31",
        },
        {
          id: "a-today",
          postingId: "p-today",
          title: "PR Intern",
          company: "PT E",
          status: "preparing",
          deadline: "2026-12-28",
        },
      ],
      today,
    );

    expect(urgent.map((u) => [u.id, u.daysLeft])).toEqual([
      ["a-today", 0],
      ["a-three", 3],
    ]);
    expect(urgentCountdownLabel(0)).toBe("Hari ini");
    expect(urgentCountdownLabel(1)).toBe("Besok");
    expect(urgentCountdownLabel(3)).toBe("3 hari lagi");
  });

  it("computes real profile completion percentage deterministically", () => {
    expect(computeProfileCompletionPct(null)).toBe(0);
    expect(
      computeProfileCompletionPct({
        programName: "Sistem Informasi",
        semester: 6,
        gpa: 3.75,
        skillsCount: 4,
        documentsCount: 2,
        experiencesCount: 1,
      }),
    ).toBe(100);
    expect(
      computeProfileCompletionPct({
        programName: "Ilmu Komunikasi",
        semester: 4,
        gpa: null,
        skillsCount: 0,
        documentsCount: 1,
        experiencesCount: 0,
      }),
    ).toBe(50);
  });
});

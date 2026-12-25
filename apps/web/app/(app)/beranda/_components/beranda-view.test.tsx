// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { BerandaSummary } from "./beranda-summary";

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
});

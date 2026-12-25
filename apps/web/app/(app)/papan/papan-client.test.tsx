// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { BoardCard } from "@/components/domain/application-card";
import { ToastProvider } from "@/components/ui/toast";

import { PapanClient } from "./papan-client";

afterEach(cleanup);

function makeCard(overrides: Partial<BoardCard> = {}): BoardCard {
  return {
    id: "app-1",
    postingId: "post-1",
    title: "PR Intern",
    company: "PT Contoh Media Nusantara",
    deadline: "2027-01-20",
    status: "preparing",
    done: 2,
    total: 5,
    ...overrides,
  };
}

describe("PapanClient (S5 Papan Lamaran)", () => {
  it("renders mascot empty state when there are no applications", () => {
    render(
      <ToastProvider>
        <PapanClient initial={[]} />
      </ToastProvider>,
    );

    expect(screen.getByText("Papanmu masih kosong")).toBeInTheDocument();
    expect(
      screen.getByTestId("papan-empty-mascot").getAttribute("src"),
    ).toContain("owl-think.jpg");
    expect(
      screen.getByRole("link", { name: /Tempel lowongan pertamamu/ }),
    ).toHaveAttribute("href", "/");
  });

  it("shows pipeline telemetry and filters active cards by search query", () => {
    const cards: BoardCard[] = [
      makeCard({ id: "a1", title: "PR Intern", company: "PT Contoh Media Nusantara", status: "preparing" }),
      makeCard({ id: "a2", title: "Content Writer Intern", company: "Pustaka Nusantara", status: "saved" }),
      makeCard({ id: "a3", title: "Brand Comms Intern", company: "Karya Sinergi", status: "applied" }),
      makeCard({ id: "a4", title: "Marketing Intern", company: "Studio Lama", status: "withdrawn" }),
    ];

    render(
      <ToastProvider>
        <PapanClient initial={cards} />
      </ToastProvider>,
    );

    expect(screen.getByTestId("papan-active-count")).toHaveTextContent("3");
    expect(
      screen.getByRole("heading", { level: 2, name: "Ditarik" }),
    ).toBeInTheDocument();

    const search = screen.getByLabelText("Cari lamaran");
    fireEvent.change(search, { target: { value: "Pustaka" } });

    // Both KanbanBoard and BoardList mount in jsdom; verify only matching card appears in active boards
    const titles = screen.getAllByText("Content Writer Intern");
    expect(titles.length).toBeGreaterThan(0);
    expect(screen.queryByText("PR Intern")).toBeNull();
  });
});

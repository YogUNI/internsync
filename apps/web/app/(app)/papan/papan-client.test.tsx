// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  deadlineNote,
  type BoardCard,
} from "@/components/domain/application-card";
import { BoardList } from "@/components/domain/board-list";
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
    ).toContain("curious.webp");
    expect(
      screen.getByRole("link", { name: /Tempel lowongan pertamamu/ }),
    ).toHaveAttribute("href", "/beranda");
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

  it("parses deadlineNote in local timezone without UTC drift", () => {
    const today = new Date(2026, 11, 25, 23, 30); // 25 Des 2026 23:30 lokal
    expect(deadlineNote("2026-12-25", today)).toEqual({
      text: "Tenggat hari ini",
      warn: true,
    });
    expect(deadlineNote("2026-12-28", today)).toEqual({
      text: "3 hari lagi",
      warn: true,
    });
    expect(deadlineNote("2026-12-24", today)).toEqual({
      text: "Lewat 1 hari",
      warn: true,
    });
  });

  it("auto-resets BoardList mobile filter when last card in selected status moves away", () => {
    const initial: BoardCard[] = [
      makeCard({ id: "a1", title: "PR Intern", status: "preparing" }),
      makeCard({ id: "a2", title: "Content Writer", status: "saved" }),
    ];
    const { rerender } = render(
      <BoardList cards={initial} onMove={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Tersimpan/ }));
    expect(screen.getByText("Content Writer")).toBeInTheDocument();
    expect(screen.queryByText("PR Intern")).toBeNull();

    // Card a2 moves from saved -> preparing; no saved cards remain
    const updated: BoardCard[] = [
      makeCard({ id: "a1", title: "PR Intern", status: "preparing" }),
      makeCard({ id: "a2", title: "Content Writer", status: "preparing" }),
    ];
    rerender(<BoardList cards={updated} onMove={vi.fn()} />);

    expect(screen.getByRole("button", { name: /^Semua/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("PR Intern")).toBeInTheDocument();
    expect(screen.getByText("Content Writer")).toBeInTheDocument();
  });

  it("toggles nearest-deadline sort control cleanly", () => {
    const cards: BoardCard[] = [
      makeCard({ id: "a1", title: "Late Role", deadline: "2027-05-01", status: "preparing" }),
      makeCard({ id: "a2", title: "Soon Role", deadline: "2027-01-10", status: "preparing" }),
    ];

    render(
      <ToastProvider>
        <PapanClient initial={cards} />
      </ToastProvider>,
    );

    const sortBtn = screen.getByRole("button", { name: /Tenggat terdekat/ });
    expect(sortBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(sortBtn);
    expect(sortBtn).toHaveAttribute("aria-pressed", "true");
  });
});

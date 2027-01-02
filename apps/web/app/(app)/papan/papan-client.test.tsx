// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  deadlineNote,
  type BoardCard,
} from "@/components/domain/application-card";
import { BoardList } from "@/components/domain/board-list";
import { ToastProvider } from "@/components/ui/toast";

const mockDeleteEq = vi.fn();
const mockUpdateEq = vi.fn();
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh, push: vi.fn() }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      delete: () => ({
        eq: mockDeleteEq,
      }),
      update: () => ({
        eq: mockUpdateEq,
      }),
    }),
  }),
}));

import { PapanClient } from "./papan-client";

afterEach(() => {
  cleanup();
  mockDeleteEq.mockReset();
  mockUpdateEq.mockReset();
  mockUpdateEq.mockResolvedValue({ error: null });
});

function makeCard(overrides: Partial<BoardCard> = {}): BoardCard {
  return {
    id: "app-1",
    postingId: "post-1",
    extractionId: "ext-1",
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
  it("renders mascot empty state with links to /bedah and /lowongan", () => {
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
      screen.getByRole("link", { name: /Bedah lowongan pertamamu/ }),
    ).toHaveAttribute("href", "/bedah");
    expect(
      screen.getByRole("link", { name: /Jelajahi Eksplor Magang/ }),
    ).toHaveAttribute("href", "/lowongan");
  });

  it("shows pipeline telemetry, routes CTA to /bedah, and filters active cards by search query", () => {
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
      screen.getByRole("link", { name: /Bedah lowongan baru/ }),
    ).toHaveAttribute("href", "/bedah");
    expect(
      screen.getByRole("heading", { level: 2, name: "Diarsipkan & ditarik" }),
    ).toBeInTheDocument();

    const search = screen.getByLabelText("Cari lamaran");
    expect(search).toHaveAttribute("id", "papan-search");
    expect(search).toHaveAttribute("name", "q");
    fireEvent.change(search, { target: { value: "Pustaka" } });

    const titles = screen.getAllByText("Content Writer Intern");
    expect(titles.length).toBeGreaterThan(0);
    expect(screen.queryByText("PR Intern")).toBeNull();
  });

  it("switches between Papan (Kanban) and Daftar (List) modes on desktop", () => {
    const cards: BoardCard[] = [
      makeCard({ id: "a1", title: "PR Intern", status: "preparing" }),
    ];

    render(
      <ToastProvider>
        <PapanClient initial={cards} />
      </ToastProvider>,
    );

    expect(screen.getByTestId("kanban-board")).toBeInTheDocument();
    const toggle = screen.getByTestId("papan-view-toggle");
    fireEvent.click(within(toggle).getByRole("button", { name: /Daftar/ }));
    expect(screen.queryByTestId("kanban-board")).toBeNull();
  });

  it("shows 1-click Urungkan undo action in toast after moving a card", async () => {
    mockUpdateEq.mockResolvedValue({ error: null });
    const cards: BoardCard[] = [
      makeCard({ id: "a1", title: "PR Intern", status: "preparing" }),
    ];

    render(
      <ToastProvider>
        <PapanClient initial={cards} />
      </ToastProvider>,
    );

    const kanban = screen.getByTestId("kanban-board");
    fireEvent.click(within(kanban).getByRole("button", { name: /Lanjut: Siap/ }));

    await waitFor(() => {
      expect(screen.getByText("Dipindah ke Siap.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Urungkan" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Urungkan" }));
    await waitFor(() => {
      expect(screen.getByText("Dipindah ke Persiapan.")).toBeInTheDocument();
    });
  });

  it("parses deadlineNote in local timezone without UTC drift", () => {
    const today = new Date(2026, 11, 25, 23, 30);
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

  it("deletes an application via overflow menu + confirmation dialog and rolls back when Supabase fails (MAT-10)", async () => {
    const cards: BoardCard[] = [
      makeCard({ id: "a1", title: "PR Intern", status: "preparing" }),
      makeCard({ id: "a2", title: "Backend Intern", status: "saved" }),
    ];

    mockDeleteEq.mockResolvedValueOnce({ error: { message: "RLS fail" } });
    render(
      <ToastProvider>
        <PapanClient initial={cards} />
      </ToastProvider>,
    );

    const openDeleteFromMenu = () => {
      const kanban = screen.getByTestId("kanban-board");
      fireEvent.click(
        within(kanban).getByRole("button", { name: "Opsi lain untuk PR Intern" }),
      );
      fireEvent.click(
        screen.getByRole("menuitem", { name: "Hapus lamaran PR Intern" }),
      );
    };

    // 1. Failure path -> optimistic remove then rollback
    openDeleteFromMenu();
    const dialog = screen.getByTestId("delete-application-dialog");
    expect(dialog).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Ya, hapus lamaran" }));

    await waitFor(() => {
      expect(mockDeleteEq).toHaveBeenCalledWith("id", "a1");
      expect(screen.getAllByText("PR Intern").length).toBeGreaterThan(0);
    });

    // 2. Success path -> removes card permanently
    mockDeleteEq.mockResolvedValueOnce({ error: null });
    openDeleteFromMenu();
    const dialog2 = screen.getByTestId("delete-application-dialog");
    fireEvent.click(
      within(dialog2).getByRole("button", { name: "Ya, hapus lamaran" }),
    );

    await waitFor(() => {
      expect(screen.queryByText("PR Intern")).toBeNull();
      expect(screen.getByTestId("papan-active-count")).toHaveTextContent("1");
    });
  });

  it("compares 2-3 applications side by side deterministically and enforces max 3 cap (MAT-21)", () => {
    const cards: BoardCard[] = [
      makeCard({
        id: "a1",
        postingId: "p1",
        title: "Frontend Intern",
        company: "PT Alpha",
        status: "preparing",
        workMode: "hybrid",
        durationMonths: 6,
        eligibilityOverall: "layak",
        skillScore: 0.85,
        hasSkillCriteria: true,
        done: 3,
        total: 5,
      }),
      makeCard({
        id: "a2",
        postingId: "p2",
        title: "Backend Intern",
        company: "PT Beta",
        status: "ready",
        workMode: "remote",
        durationMonths: 3,
        eligibilityOverall: "perlu_upaya",
        skillScore: null,
        hasSkillCriteria: false,
        done: 4,
        total: 4,
      }),
      makeCard({
        id: "a3",
        postingId: "p3",
        title: "Data Intern",
        company: "PT Gamma",
        status: "saved",
        workMode: "onsite",
        durationMonths: 4,
        eligibilityOverall: null,
      }),
      makeCard({
        id: "a4",
        postingId: "p4",
        title: "QA Intern",
        company: "PT Delta",
        status: "saved",
      }),
    ];

    render(
      <ToastProvider>
        <PapanClient initial={cards} />
      </ToastProvider>,
    );

    const compareBtn = screen.getByRole("button", {
      name: /Bandingkan \(maks 3\)/,
    });
    fireEvent.click(compareBtn);
    expect(compareBtn).toHaveClass("bg-action", "text-white");
    expect(screen.getByTestId("compare-bar")).toBeInTheDocument();

    const kanban = screen.getByTestId("kanban-board");
    const boardCards = within(kanban).getAllByTestId("board-card");
    const pickByTitle = (title: string) => {
      const cardEl = boardCards.find((el) => el.textContent?.includes(title));
      if (!cardEl) throw new Error(`Card not found: ${title}`);
      return within(cardEl).getByRole("button", {
        name: `Pilih ${title} untuk dibandingkan`,
      });
    };

    fireEvent.click(pickByTitle("Frontend Intern"));
    fireEvent.click(pickByTitle("Backend Intern"));
    fireEvent.click(pickByTitle("Data Intern"));
    fireEvent.click(pickByTitle("QA Intern"));

    expect(
      screen.getByRole("button", { name: /Bandingkan sekarang \(3\)/ }),
    ).toBeEnabled();

    fireEvent.click(
      screen.getByRole("button", { name: /Bandingkan sekarang \(3\)/ }),
    );
    const compareDialog = screen.getByTestId("compare-dialog");
    expect(within(compareDialog).getByText("Frontend Intern")).toBeInTheDocument();
    expect(within(compareDialog).getByText("Backend Intern")).toBeInTheDocument();
    expect(within(compareDialog).getByText("Data Intern")).toBeInTheDocument();
    expect(within(compareDialog).getByText("Memenuhi")).toBeInTheDocument();
    expect(within(compareDialog).getByText("85%")).toBeInTheDocument();
    expect(within(compareDialog).getByText("Hybrid")).toBeInTheDocument();
    expect(within(compareDialog).getByText("Remote (WFH)")).toBeInTheDocument();
    expect(within(compareDialog).getByText("6 bulan")).toBeInTheDocument();
    expect(within(compareDialog).getByText("3 bulan")).toBeInTheDocument();
    expect(within(compareDialog).getByText("3/5 tugas (60%)")).toBeInTheDocument();
  });
});

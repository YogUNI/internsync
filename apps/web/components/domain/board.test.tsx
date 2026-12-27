// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BoardList } from "./board-list";
import { ApplicationCard, deadlineNote, type BoardCard } from "./application-card";
import { KanbanBoard } from "./kanban-board";

afterEach(() => {
  cleanup();
});

function card(overrides: Partial<BoardCard> = {}): BoardCard {
  return {
    id: "app-1",
    postingId: "posting-1",
    title: "PR Intern",
    company: "PT Contoh Komunikasi",
    deadline: "2026-11-20",
    status: "saved",
    done: 2,
    total: 4,
    ...overrides,
  };
}

describe("deadlineNote", () => {
  const today = new Date(2026, 10, 17);

  it("warns when the deadline is within three days or already passed", () => {
    expect(deadlineNote("2026-11-17", today)).toEqual({
      text: "Tenggat hari ini",
      warn: true,
    });
    expect(deadlineNote("2026-11-20", today)).toEqual({
      text: "3 hari lagi",
      warn: true,
    });
    expect(deadlineNote("2026-11-25", today)).toEqual({
      text: "8 hari lagi",
      warn: false,
    });
    expect(deadlineNote("2026-11-15", today)).toEqual({
      text: "Lewat 2 hari",
      warn: true,
    });
    expect(deadlineNote(null, today)).toEqual({
      text: "Tanpa tenggat",
      warn: false,
    });
  });
});

describe("ApplicationCard", () => {
  it("shows position, organisation, deadline, status and task progress", () => {
    render(
      <ApplicationCard card={card()} moves={["preparing", "withdrawn"]} onMove={() => {}} />,
    );
    expect(screen.getByText("PR Intern")).toBeInTheDocument();
    expect(screen.getByText("PT Contoh Komunikasi")).toBeInTheDocument();
    expect(screen.getByText("Tersimpan")).toBeInTheDocument();
    expect(screen.getByText("2 dari 4 tugas")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Peta/ })).toHaveAttribute(
      "href",
      "/peta/posting-1",
    );
    expect(screen.getByRole("link", { name: /^Kelayakan/ })).toHaveAttribute(
      "href",
      "/kelayakan/posting-1",
    );
  });

  it("moves through the keyboard-friendly menu", () => {
    const onMove = vi.fn();
    render(
      <ApplicationCard
        card={card()}
        moves={["preparing", "withdrawn"]}
        onMove={onMove}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Pindahkan ke/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Persiapan" })).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Tarik lamaran" }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Dilamar" })).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "Persiapan" }));
    expect(onMove).toHaveBeenCalledWith("preparing");
  });

  it("disables the move menu when there is nowhere to go", () => {
    render(
      <ApplicationCard card={card({ status: "result" })} moves={[]} onMove={() => {}} />,
    );
    expect(screen.getByRole("button", { name: /Pindahkan ke/ })).toBeDisabled();
  });
});

describe("KanbanBoard", () => {
  it("renders one column per status and puts cards in the right column", () => {
    render(
      <KanbanBoard
        cards={[
          card(),
          card({ id: "app-2", title: "Social Media Intern", status: "applied" }),
        ]}
        onMove={() => {}}
      />,
    );
    const columns = screen.getAllByTestId("board-column");
    expect(columns.map((column) => column.getAttribute("data-status"))).toEqual([
      "saved",
      "preparing",
      "ready",
      "applied",
      "interview",
      "result",
    ]);
    const applied = columns.find((column) => column.getAttribute("data-status") === "applied");
    expect(applied && within(applied).getByText("Social Media Intern")).toBeTruthy();
    expect(screen.getAllByTestId("board-card")).toHaveLength(2);
  });
});

describe("BoardList", () => {
  it("filters cards by status chip", () => {
    render(
      <BoardList
        cards={[
          card(),
          card({ id: "app-2", title: "Social Media Intern", status: "applied" }),
        ]}
        onMove={() => {}}
      />,
    );
    expect(screen.getAllByTestId("board-card")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: /Dilamar \(1\)/ }));
    const cards = screen.getAllByTestId("board-card");
    expect(cards).toHaveLength(1);
    expect(within(cards[0]).getByText("Social Media Intern")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Semua \(2\)/ }));
    expect(screen.getAllByTestId("board-card")).toHaveLength(2);
  });
});
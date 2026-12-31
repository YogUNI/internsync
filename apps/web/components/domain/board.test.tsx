// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApplicationStepper } from "./application-stepper";
import { ApplicationCard, deadlineNote, type BoardCard } from "./application-card";
import { BoardList } from "./board-list";
import { KanbanBoard } from "./kanban-board";

afterEach(() => {
  cleanup();
});

function card(overrides: Partial<BoardCard> = {}): BoardCard {
  return {
    id: "app-1",
    postingId: "posting-1",
    extractionId: "ext-1",
    title: "PR Intern",
    company: "PT Contoh Komunikasi",
    deadline: "2026-11-20",
    workMode: "hybrid",
    eligibilityOverall: "layak",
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
  it("shows position, organisation, eligibility badge, work mode, progress and quick links", () => {
    render(
      <ApplicationCard
        card={card()}
        moves={["preparing", "ready", "applied", "withdrawn"]}
        onMove={() => {}}
      />,
    );
    expect(screen.getByText("PR Intern")).toBeInTheDocument();
    expect(screen.getByText("PT Contoh Komunikasi")).toBeInTheDocument();
    expect(screen.getByText("Memenuhi")).toBeInTheDocument();
    expect(screen.getByText("Hybrid")).toBeInTheDocument();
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

  it("supports 1-click forward progression, flexible stage dialog, and overflow menu links", () => {
    const onMove = vi.fn();
    render(
      <ApplicationCard
        card={card()}
        moves={["preparing", "applied", "withdrawn"]}
        onMove={onMove}
      />,
    );

    // 1-click next step button
    fireEvent.click(screen.getByRole("button", { name: /Lanjut: Persiapan/ }));
    expect(onMove).toHaveBeenCalledWith("preparing");

    // Stage picker dialog allows jumping directly to Dilamar or archiving
    fireEvent.click(
      screen.getByRole("button", { name: /Pindahkan ke tahap lain/ }),
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Dilamar" })).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Arsipkan / batalkan" }),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Dilamar" }));
    expect(onMove).toHaveBeenCalledWith("applied");

    // Overflow menu exposes Lembar bedah & Latihan wawancara
    fireEvent.click(screen.getByRole("button", { name: /Opsi lain untuk PR Intern/ }));
    expect(screen.getByRole("menuitem", { name: /Lihat lembar bedah/ })).toHaveAttribute(
      "href",
      "/hasil/ext-1",
    );
    expect(screen.getByRole("menuitem", { name: /Latihan wawancara/ })).toHaveAttribute(
      "href",
      "/latihan?posting=posting-1",
    );
  });

  it("disables the move button when there is nowhere to go", () => {
    render(
      <ApplicationCard card={card({ status: "result" })} moves={[]} onMove={() => {}} />,
    );
    expect(screen.getByRole("button", { name: /Pindahkan ke/ })).toBeDisabled();
  });
});

describe("KanbanBoard", () => {
  it("renders all 6 spacious columns and puts cards in the right column", () => {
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
  it("shows all 6 stage chips and filters cards cleanly", () => {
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
    expect(screen.getByRole("button", { name: "Wawancara (0)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hasil (0)" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Dilamar \(1\)/ }));
    const cards = screen.getAllByTestId("board-card");
    expect(cards).toHaveLength(1);
    expect(within(cards[0]).getByText("Social Media Intern")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Semua \(2\)/ }));
    expect(screen.getAllByTestId("board-card")).toHaveLength(2);
  });
});

describe("ApplicationStepper", () => {
  it("renders clickable links for non-active steps and active stage badge on mobile", () => {
    render(
      <ApplicationStepper
        current="kelayakan"
        postingId="post-42"
        extractionId="ext-99"
      />,
    );

    expect(screen.getByRole("link", { name: /Lembar bedah/ })).toHaveAttribute(
      "href",
      "/hasil/ext-99",
    );
    expect(screen.getByRole("link", { name: /Peta persiapan/ })).toHaveAttribute(
      "href",
      "/peta/post-42",
    );
    expect(screen.getByTestId("mobile-step-badge")).toHaveTextContent(
      "2/3·Cek kelayakan",
    );
  });
});

// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApplicationCard, type BoardCard } from "./application-card";

afterEach(cleanup);

const BASE_CARD: BoardCard = {
  id: "app-1",
  postingId: "post-1",
  title: "Frontend Intern",
  company: "PT Contoh Teknologi",
  deadline: "2027-01-20",
  status: "preparing",
  done: 2,
  total: 5,
};

describe("ApplicationCard", () => {
  it("renders personal notes preview when notes exist and hides it when absent", () => {
    const { rerender } = render(
      <ApplicationCard
        card={{ ...BASE_CARD, notes: "Portal: karir.contoh.id / HR Dina" }}
        moves={["ready", "withdrawn"]}
        onMove={vi.fn()}
      />,
    );

    expect(screen.getByTestId("board-card-notes")).toHaveTextContent(
      "Portal: karir.contoh.id / HR Dina",
    );

    rerender(
      <ApplicationCard
        card={{ ...BASE_CARD, notes: null }}
        moves={["ready", "withdrawn"]}
        onMove={vi.fn()}
      />,
    );

    expect(screen.queryByTestId("board-card-notes")).toBeNull();
  });

  it("supports compare toggle button and delete trigger callback", () => {
    const onDelete = vi.fn();
    const onToggleCompare = vi.fn();

    render(
      <ApplicationCard
        card={BASE_CARD}
        moves={["ready", "withdrawn"]}
        onMove={vi.fn()}
        onDelete={onDelete}
        compareMode
        compareSelected
        onToggleCompare={onToggleCompare}
      />,
    );

    const compareBtn = screen.getByRole("button", {
      name: "Batalkan pilihan Frontend Intern",
    });
    expect(compareBtn).toHaveTextContent("Dipilih");
    expect(compareBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(compareBtn);
    expect(onToggleCompare).toHaveBeenCalledOnce();

    fireEvent.click(
      screen.getByRole("button", { name: "Opsi lain untuk Frontend Intern" }),
    );
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Hapus lamaran Frontend Intern" }),
    );
    expect(onDelete).toHaveBeenCalledOnce();
  });
});

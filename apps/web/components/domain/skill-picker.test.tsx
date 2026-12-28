// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SkillPicker } from "./skill-picker";

afterEach(cleanup);

describe("SkillPicker", () => {
  it("keeps the default Populer tab compact instead of rendering all 120+ skills at once", () => {
    render(<SkillPicker skills={[]} onChange={vi.fn()} />);

    const group = screen.getByRole("group", { name: "Pilihan keterampilan" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons.length).toBeGreaterThanOrEqual(12);
    expect(buttons.length).toBeLessThanOrEqual(24);
  });

  it("switches category tabs to surface domain-specific Indonesian internship skills", () => {
    render(<SkillPicker skills={[]} onChange={vi.fn()} />);

    fireEvent.click(screen.getByRole("tab", { name: "Teknik" }));
    expect(screen.getByRole("button", { name: "solidworks" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "autocad" })).toBeInTheDocument();
  });

  it("searches across canonical keys and aliases, and toggles selection", () => {
    const onChange = vi.fn();
    render(<SkillPicker skills={["copywriting"]} onChange={onChange} />);

    // Search by alias ("postgresql" -> canonical "sql")
    const input = screen.getByPlaceholderText(/Cari dari 120\+/);
    fireEvent.change(input, { target: { value: "postgresql" } });

    const sqlButton = screen.getByRole("button", { name: "sql" });
    fireEvent.click(sqlButton);
    expect(onChange).toHaveBeenCalledWith(["copywriting", "sql"]);

    // Selected chip exposes remove button
    fireEvent.click(screen.getByRole("button", { name: "Hapus copywriting" }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("adds a custom skill when not in taxonomy suggestions", () => {
    const onChange = vi.fn();
    render(<SkillPicker skills={[]} onChange={onChange} />);

    const input = screen.getByPlaceholderText(/Cari dari 120\+/);
    fireEvent.change(input, { target: { value: "kalibrasi instrumen" } });
    expect(screen.getByText(/Tidak ada di daftar saran/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Tambah/ }));
    expect(onChange).toHaveBeenCalledWith(["kalibrasi instrumen"]);
  });
});

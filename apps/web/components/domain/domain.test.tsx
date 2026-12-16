// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { EligibilityBanner } from "./eligibility-banner";
import { EvidenceText } from "./evidence-text";
import { FieldCard } from "./field-card";
import { MetricBar } from "./metric-bar";
import { PasteBox } from "./paste-box";
import { RouteTimeline } from "./route-timeline";
import { StatusChip } from "./status-chip";
import { TaskItem } from "./task-item";

describe("StatusChip", () => {
  it("uses Indonesian labels per tone", () => {
    const { rerender } = render(<StatusChip tone="ok" />);
    expect(screen.getByText("Terpenuhi")).toBeInTheDocument();
    rerender(<StatusChip tone="neutral" />);
    expect(screen.getByText("Tidak disebutkan")).toBeInTheDocument();
  });

  it("accepts custom copy", () => {
    render(<StatusChip tone="warn">IPK kurang 0,2</StatusChip>);
    expect(screen.getByText("IPK kurang 0,2")).toBeInTheDocument();
  });
});

describe("FieldCard", () => {
  it("shows value, quote, and fires edit", () => {
    const onEdit = vi.fn();
    render(
      <FieldCard
        label="Minimal semester"
        value="Semester 5"
        tone="ok"
        quote="minimal semester 5"
        onEdit={onEdit}
      />,
    );
    expect(screen.getByText("Semester 5")).toBeInTheDocument();
    expect(screen.getByText(/minimal semester 5/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ubah Minimal semester" }));
    expect(onEdit).toHaveBeenCalledOnce();
  });
});

describe("EvidenceText", () => {
  it("wraps only the highlighted range and reports focus", () => {
    const onFocus = vi.fn();
    const text = "Kandidat minimal semester 5 dan IPK 3,00.";
    render(
      <EvidenceText
        text={text}
        highlights={[
          { id: "h1", start: 17, end: 28 },
          { id: "bad", start: 40, end: 10 },
        ]}
        onHighlightFocus={onFocus}
      />,
    );
    const mark = screen.getByText("semester 5");
    expect(mark.tagName).toBe("MARK");
    expect(document.querySelectorAll("mark")).toHaveLength(1);
    fireEvent.focus(mark);
    expect(onFocus).toHaveBeenCalledWith("h1");
  });
});

describe("TaskItem", () => {
  it("toggles through the 44px checkbox and shows urgency", () => {
    const onCheckedChange = vi.fn();
    render(
      <TaskItem
        title="Perbarui CV"
        due="H-3 · 19 Des"
        urgent
        source="template"
        checked={false}
        onCheckedChange={onCheckedChange}
      />,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Perbarui CV" }));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(screen.getByText("Mendesak")).toBeInTheDocument();
    expect(screen.getByText("template")).toBeInTheDocument();
  });
});

describe("MetricBar", () => {
  it("clamps values and exposes aria-valuenow", () => {
    render(<MetricBar label="Tempo" value={150} display="142 kata/menit" />);
    const bar = screen.getByRole("progressbar", { name: "Tempo" });
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByText("142 kata/menit")).toBeInTheDocument();
    expect(screen.getByTestId("metric-fill")).toHaveStyle({ width: "100%" });
  });
});

describe("PasteBox", () => {
  it("counts characters and warns past the limit", () => {
    const onChange = vi.fn();
    render(<PasteBox value={"x".repeat(21)} onChange={onChange} maxLength={20} />);
    expect(screen.getByText("21 / 20 karakter")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Teks terlalu panjang");
  });
});

describe("EligibilityBanner", () => {
  it("renders tone, title, and description", () => {
    render(
      <EligibilityBanner
        tone="warn"
        title="Perlu satu perbaikan"
        description="IPK kurang 0,2 dari syarat."
      />,
    );
    const banner = screen.getByTestId("eligibility-banner");
    expect(banner).toHaveAttribute("data-tone", "warn");
    expect(screen.getByText("Perlu satu perbaikan")).toBeInTheDocument();
  });
});

describe("RouteTimeline", () => {
  it("marks each milestone state", () => {
    render(
      <RouteTimeline
        items={[
          { key: "a", label: "Hari ini", date: "16 Des", state: "now" },
          { key: "b", label: "Kirim", date: "23 Des", state: "next" },
        ]}
      />,
    );
    expect(screen.getByTestId("route-timeline")).toHaveAttribute(
      "data-orientation",
      "vertical",
    );
    expect(screen.getByText("Hari ini").closest("li")).toHaveAttribute(
      "data-state",
      "now",
    );
  });
});

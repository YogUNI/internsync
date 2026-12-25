import { describe, expect, it } from "vitest";

import type { PlanTask } from "@/lib/api/client";

import {
  countdownLabel,
  daysBetween,
  formatDue,
  isUrgent,
  isoOf,
  parseISODate,
  progressOf,
  sourceLabel,
  timelineFor,
} from "./view";

function task(overrides: Partial<PlanTask> = {}): PlanTask {
  return {
    id: "t-1",
    title: "Rapikan CV",
    description: null,
    due_date: "2026-11-13",
    status: "todo",
    source: "template",
    template_key: "siapkan_cv",
    sort_order: 0,
    urgent: false,
    ...overrides,
  };
}

const TODAY = new Date(2026, 10, 17); // 17 Nov 2026

describe("plan view helpers", () => {
  it("formats short Indonesian dates", () => {
    expect(formatDue("2026-11-13")).toBe("13 Nov");
    expect(formatDue("2026-08-01")).toBe("1 Agu");
    expect(formatDue(null)).toBe("Tanpa tanggal");
    expect(formatDue("bukan tanggal")).toBe("Tanpa tanggal");
    expect(isoOf(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("counts progress", () => {
    const progress = progressOf([
      task({ status: "done" }),
      task({ id: "t-2", status: "todo" }),
      task({ id: "t-3", status: "done" }),
      task({ id: "t-4", status: "doing" }),
    ]);
    expect(progress).toEqual({ done: 2, total: 4, percent: 50 });
    expect(progressOf([])).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it("marks tasks due within three days as urgent, but not finished ones", () => {
    expect(isUrgent(task({ due_date: "2026-11-18" }), TODAY)).toBe(true);
    expect(isUrgent(task({ due_date: "2026-11-17" }), TODAY)).toBe(true);
    expect(isUrgent(task({ due_date: "2026-11-25" }), TODAY)).toBe(false);
    expect(isUrgent(task({ due_date: "2026-11-18", status: "done" }), TODAY)).toBe(
      false,
    );
    expect(isUrgent(task({ due_date: null }), TODAY)).toBe(false);
  });

  it("labels task sources in Indonesian", () => {
    expect(sourceLabel("template")).toBe("Dari templat");
    expect(sourceLabel("gap")).toBe("Dari syarat yang belum terpenuhi");
    expect(sourceLabel("guide")).toBe("Dari panduan yang kamu tempel");
    expect(sourceLabel("user")).toBe("Tugasmu");
    expect(sourceLabel("lain")).toBe("lain");
  });

  it("builds the route from today to the deadline", () => {
    const items = timelineFor(
      [
        task({ id: "a", due_date: "2026-11-10" }), // sudah lewat
        task({ id: "b", due_date: "2026-11-19", title: "Rapikan CV" }),
        task({ id: "c", due_date: "2026-11-21", title: "Tulis surat lamaran" }),
        task({ id: "d", due_date: "2026-11-21", title: "Kirim lamaran" }),
      ],
      "2026-11-30",
      TODAY,
    );
    expect(items.map((item) => item.state)).toEqual(["now", "next", "next", "next"]);
    expect(items[0]).toMatchObject({ label: "Hari ini", date: "17 Nov" });
    expect(items[1]).toMatchObject({ label: "Rapikan CV", date: "19 Nov" });
    expect(items[2]).toMatchObject({ label: "2 tugas", date: "21 Nov" });
    expect(items[3]).toMatchObject({ label: "Tenggat lamaran", date: "30 Nov" });
  });

  it("skips finished tasks and duplicate dates on the route", () => {
    const items = timelineFor(
      [
        task({ id: "a", due_date: "2026-11-19", status: "done" }),
        task({ id: "b", due_date: "2026-11-21" }),
      ],
      "2026-11-21",
      TODAY,
    );
    expect(items.map((item) => item.key)).toEqual(["today", "due-2026-11-21"]);
    expect(items[1]?.label).toBe("Rapikan CV");
  });

  it("handles a missing deadline and no upcoming tasks", () => {
    expect(timelineFor([], null, TODAY)).toEqual([
      { key: "today", label: "Hari ini", date: "17 Nov", state: "now" },
    ]);
  });

  it("computes day differences on calendar days", () => {
    expect(daysBetween(new Date(2026, 10, 17, 23), new Date(2026, 10, 18))).toBe(1);
    expect(parseISODate("2026-11-17")?.getDate()).toBe(17);
  });

  it("formats deadline countdown labels in Indonesian", () => {
    expect(countdownLabel("2026-11-30", TODAY)).toBe("H-13");
    expect(countdownLabel("2026-11-17", TODAY)).toBe("Hari ini");
    expect(countdownLabel("2026-11-15", TODAY)).toBe("Lewat 2 hari");
    expect(countdownLabel(null, TODAY)).toBeNull();
  });
});
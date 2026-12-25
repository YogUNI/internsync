import { describe, expect, it } from "vitest";

import type { RequirementsResult } from "./client";
import {
  FIELD_GROUPS,
  FIELD_ORDER,
  buildCorrections,
  buildHighlights,
  displayValue,
  fieldEntries,
  formatFieldValue,
  listItemsOf,
  parseInput,
  statusMeta,
  summarizeFields,
} from "./fields";

const RESULT: RequirementsResult = {
  position: {
    value: "PR Intern",
    status: "ditemukan",
    confidence: 0.9,
    evidence: [{ quote: "PR Intern", start: 8, end: 17 }],
  },
  deadline: {
    value: "2026-11-20",
    status: "ditemukan",
    confidence: 0.8,
    evidence: [{ quote: "20 November 2026" }],
  },
  required_documents: {
    value: ["cv", "portofolio"],
    status: "ditemukan",
    confidence: 0.9,
    evidence: [],
  },
};

describe("field helpers", () => {
  it("lists all 17 fields with Indonesian labels", () => {
    const entries = fieldEntries(RESULT);
    expect(entries).toHaveLength(17);
    expect(entries.map((entry) => entry.name)).toEqual([...FIELD_ORDER]);
    expect(entries[0].label).toBe("Posisi");
    expect(entries.find((entry) => entry.name === "min_gpa")?.label).toBe(
      "IPK minimum",
    );
  });

  it("renders arrays and empty values", () => {
    expect(displayValue(RESULT.required_documents!)).toBe("cv, portofolio");
    expect(displayValue({})).toBe("—");
    expect(displayValue({ value: [] })).toBe("—");
  });

  it("maps statuses to chips", () => {
    expect(statusMeta("ditemukan").tone).toBe("ok");
    expect(statusMeta("ambigu").tone).toBe("warn");
    expect(statusMeta("tidak_disebutkan").tone).toBe("neutral");
  });
});

describe("parseInput", () => {
  it("turns comma lists into arrays", () => {
    expect(parseInput("required_skills", "Canva, Excel ,,")).toEqual([
      "Canva",
      "Excel",
    ]);
  });

  it("parses numbers and clears empty input", () => {
    expect(parseInput("min_gpa", "3,25")).toBe(3.25);
    expect(parseInput("min_semester", "akhir")).toBe("akhir");
    expect(parseInput("min_semester", "  ")).toBeNull();
  });

  it("keeps plain text", () => {
    expect(parseInput("position", " PR Intern ")).toBe("PR Intern");
  });
});

describe("buildCorrections", () => {
  it("only includes changed fields", () => {
    const corrections = buildCorrections(RESULT, {
      position: "PR Intern",
      deadline: "2026-12-01",
      min_gpa: 3.2,
    });
    expect(corrections).toEqual([
      { field: "deadline", new_value: "2026-12-01" },
      { field: "min_gpa", new_value: 3.2 },
    ]);
  });

  it("treats empty as a clear", () => {
    expect(buildCorrections(RESULT, { position: "" })).toEqual([
      { field: "position", new_value: null },
    ]);
  });

  it("compares lists structurally", () => {
    expect(
      buildCorrections(RESULT, { required_documents: ["cv", "portofolio"] }),
    ).toEqual([]);
    expect(
      buildCorrections(RESULT, { required_documents: ["cv"] }),
    ).toHaveLength(1);
  });
});

describe("buildHighlights", () => {
  const text = "Posisi: PR Intern\nBatas: 20 November 2026";

  it("uses evidence offsets when they match the text", () => {
    const spans = buildHighlights(RESULT, text);
    const position = spans.find((span) => span.id === "position");
    expect(position).toEqual({ id: "position", start: 8, end: 17 });
  });

  it("falls back to searching for the quote", () => {
    const spans = buildHighlights(RESULT, text);
    const deadline = spans.find((span) => span.id === "deadline");
    expect(deadline?.start).toBe(text.indexOf("20 November 2026"));
  });

  it("returns nothing without source text", () => {
    expect(buildHighlights(RESULT, "")).toEqual([]);
  });
});

describe("presentation helpers", () => {
  it("groups all 17 fields without duplicates or omissions", () => {
    const grouped = FIELD_GROUPS.flatMap((group) => [...group.fields]);
    expect(grouped).toHaveLength(17);
    expect(new Set(grouped)).toEqual(new Set(FIELD_ORDER));
  });

  it("formats dates, decimal GPA, semester, duration, work mode, and documents in Indonesian", () => {
    expect(
      formatFieldValue("deadline", { value: "2027-01-20", status: "ditemukan" }),
    ).toBe("20 Jan 2027");
    expect(
      formatFieldValue("min_gpa", { value: 3, status: "ditemukan" }),
    ).toBe("3,00");
    expect(
      formatFieldValue("min_semester", { value: 5, status: "ditemukan" }),
    ).toBe("Minimal semester 5");
    expect(
      formatFieldValue("min_semester", { value: "akhir", status: "ditemukan" }),
    ).toBe("Semester akhir");
    expect(
      formatFieldValue("duration_months", { value: 6, status: "ditemukan" }),
    ).toBe("6 bulan");
    expect(
      formatFieldValue("work_mode", { value: "hybrid", status: "ditemukan" }),
    ).toBe("Hybrid");
    expect(
      listItemsOf("required_documents", {
        value: ["cv", "portofolio", "surat_pengantar"],
        status: "ditemukan",
      }),
    ).toEqual(["CV", "Portofolio", "Surat pengantar"]);
    expect(formatFieldValue("contact", {})).toBe("Belum disebutkan");
  });

  it("summarizes found, ambiguous, missing, and edited counts", () => {
    const summary = summarizeFields(RESULT, { min_gpa: 3.2 });
    expect(summary).toEqual({
      total: 17,
      found: 4,
      ambiguous: 0,
      missing: 13,
      edited: 1,
    });
  });
});
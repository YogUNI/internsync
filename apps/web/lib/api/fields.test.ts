import { describe, expect, it } from "vitest";

import type { RequirementsResult } from "./client";
import {
  FIELD_ORDER,
  buildCorrections,
  buildHighlights,
  displayValue,
  fieldEntries,
  parseInput,
  statusMeta,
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
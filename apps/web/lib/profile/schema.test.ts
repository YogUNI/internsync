import { describe, expect, it } from "vitest";

import { normalizeSkills, semesterError } from "./schema";

describe("semesterError", () => {
  it("allows empty, 1, and 14", () => {
    expect(semesterError("")).toBeNull();
    expect(semesterError("1")).toBeNull();
    expect(semesterError("14")).toBeNull();
  });

  it("rejects out-of-range and non-numeric values", () => {
    expect(semesterError("0")).toBe("Semester harus angka 1–14.");
    expect(semesterError("15")).toBe("Semester harus angka 1–14.");
    expect(semesterError("1.5")).toBe("Semester harus angka 1–14.");
    expect(semesterError("abc")).toBe("Semester harus angka 1–14.");
  });
});

describe("normalizeSkills", () => {
  it("trims, lowercases, and dedupes", () => {
    expect(normalizeSkills([" Figma ", "figma", "Copy  Writing", ""])).toEqual([
      "figma",
      "copy writing",
    ]);
  });

  it("caps the number of skills", () => {
    const values = Array.from({ length: 25 }, (_, i) => `skill-${i}`);
    expect(normalizeSkills(values, 20)).toHaveLength(20);
  });
});
import { describe, expect, it } from "vitest";

import {
  buildProfilePayload,
  gpaError,
  normalizeSkills,
  parseGpa,
  semesterError,
} from "./schema";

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

describe("gpaError & parseGpa", () => {
  it("accepts blank, dot, and Indonesian comma values between 0 and 4", () => {
    expect(gpaError("")).toBeNull();
    expect(gpaError("3,45")).toBeNull();
    expect(gpaError("3.75")).toBeNull();
    expect(gpaError("4")).toBeNull();
    expect(parseGpa("3,45")).toBe(3.45);
    expect(parseGpa("")).toBeNull();
  });

  it("rejects out-of-range or malformed values", () => {
    expect(gpaError("4.5")).toContain("0,00");
    expect(gpaError("-1")).not.toBeNull();
    expect(gpaError("abc")).not.toBeNull();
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

describe("buildProfilePayload", () => {
  it("trims empty values to null and normalizes skills, gpa, interests, final_year", () => {
    expect(
      buildProfilePayload({
        programName: "  Ilmu Komunikasi  ",
        semester: "6",
        finalYear: true,
        gpa: "3,55",
        interests: [" Data Analytics ", "data analytics"],
        skills: [" Figma ", "figma", "Copy Writing"],
        documents: ["cv"],
      }),
    ).toEqual({
      program_name: "Ilmu Komunikasi",
      semester: 6,
      final_year: true,
      gpa: 3.55,
      interests: ["data analytics"],
      skills: ["figma", "copy writing"],
      documents_owned: ["cv"],
      experiences: [],
    });
  });

  it("keeps blank optional fields as null/defaults", () => {
    expect(
      buildProfilePayload({
        programName: "   ",
        semester: "",
        skills: [],
        documents: [],
      }),
    ).toEqual({
      program_name: null,
      semester: null,
      final_year: false,
      gpa: null,
      interests: [],
      skills: [],
      documents_owned: [],
      experiences: [],
    });
  });
});

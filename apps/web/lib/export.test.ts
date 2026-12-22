import { describe, expect, it } from "vitest";

import { exportFilename } from "./export";

describe("exportFilename", () => {
  it("uses the local calendar date with a two-digit month and day", () => {
    expect(exportFilename(new Date(2026, 11, 22, 9, 0))).toBe(
      "internsync-export-2026-12-22.json",
    );
    expect(exportFilename(new Date(2027, 0, 5, 23, 59))).toBe(
      "internsync-export-2027-01-05.json",
    );
  });
});

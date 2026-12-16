import { describe, expect, it } from "vitest";

import { safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it("keeps internal paths", () => {
    expect(safeNextPath("/papan")).toBe("/papan");
  });

  it("rejects external and protocol-relative paths", () => {
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });

  it("uses the provided fallback", () => {
    expect(safeNextPath(null, "/beranda")).toBe("/beranda");
  });
});
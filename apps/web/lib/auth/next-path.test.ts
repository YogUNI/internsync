import { describe, expect, it } from "vitest";

import { safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it("keeps internal paths including query and hash", () => {
    expect(safeNextPath("/papan")).toBe("/papan");
    expect(safeNextPath("/lowongan?domain=data#hasil")).toBe(
      "/lowongan?domain=data#hasil",
    );
  });

  it("rejects external, protocol-relative, backslash, and control-char paths (H-02)", () => {
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example/beranda")).toBe("/");
    expect(safeNextPath("/beranda\nLocation: https://evil.example")).toBe("/");
    expect(safeNextPath("")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });

  it("uses the provided fallback", () => {
    expect(safeNextPath(null, "/beranda")).toBe("/beranda");
  });
});
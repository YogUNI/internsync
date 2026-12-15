import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it("joins class names", () => {
    expect(cn("p-2", "text-sm")).toBe("p-2 text-sm");
  });

  it("drops falsy values and resolves conflicting utilities", () => {
    expect(cn("p-2", false && "hidden", undefined, "p-4")).toBe("p-4");
  });
});

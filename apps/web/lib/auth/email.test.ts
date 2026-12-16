import { describe, expect, it } from "vitest";

import { emailSchema } from "./email";

describe("emailSchema", () => {
  it("accepts a valid address", () => {
    expect(emailSchema.safeParse({ email: "uji@internsync.test" }).success).toBe(
      true,
    );
  });

  it("trims surrounding spaces", () => {
    expect(emailSchema.parse({ email: "  uji@internsync.test " }).email).toBe(
      "uji@internsync.test",
    );
  });

  it("rejects empty and malformed addresses", () => {
    expect(emailSchema.safeParse({ email: "   " }).success).toBe(false);
    expect(emailSchema.safeParse({ email: "bukan-email" }).success).toBe(false);
  });
});
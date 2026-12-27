import { describe, expect, it } from "vitest";

import {
  emailSchema,
  resetPasswordSchema,
  signInPasswordSchema,
  signUpPasswordSchema,
} from "./email";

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

describe("password auth schemas", () => {
  it("validates sign-in with email and non-empty password", () => {
    expect(
      signInPasswordSchema.safeParse({
        email: "uji@internsync.test",
        password: "rahasia123",
      }).success,
    ).toBe(true);
    expect(
      signInPasswordSchema.safeParse({
        email: "uji@internsync.test",
        password: "",
      }).success,
    ).toBe(false);
  });

  it("enforces minimum 8 chars and matching confirmPassword on sign-up and reset", () => {
    expect(
      signUpPasswordSchema.safeParse({
        email: "uji@internsync.test",
        password: "short",
        confirmPassword: "short",
      }).success,
    ).toBe(false);

    expect(
      signUpPasswordSchema.safeParse({
        email: "uji@internsync.test",
        password: "password123",
        confirmPassword: "password456",
      }).success,
    ).toBe(false);

    expect(
      signUpPasswordSchema.safeParse({
        email: "uji@internsync.test",
        password: "password123",
        confirmPassword: "password123",
      }).success,
    ).toBe(true);

    expect(
      resetPasswordSchema.safeParse({
        password: "password123",
        confirmPassword: "password123",
      }).success,
    ).toBe(true);
  });
});

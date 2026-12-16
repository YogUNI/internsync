import { afterEach, describe, expect, it, vi } from "vitest";

import { supabaseEnv } from "./env";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("supabaseEnv", () => {
  it("returns null when the public env vars are missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    expect(supabaseEnv()).toBeNull();
  });

  it("returns url and key when both are configured", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_test");
    expect(supabaseEnv()).toEqual({
      url: "http://127.0.0.1:54321",
      key: "sb_publishable_test",
    });
  });
});
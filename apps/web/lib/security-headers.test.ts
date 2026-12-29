import { describe, expect, it } from "vitest";

import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
} from "./security-headers";

describe("buildContentSecurityPolicy", () => {
  it("includes strict framing, object, and base-uri directives", () => {
    const csp = buildContentSecurityPolicy({
      supabaseUrl: "https://proj.supabase.co",
      apiUrl: "https://api.internsync.id",
      isDev: false,
    });

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("font-src 'self' data:");
    expect(csp).toContain("img-src 'self' data: blob:");
    expect(csp).toContain("media-src 'self' blob:");
    expect(csp).toContain("worker-src 'self' blob:");
  });

  it("adds Supabase HTTP+WS origins and API origin to connect-src without duplicates", () => {
    const csp = buildContentSecurityPolicy({
      supabaseUrl: "https://proj.supabase.co/rest/v1",
      apiUrl: "https://api.internsync.id/v1",
      isDev: false,
    });

    expect(csp).toContain(
      "connect-src 'self' blob: https://proj.supabase.co wss://proj.supabase.co https://api.internsync.id",
    );
  });

  it("adds ws:// for local http Supabase and omits upgrade-insecure-requests on http origins", () => {
    const csp = buildContentSecurityPolicy({
      supabaseUrl: "http://127.0.0.1:57021",
      apiUrl: "http://127.0.0.1:8005",
      isDev: false,
    });

    expect(csp).toContain(
      "connect-src 'self' blob: http://127.0.0.1:57021 ws://127.0.0.1:57021 http://127.0.0.1:8005",
    );
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("enables upgrade-insecure-requests in production when all remote origins are https", () => {
    const csp = buildContentSecurityPolicy({
      supabaseUrl: "https://proj.supabase.co",
      apiUrl: "https://api.internsync.id",
      isDev: false,
    });

    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("allows unsafe-eval only in development mode", () => {
    const devCsp = buildContentSecurityPolicy({
      supabaseUrl: "http://127.0.0.1:54321",
      apiUrl: "http://localhost:8000",
      isDev: true,
    });

    expect(devCsp).toContain("script-src 'self' 'unsafe-inline' 'unsafe-eval'");
    expect(devCsp).not.toContain("upgrade-insecure-requests");
  });

  it("ignores invalid or non-http(s) URLs gracefully", () => {
    const csp = buildContentSecurityPolicy({
      supabaseUrl: "javascript:alert(1)",
      apiUrl: "not-a-url",
      isDev: false,
    });

    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toContain("javascript:");
    expect(csp).not.toContain("not-a-url");
  });
});

describe("buildSecurityHeaders", () => {
  it("returns all six required security headers with microphone=(self)", () => {
    const headers = buildSecurityHeaders({
      supabaseUrl: "https://proj.supabase.co",
      apiUrl: "https://api.internsync.id",
      isDev: false,
    });
    const byKey = new Map(headers.map((h) => [h.key, h.value]));

    expect(byKey.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect(byKey.get("Strict-Transport-Security")).toBe(
      "max-age=31536000; includeSubDomains",
    );
    expect(byKey.get("X-Content-Type-Options")).toBe("nosniff");
    expect(byKey.get("X-Frame-Options")).toBe("DENY");
    expect(byKey.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(byKey.get("Permissions-Policy")).toBe(
      "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)",
    );
    expect(headers).toHaveLength(6);
  });
});

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const exchangeCodeForSessionMock = vi.fn();
const maybeSingleMock = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      exchangeCodeForSession: exchangeCodeForSessionMock,
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: maybeSingleMock,
        }),
      }),
    }),
  }),
}));

import { GET } from "./route";

beforeEach(() => {
  exchangeCodeForSessionMock.mockReset();
  maybeSingleMock.mockReset();
});

describe("GET /auth/callback new-user onboarding routing", () => {
  it("routes brand-new users (no profile) to /mulai even when next=/beranda is present", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({
      data: { user: { id: "new-user-1" } },
      error: null,
    });
    maybeSingleMock.mockResolvedValue({ data: null, error: null });

    const req = new NextRequest(
      "http://localhost:3000/auth/callback?code=abc&next=%2Fberanda",
    );
    const res = await GET(req);
    expect(res.headers.get("location")).toBe("http://localhost:3000/mulai");
  });

  it("routes brand-new users to explicit deep links like /papan when requested", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({
      data: { user: { id: "new-user-2" } },
      error: null,
    });
    maybeSingleMock.mockResolvedValue({ data: null, error: null });

    const req = new NextRequest(
      "http://localhost:3000/auth/callback?code=abc&next=%2Fpapan",
    );
    const res = await GET(req);
    expect(res.headers.get("location")).toBe("http://localhost:3000/papan");
  });

  it("routes returning users with an existing profile directly to /beranda", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({
      data: { user: { id: "existing-user" } },
      error: null,
    });
    maybeSingleMock.mockResolvedValue({
      data: { user_id: "existing-user" },
      error: null,
    });

    const req = new NextRequest(
      "http://localhost:3000/auth/callback?code=abc",
    );
    const res = await GET(req);
    expect(res.headers.get("location")).toBe("http://localhost:3000/beranda");
  });

  it("routes internal team admins straight to /admin without student /mulai onboarding", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({
      data: {
        user: { id: "admin-1", app_metadata: { role: "admin" } },
      },
      error: null,
    });

    const req = new NextRequest(
      "http://localhost:3000/auth/callback?code=abc",
    );
    const res = await GET(req);
    expect(res.headers.get("location")).toBe("http://localhost:3000/admin");
    expect(maybeSingleMock).not.toHaveBeenCalled();
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createExtraction,
  confirmGuestExtraction,
  type ExtractionResponse,
} from "./client";
import { ApiProblem, canFillManually, parseProblem, problemMessage } from "./problem";

const GUEST_RESPONSE: ExtractionResponse = {
  ticket: "a.b.c",
  status: "needs_review",
  pipeline_version: "0.1.0",
  cost_usd: 0,
  result: {},
  guest_remaining: 4,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("problem copy", () => {
  it("maps documented codes to Indonesian copy", async () => {
    const response = new Response(
      JSON.stringify({
        status: 422,
        code: "link_unreadable",
        detail: "",
        request_id: "abc",
      }),
      { status: 422, headers: { "content-type": "application/problem+json" } },
    );
    const problem = await parseProblem(response);
    expect(problem).toBeInstanceOf(ApiProblem);
    expect(problem.code).toBe("link_unreadable");
    expect(problem.requestId).toBe("abc");
    expect(problemMessage(problem)).toContain("Tempel teks lowongannya");
    expect(canFillManually(problem)).toBe(false);
  });

  it("offers manual entry when LLM budget is gone", () => {
    const problem = new ApiProblem({ status: 503, code: "budget_exhausted" });
    expect(canFillManually(problem)).toBe(true);
    expect(problemMessage(problem)).toContain("isi syarat manual");
  });

  it("falls back for unknown errors and non-JSON bodies", async () => {
    expect(problemMessage(new Error("boom"))).toContain("Tidak bisa menghubungi");
    const problem = await parseProblem(new Response("oops", { status: 500 }));
    expect(problem.code).toBe("internal_error");
    expect(problem.status).toBe(500);
  });
});

describe("api client", () => {
  it("sends guest extractions without Authorization", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(GUEST_RESPONSE));
    vi.stubGlobal("fetch", fetchMock);

    const result = await createExtraction("Posisi: PR Intern");

    expect(result).toEqual(GUEST_RESPONSE);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(headers.get("Authorization")).toBeNull();
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(init.body))).toMatchObject({
      source_type: "text",
      text: "Posisi: PR Intern",
    });
  });

  it("adds the bearer token for signed-in calls", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ posting_id: "uuid" }));
    vi.stubGlobal("fetch", fetchMock);

    await confirmGuestExtraction(
      {
        ticket: "a.b.c",
        corrections: [],
        job_type: "tidak_jelas",
        share_to_community: false,
      },
      "jwt-token",
    );

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/v1/extractions/confirm");
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer jwt-token",
    );
  });

  it("throws ApiProblem with the documented code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          { status: 429, code: "rate_limited", detail: "Tamu dibatasi." },
          429,
        ),
      ),
    );

    await expect(createExtraction("Posisi")).rejects.toMatchObject({
      code: "rate_limited",
      status: 429,
    });
  });
});
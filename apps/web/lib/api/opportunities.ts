/** Typed client wrapper for GET /v1/opportunities (ADR 0016 / G2.2). */

import { apiBaseUrl } from "./client";
import { parseProblem } from "./problem";
import type { components } from "./schema";

export type MatchBreakdown = components["schemas"]["MatchBreakdownOut"];
export type OpportunityItem = components["schemas"]["OpportunityItemOut"];
export type RadarLink = components["schemas"]["RadarLinkOut"];
export type OpportunitiesResponse = components["schemas"]["OpportunitiesResponse"];

export type OpportunitiesQuery = {
  q?: string;
  domain?: string;
  work_mode?: string;
  source_type?: string;
  include_live?: boolean;
  limit?: number;
};

export async function fetchOpportunities(
  query: OpportunitiesQuery = {},
  token?: string | null,
  signal?: AbortSignal,
): Promise<OpportunitiesResponse> {
  const params = new URLSearchParams();
  if (query.q && query.q.trim()) params.set("q", query.q.trim());
  if (query.domain && query.domain !== "all") params.set("domain", query.domain);
  if (query.work_mode && query.work_mode !== "all") {
    params.set("work_mode", query.work_mode);
  }
  if (query.source_type && query.source_type !== "all") {
    params.set("source_type", query.source_type);
  }
  if (typeof query.include_live === "boolean") {
    params.set("include_live", String(query.include_live));
  }
  if (typeof query.limit === "number") {
    params.set("limit", String(query.limit));
  }

  const headers = new Headers({ Accept: "application/json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const qs = params.toString();
  const url = `${apiBaseUrl()}/v1/opportunities${qs ? `?${qs}` : ""}`;
  const response = await fetch(url, { method: "GET", headers, signal });
  if (!response.ok) {
    throw await parseProblem(response);
  }
  return (await response.json()) as OpportunitiesResponse;
}

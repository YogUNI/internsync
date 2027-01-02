/** Typed wrappers around the FastAPI endpoints (docs/05 §2). */

import type { components } from "./schema";
import { parseProblem } from "./problem";

export type ExtractionAccepted = components["schemas"]["ExtractionAccepted"];
export type ExtractionRef = components["schemas"]["ExtractionRef"];
export type ExtractionResponse = ExtractionAccepted | ExtractionRef;
export type ExtractionStored = components["schemas"]["ExtractionStored"];
export type ExtractionDetail = components["schemas"]["ExtractionDetail"];
export type ConfirmRequest = components["schemas"]["ConfirmRequest"];
export type GuestConfirmRequest = components["schemas"]["GuestConfirmRequest"];
export type ConfirmResponse = components["schemas"]["ConfirmResponse"];
export type Correction = components["schemas"]["Correction"];
export type EligibilityRun = components["schemas"]["EligibilityRunOut"];
export type Criterion = components["schemas"]["CriterionOut"];
export type Plan = components["schemas"]["PlanOut"];
export type PlanTask = components["schemas"]["TaskOut"];

export type RequirementsResult = Record<string, FieldView>;

export type FieldView = {
  value?: unknown;
  status?: "ditemukan" | "tidak_disebutkan" | "ambigu";
  confidence?: number;
  evidence?: { quote?: string; start?: number | null; end?: number | null }[];
};

export function isGuestResponse(
  response: ExtractionResponse,
): response is ExtractionRef {
  return "ticket" in response;
}

export type ExportArchive = {
  schema_version: number;
  exported_at: string;
  account: { user_id: string; email: string };
  data: Record<string, unknown>;
};

export function apiBaseUrl(): string {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
  return base.replace(/\/+$/, "");
}

async function request<T>(
  path: string,
  init: RequestInit,
  token?: string | null,
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${apiBaseUrl()}${path}`, {
    ...init,
    headers,
  });
  if (!response.ok) {
    throw await parseProblem(response);
  }
  return (await response.json()) as T;
}

export function createExtraction(
  text: string,
  token?: string | null,
  signal?: AbortSignal,
): Promise<ExtractionResponse> {
  return request<ExtractionResponse>(
    "/v1/extractions",
    {
      method: "POST",
      body: JSON.stringify({ source_type: "text", text, save: true }),
      signal,
    },
    token,
  );
}

export function createExtractionFromUrl(
  url: string,
  token?: string | null,
  signal?: AbortSignal,
): Promise<ExtractionResponse> {
  return request<ExtractionResponse>(
    "/v1/extractions",
    {
      method: "POST",
      body: JSON.stringify({ source_type: "url", url, save: true }),
      signal,
    },
    token,
  );
}

export type PosterMime = "image/png" | "image/jpeg" | "image/webp";

export function createExtractionFromImage(
  imageBase64: string,
  imageMime: PosterMime,
  token?: string | null,
  signal?: AbortSignal,
): Promise<ExtractionResponse> {
  return request<ExtractionResponse>(
    "/v1/extractions",
    {
      method: "POST",
      body: JSON.stringify({
        source_type: "image",
        image_base64: imageBase64,
        image_mime: imageMime,
        save: true,
      }),
      signal,
    },
    token,
  );
}

export function fetchExtraction(
  id: string,
  token: string,
  signal?: AbortSignal,
): Promise<ExtractionDetail> {
  return request<ExtractionDetail>(
    `/v1/extractions/${encodeURIComponent(id)}`,
    { method: "GET", signal },
    token,
  );
}

export function confirmExtraction(
  id: string,
  body: ConfirmRequest,
  token: string,
): Promise<ConfirmResponse> {
  return request<ConfirmResponse>(
    `/v1/extractions/${encodeURIComponent(id)}/confirm`,
    { method: "POST", body: JSON.stringify(body) },
    token,
  );
}

export function confirmGuestExtraction(
  body: GuestConfirmRequest,
  token: string,
): Promise<ConfirmResponse> {
  return request<ConfirmResponse>(
    "/v1/extractions/confirm",
    { method: "POST", body: JSON.stringify(body) },
    token,
  );
}

export function confirmManualExtraction(
  body: ConfirmRequest,
  token: string,
): Promise<ConfirmResponse> {
  return request<ConfirmResponse>(
    "/v1/extractions/manual-confirm",
    { method: "POST", body: JSON.stringify(body) },
    token,
  );
}

export function runEligibility(
  postingId: string,
  token: string,
  signal?: AbortSignal,
): Promise<EligibilityRun> {
  return request<EligibilityRun>(
    `/v1/postings/${encodeURIComponent(postingId)}/eligibility`,
    { method: "POST", signal },
    token,
  );
}

export function buildPlan(
  postingId: string,
  body: {
    job_type?: string | null;
    guide_extraction_id?: string | null;
    guide_step_indexes?: number[] | null;
    regenerate?: boolean;
  },
  token: string,
  signal?: AbortSignal,
): Promise<Plan> {
  return request<Plan>(
    `/v1/postings/${encodeURIComponent(postingId)}/plan`,
    { method: "POST", body: JSON.stringify(body), signal },
    token,
  );
}

export type GuideExtraction = {
  id?: string;
  status: string;
  result?: {
    title?: string | null;
    steps?: {
      title: string;
      description?: string | null;
      kind: string;
      lead_time_days?: number | null;
      documents?: string[];
      evidence?: { quote: string }[];
    }[];
  } | null;
};

export function extractGuide(text: string, token: string): Promise<GuideExtraction> {
  return request<GuideExtraction>(
    "/v1/extractions",
    {
      method: "POST",
      body: JSON.stringify({ doc_kind: "panduan", source_type: "text", text, save: true }),
    },
    token,
  );
}

export function exportMyData(token: string): Promise<ExportArchive> {
  return request<ExportArchive>("/v1/me/export", { method: "GET" }, token);
}

export function deleteAccount(token: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(
    "/v1/me",
    { method: "DELETE", headers: { "X-Confirm-Delete": "true" } },
    token,
  );
}

export type FeedbackTargetType = "extraction" | "eligibility" | "practice" | "assistant";

export function submitFeedback(
  payload: {
    target_type: FeedbackTargetType;
    target_id: string;
    helpful: boolean;
    note?: string;
  },
  token: string,
): Promise<{ id: string; saved: boolean }> {
  return request<{ id: string; saved: boolean }>(
    "/v1/feedback",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    token,
  );
}

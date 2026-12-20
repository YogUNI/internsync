/** `application/problem+json` handling (docs/05 §1). */

export type ProblemBody = {
  type?: string;
  title?: string;
  status: number;
  code: string;
  detail?: string;
  request_id?: string;
};

export class ApiProblem extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;
  readonly requestId?: string;

  constructor(body: ProblemBody) {
    super(body.detail || body.title || body.code);
    this.name = "ApiProblem";
    this.status = body.status;
    this.code = body.code;
    this.detail = body.detail ?? "";
    this.requestId = body.request_id;
  }
}

const FALLBACK: Record<string, string> = {
  validation_error: "Ada isian yang belum pas. Periksa lagi, ya.",
  unauthorized: "Kamu perlu masuk dulu untuk melanjutkan.",
  forbidden: "Kamu tidak punya akses ke bagian ini.",
  not_found: "Yang kamu cari tidak ditemukan.",
  conflict: "Data ini sudah diproses sebelumnya.",
  payload_too_large: "Teksnya terlalu panjang. Ringkas dulu, ya.",
  rate_limited: "Terlalu banyak permintaan. Coba lagi sebentar lagi.",
  link_unreadable: "Tautan itu tidak bisa dibaca. Tempel teks lowongannya langsung, ya.",
  not_a_posting: "Sepertinya ini bukan teks lowongan. Coba tempel bagian syaratnya.",
  llm_unavailable:
    "Pembacaan otomatis sedang tidak tersedia. Kamu masih bisa mengisi syarat manual.",
  budget_exhausted:
    "Kuota pembacaan otomatis hari ini habis. Kamu masih bisa mengisi syarat manual.",
  internal_error: "Ada gangguan di server. Coba lagi sebentar lagi.",
};

export function problemMessage(error: unknown): string {
  if (error instanceof ApiProblem) {
    return FALLBACK[error.code] ?? error.detail ?? "Terjadi kesalahan.";
  }
  return "Tidak bisa menghubungi server. Periksa koneksimu, lalu coba lagi.";
}

/** Codes where the UI should offer the manual form instead of a retry. */
export function canFillManually(error: unknown): boolean {
  return (
    error instanceof ApiProblem &&
    (error.code === "llm_unavailable" || error.code === "budget_exhausted")
  );
}

export async function parseProblem(response: Response): Promise<ApiProblem> {
  let body: Partial<ProblemBody> = {};
  try {
    body = (await response.json()) as Partial<ProblemBody>;
  } catch {
    // Non-JSON error body: fall back to the status code.
  }
  return new ApiProblem({
    status: body.status ?? response.status,
    code: body.code ?? "internal_error",
    title: body.title,
    detail: body.detail,
    request_id: body.request_id,
  });
}
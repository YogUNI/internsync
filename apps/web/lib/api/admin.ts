/**
 * Typed client for Internal Team Admin endpoints (`/v1/admin/*`, ADR 0019 / docs/21).
 * Strictly Zero-PII: never fetches student profiles, transcripts, or raw posting text.
 */

import { apiBaseUrl } from "./client";
import { parseProblem } from "./problem";

export type OpportunityDomain =
  | "teknologi"
  | "data"
  | "desain"
  | "pemasaran"
  | "keuangan"
  | "sdm"
  | "bisnis"
  | "hukum"
  | "teknik"
  | "lainnya";

export type OpportunityWorkMode =
  | "remote"
  | "hybrid"
  | "onsite"
  | "tidak_disebutkan";

export type OpportunityProgramType =
  | "mandiri"
  | "wajib_kuliah"
  | "program_resmi"
  | "tidak_jelas";

export type OpportunitySourceType =
  | "curated"
  | "community_optin"
  | "google_cse";

export type FeedbackTargetType =
  | "assistant"
  | "extraction"
  | "eligibility"
  | "practice";

export type AdminLivePresencePage = {
  route_group: string;
  label: string;
  count: number;
};

export type AdminLivePresence = {
  online_total: number;
  online_logged_in: number;
  online_guests: number;
  active_tabs: number;
  window_seconds: number;
  active_pages: AdminLivePresencePage[];
  measured_at: string;
};

export type AdminMonthlyPoint = {
  month: string;
  new_users: number;
  cumulative_users: number;
  active_users: number;
  extractions: number;
  eligibility_runs: number;
  applications_applied: number;
  practice_sessions: number;
  portfolios_published: number;
  llm_cost_usd: number;
};

export type AdminSupplyDemandItem = {
  domain: OpportunityDomain;
  student_demand: number;
  active_opportunities: number;
  status: "kurang_lowongan" | "seimbang" | "surplus";
};

export type AdminGrowthMetrics = {
  generated_at: string;
  months: number;
  kpis: {
    total_users: number;
    new_users_this_month: number;
    new_users_prev_month: number;
    mom_growth_pct: number | null;
    new_users_7d: number;
    new_users_30d: number;
    dau: number;
    wau: number;
    mau: number;
    returning_users_30d: number;
    onboarding_completed: number;
    onboarding_rate_pct: number;
  };
  monthly_series: AdminMonthlyPoint[];
  application_pipeline: {
    total: number;
    saved: number;
    preparing: number;
    ready: number;
    applied: number;
    interview: number;
    result: number;
    withdrawn: number;
  };
  demographics: {
    profiles_with_program: number;
    top_programs: { program: string; count: number; pct: number }[];
    semester_buckets: { bucket: string; count: number }[];
    top_skills: { skill: string; count: number }[];
  };
  supply_demand_gap: AdminSupplyDemandItem[];
  live_presence: AdminLivePresence;
};

export type AdminOverview = {
  generated_at: string;
  kpis: {
    total_users?: number;
    new_users_this_month?: number;
    mau_30d?: number;
    onboarding_rate_pct?: number;
    extractions_total: number;
    extractions_7d: number;
    postings_total: number;
    confirm_rate_pct: number;
    opportunities_active: number;
    opportunities_expired: number;
    opportunities_archived: number;
    llm_spent_today_usd: number;
    llm_budget_daily_usd: number;
    llm_budget_pct: number;
    feedback_total: number;
    feedback_helpful_pct: number;
  };
  live_presence?: AdminLivePresence;
  runtime_health: {
    supabase_ok: boolean;
    supabase_latency_ms: number;
    ner_onnx_active: boolean;
    ner_model_name: string | null;
    assistant_onnx_active: boolean;
    assistant_model_name: string | null;
    llm_configured: boolean;
    llm_provider: string | null;
    llm_extract_model: string | null;
    llm_dialog_model: string | null;
    llm_key_count: number;
    email_provider: string;
    google_cse_configured: boolean;
  };
  funnel: {
    stage: string;
    label: string;
    count: number;
  }[];
  eligibility_distribution: {
    memenuhi: number;
    perlu_dicek: number;
    belum_memenuhi: number;
    total: number;
  };
  portfolio_adoption: {
    total: number;
    published: number;
    draft: number;
    by_template: {
      "editorial-atelier": number;
      "studio-grid": number;
      "midnight-craft": number;
    };
  };
};

export type AdminOpportunityRow = {
  id: string;
  slug: string;
  title: string;
  company: string;
  domain: OpportunityDomain;
  location: string;
  work_mode: OpportunityWorkMode;
  program_type: OpportunityProgramType;
  min_semester: number | null;
  min_gpa: number | null;
  duration_months: number | null;
  majors: string[];
  skills: string[];
  required_documents: string[];
  deadline: string | null;
  source_platform: string;
  source_url: string | null;
  source_type: OpportunitySourceType;
  description: string;
  is_active: boolean;
  is_expired?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AdminOpportunityListResponse = {
  items: AdminOpportunityRow[];
  total: number;
  counts: {
    all: number;
    active: number;
    expired: number;
    archived: number;
  };
};

export type AdminOpportunityPayload = {
  slug?: string | null;
  title: string;
  company: string;
  domain: OpportunityDomain;
  location: string;
  work_mode: OpportunityWorkMode;
  program_type: OpportunityProgramType;
  min_semester: number | null;
  min_gpa: number | null;
  duration_months: number | null;
  majors: string[];
  skills: string[];
  required_documents: string[];
  deadline: string | null;
  source_platform: string;
  source_url: string | null;
  source_type: OpportunitySourceType;
  description: string;
  is_active: boolean;
};

export type AdminOpportunityDraft = Omit<AdminOpportunityPayload, "slug">;

export type AdminOpportunityDraftResponse = {
  draft: AdminOpportunityDraft;
  pipeline_version: string;
  warnings: string[];
};

export type OpportunityLinkStatus =
  | "ok"
  | "broken"
  | "restricted"
  | "unreachable"
  | "blocked";

export type OpportunityLinkCheckItem = {
  id: string;
  title: string;
  company: string;
  source_url: string;
  status: OpportunityLinkStatus;
  http_status: number | null;
  latency_ms: number;
  detail: string;
};

export type AdminLinkCheckResponse = {
  checked: number;
  checked_at: string;
  summary: {
    ok: number;
    broken: number;
    restricted: number;
    unreachable: number;
    blocked: number;
  };
  results: OpportunityLinkCheckItem[];
};

export type BulkImportRowStatus = "valid" | "duplicate" | "invalid";

export type BulkImportRowReport = {
  row_number: number;
  title: string;
  company: string;
  status: BulkImportRowStatus;
  reason: string;
};

export type AdminBulkImportResponse = {
  dry_run: boolean;
  total_rows: number;
  valid_count: number;
  inserted_count: number;
  skipped_duplicates: number;
  invalid_count: number;
  rows: BulkImportRowReport[];
};

export type AdminAiTelemetry = {
  days: number;
  generated_at: string;
  llm_budget_daily_usd?: number;
  llm_key_count?: number;
  daily_usage: {
    date: string;
    cost_usd: number;
    input_tokens: number;
    output_tokens: number;
    requests: number;
  }[];
  usage_by_kind: {
    kind: string;
    requests: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
  }[];
  usage_by_model: {
    model: string;
    requests: number;
    cost_usd: number;
  }[];
  extraction_perf: {
    total_count: number;
    avg_latency_ms: number;
    p95_latency_ms: number;
    failure_rate_pct: number;
    by_source_type: {
      text: number;
      url: number;
      image: number;
    };
    by_status: {
      confirmed: number;
      needs_review: number;
      failed: number;
    };
    top_errors: {
      error_code: string;
      count: number;
    }[];
  };
  field_corrections_total: number;
  field_corrections: {
    field: string;
    count: number;
    pct: number;
  }[];
  practice_stats: {
    total_sessions: number;
    completed_sessions: number;
    avg_duration_min: number;
    by_scenario: {
      wawancara: number;
      presentasi: number;
      sidang: number;
    };
    by_style: {
      ramah: number;
      standar: number;
      tegas: number;
    };
  };
  golden_benchmarks: {
    ner_indobert_v2: {
      pipeline_version: string;
      core_f1_macro: number;
      overall_f1_macro: number;
      hallucination_rate: number;
      false_fill_rate: number;
      latency_p50_ms: number;
      latency_p95_ms: number;
      example_count: number;
      generated_at: string | null;
    } | null;
    assistant_tier_c: {
      model_name: string;
      intent_accuracy: number;
      intent_macro_f1: number;
      slot_f1: number;
      oos_false_trigger_rate: number;
      ece: number;
      latency_p50_ms: number;
      total: number;
      generated_at: string | null;
    } | null;
    rag_bm25: {
      recall_at_1: number;
      recall_at_3: number;
      mrr_at_3: number;
      latency_p95_ms: number;
      kb_chunk_count: number;
      total_queries: number;
      generated_at: string | null;
    } | null;
  };
  kb_coverage?: {
    total_docs: number;
    total_chunks: number;
    documents: {
      doc_id: string;
      doc_title: string;
      chunk_count: number;
      sample_sections: string[];
      helpful: number;
      unhelpful: number;
    }[];
    unmapped_feedback: {
      helpful: number;
      unhelpful: number;
    };
  };
};

export type AdminTeamMember = {
  id: string;
  email: string;
  created_at: string | null;
  last_sign_in_at: string | null;
  is_self: boolean;
};

export type AdminFeedbackItem = {
  id: string;
  target_type: FeedbackTargetType;
  helpful: boolean;
  note: string | null;
  created_at: string;
};

export type AdminFeedbackResponse = {
  summary: {
    total: number;
    helpful: number;
    unhelpful: number;
    helpful_pct: number;
    by_target: Record<
      FeedbackTargetType,
      {
        total: number;
        helpful: number;
        unhelpful: number;
        helpful_pct: number;
      }
    >;
  };
  items: AdminFeedbackItem[];
  total: number;
};

export type AdminOperationsResponse = {
  generated_at: string;
  reminders: {
    scheduled: number;
    sent: number;
    failed: number;
    by_kind: {
      d7: number;
      d3: number;
      d1: number;
    };
    recent_errors: {
      kind: string;
      send_on: string;
      error: string;
    }[];
  };
  search_cache: {
    total_entries: number;
    active_entries: number;
    expired_entries: number;
  };
  audit_logs: {
    id: number | string;
    action: string;
    meta: Record<string, unknown>;
    created_at: string;
  }[];
};

export type AnnouncementTone = "info" | "warn";
export type AnnouncementLiveStatus = "live" | "scheduled" | "ended" | "inactive";

export type SiteAnnouncement = {
  id: string;
  title: string;
  body: string;
  tone: AnnouncementTone;
  cta_label: string | null;
  cta_href: string | null;
  starts_at: string;
  ends_at: string | null;
  is_active: boolean;
  live_status?: AnnouncementLiveStatus;
  created_at?: string;
  updated_at?: string;
};

export type SiteAnnouncementPayload = {
  title: string;
  body: string;
  tone: AnnouncementTone;
  cta_label: string | null;
  cta_href: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
};

async function adminRequest<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${apiBaseUrl()}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    throw await parseProblem(response);
  }

  return (await response.json()) as T;
}

export function fetchAdminOverview(
  token: string,
  signal?: AbortSignal,
): Promise<AdminOverview> {
  return adminRequest<AdminOverview>("/v1/admin/overview", token, {
    method: "GET",
    signal,
  });
}

export function fetchAdminOpportunities(
  token: string,
  params: {
    status?: "all" | "active" | "expired" | "archived";
    domain?: string;
    work_mode?: string;
    q?: string;
    limit?: number;
    offset?: number;
  } = {},
  signal?: AbortSignal,
): Promise<AdminOpportunityListResponse> {
  const sp = new URLSearchParams();
  if (params.status) sp.set("status", params.status);
  if (params.domain && params.domain !== "all") sp.set("domain", params.domain);
  if (params.work_mode && params.work_mode !== "all") {
    sp.set("work_mode", params.work_mode);
  }
  if (params.q && params.q.trim()) sp.set("q", params.q.trim());
  if (typeof params.limit === "number") sp.set("limit", String(params.limit));
  if (typeof params.offset === "number") sp.set("offset", String(params.offset));
  const qs = sp.toString();
  return adminRequest<AdminOpportunityListResponse>(
    `/v1/admin/opportunities${qs ? `?${qs}` : ""}`,
    token,
    { method: "GET", signal },
  );
}

export function createAdminOpportunity(
  token: string,
  payload: AdminOpportunityPayload,
): Promise<{ item: AdminOpportunityRow }> {
  return adminRequest<{ item: AdminOpportunityRow }>(
    "/v1/admin/opportunities",
    token,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function updateAdminOpportunity(
  token: string,
  id: string,
  payload: Partial<AdminOpportunityPayload>,
): Promise<{ item: AdminOpportunityRow }> {
  return adminRequest<{ item: AdminOpportunityRow }>(
    `/v1/admin/opportunities/${encodeURIComponent(id)}`,
    token,
    { method: "PATCH", body: JSON.stringify(payload) },
  );
}

export function deleteAdminOpportunity(
  token: string,
  id: string,
): Promise<{ deleted: boolean; id: string }> {
  return adminRequest<{ deleted: boolean; id: string }>(
    `/v1/admin/opportunities/${encodeURIComponent(id)}`,
    token,
    { method: "DELETE" },
  );
}

export function archiveExpiredAdminOpportunities(
  token: string,
): Promise<{ archived_count: number }> {
  return adminRequest<{ archived_count: number }>(
    "/v1/admin/opportunities/archive-expired",
    token,
    { method: "POST" },
  );
}

export function checkAdminOpportunityLinks(
  token: string,
  payload: { opportunity_ids?: string[] | null; limit?: number } = {},
): Promise<AdminLinkCheckResponse> {
  return adminRequest<AdminLinkCheckResponse>(
    "/v1/admin/opportunities/check-links",
    token,
    {
      method: "POST",
      body: JSON.stringify({
        opportunity_ids: payload.opportunity_ids ?? null,
        limit: payload.limit ?? 20,
      }),
    },
  );
}

export function bulkImportAdminOpportunities(
  token: string,
  payload: {
    items: Record<string, unknown>[];
    dry_run?: boolean;
    skip_duplicates?: boolean;
  },
): Promise<AdminBulkImportResponse> {
  return adminRequest<AdminBulkImportResponse>(
    "/v1/admin/opportunities/bulk-import",
    token,
    {
      method: "POST",
      body: JSON.stringify({
        items: payload.items,
        dry_run: payload.dry_run ?? false,
        skip_duplicates: payload.skip_duplicates ?? true,
      }),
    },
  );
}

export function draftAdminOpportunityFromText(
  token: string,
  payload: { text?: string; source_url?: string | null },
): Promise<AdminOpportunityDraftResponse> {
  return adminRequest<AdminOpportunityDraftResponse>(
    "/v1/admin/opportunities/draft-from-text",
    token,
    {
      method: "POST",
      body: JSON.stringify({
        text: payload.text ?? "",
        source_url: payload.source_url ?? null,
      }),
    },
  );
}

export function fetchAdminAiTelemetry(
  token: string,
  days = 14,
  signal?: AbortSignal,
): Promise<AdminAiTelemetry> {
  return adminRequest<AdminAiTelemetry>(
    `/v1/admin/ai-telemetry?days=${encodeURIComponent(String(days))}`,
    token,
    { method: "GET", signal },
  );
}

export function fetchAdminFeedback(
  token: string,
  params: {
    target_type?: "all" | FeedbackTargetType;
    helpful?: "all" | "true" | "false";
    q?: string;
    limit?: number;
    offset?: number;
  } = {},
  signal?: AbortSignal,
): Promise<AdminFeedbackResponse> {
  const sp = new URLSearchParams();
  if (params.target_type) sp.set("target_type", params.target_type);
  if (params.helpful) sp.set("helpful", params.helpful);
  if (params.q && params.q.trim()) sp.set("q", params.q.trim());
  if (typeof params.limit === "number") sp.set("limit", String(params.limit));
  if (typeof params.offset === "number") sp.set("offset", String(params.offset));
  const qs = sp.toString();
  return adminRequest<AdminFeedbackResponse>(
    `/v1/admin/feedback${qs ? `?${qs}` : ""}`,
    token,
    { method: "GET", signal },
  );
}

export function fetchAdminOperations(
  token: string,
  signal?: AbortSignal,
): Promise<AdminOperationsResponse> {
  return adminRequest<AdminOperationsResponse>("/v1/admin/operations", token, {
    method: "GET",
    signal,
  });
}

export function purgeAdminExpiredCache(
  token: string,
): Promise<{ deleted_count: number }> {
  return adminRequest<{ deleted_count: number }>(
    "/v1/admin/operations/purge-cache",
    token,
    { method: "POST" },
  );
}

export function retryAdminFailedReminders(
  token: string,
): Promise<{ reset_count: number }> {
  return adminRequest<{ reset_count: number }>(
    "/v1/admin/operations/retry-failed-reminders",
    token,
    { method: "POST" },
  );
}

export function fetchAdminAnnouncements(
  token: string,
  signal?: AbortSignal,
): Promise<{ items: SiteAnnouncement[]; total: number }> {
  return adminRequest<{ items: SiteAnnouncement[]; total: number }>(
    "/v1/admin/announcements",
    token,
    { method: "GET", signal },
  );
}

export function createAdminAnnouncement(
  token: string,
  payload: SiteAnnouncementPayload,
): Promise<{ item: SiteAnnouncement }> {
  return adminRequest<{ item: SiteAnnouncement }>(
    "/v1/admin/announcements",
    token,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function updateAdminAnnouncement(
  token: string,
  id: string,
  payload: Partial<SiteAnnouncementPayload>,
): Promise<{ item: SiteAnnouncement }> {
  return adminRequest<{ item: SiteAnnouncement }>(
    `/v1/admin/announcements/${encodeURIComponent(id)}`,
    token,
    { method: "PATCH", body: JSON.stringify(payload) },
  );
}

export function deleteAdminAnnouncement(
  token: string,
  id: string,
): Promise<{ deleted: boolean; id: string }> {
  return adminRequest<{ deleted: boolean; id: string }>(
    `/v1/admin/announcements/${encodeURIComponent(id)}`,
    token,
    { method: "DELETE" },
  );
}

export function fetchAdminTeam(
  token: string,
  signal?: AbortSignal,
): Promise<{ items: AdminTeamMember[]; total: number }> {
  return adminRequest<{ items: AdminTeamMember[]; total: number }>(
    "/v1/admin/team",
    token,
    { method: "GET", signal },
  );
}

export function revokeAdminTeamMember(
  token: string,
  userId: string,
): Promise<{ revoked: boolean; id: string }> {
  return adminRequest<{ revoked: boolean; id: string }>(
    "/v1/admin/team/revoke",
    token,
    { method: "POST", body: JSON.stringify({ user_id: userId }) },
  );
}

/* ---------- Formatters & Safe CSV Export (docs/21 §5.2) ---------- */

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  let value = String(raw).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (FORMULA_PREFIX_RE.test(value)) {
    value = `'${value}`;
  }
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildSafeFeedbackCsv(items: AdminFeedbackItem[]): string {
  const header = ["id", "fitur", "status", "catatan_anonim", "waktu_utc"];
  const rows = items.map((item) => [
    escapeCsvCell(item.id),
    escapeCsvCell(item.target_type),
    escapeCsvCell(item.helpful ? "membantu" : "perlu_tindak_lanjut"),
    escapeCsvCell(item.note ?? ""),
    escapeCsvCell(item.created_at),
  ]);
  const lines = [header.join(","), ...rows.map((r) => r.join(","))];
  return `\uFEFF${lines.join("\n")}`;
}

export function buildExecutiveWeeklyReportMd(overview: AdminOverview): string {
  const dateStr = formatIdDateTime(overview.generated_at);
  const k = overview.kpis;
  const h = overview.runtime_health;
  const e = overview.eligibility_distribution;
  const p = overview.portfolio_adoption;

  const lines: string[] = [
    "# Laporan Operasional Mingguan INTERNSYNC (Mode Zero-PII)",
    "",
    `- **Waktu pembuatan:** ${dateStr}`,
    "- **Cakupan data:** Agregat operasional non-PII (tanpa data pribadi mahasiswa)",
    "",
    "## 1. Indikator Kinerja Utama",
    "",
    "| Metrik | Nilai |",
    "| :--- | ---: |",
    `| Bedah lowongan (7 hari terakhir) | ${formatIdInt(k.extractions_7d)} |`,
    `| Total bedah lowongan | ${formatIdInt(k.extractions_total)} |`,
    `| Rasio konfirmasi lowongan | ${formatIdPercent(k.confirm_rate_pct)} |`,
    `| Lowongan aktif di Eksplor Magang | ${formatIdInt(k.opportunities_active)} |`,
    `| Lowongan lewat tenggat / diarsipkan | ${formatIdInt(k.opportunities_expired)} / ${formatIdInt(k.opportunities_archived)} |`,
    `| Biaya AI hari ini vs batas harian | ${formatUsd(k.llm_spent_today_usd)} / ${formatUsd(k.llm_budget_daily_usd)} (${formatIdPercent(k.llm_budget_pct)}) |`,
    `| Umpan balik membantu | ${k.feedback_total > 0 ? formatIdPercent(k.feedback_helpful_pct) : "Belum ada"} (${formatIdInt(k.feedback_total)} masukan) |`,
    "",
    "## 2. Status Engine Live",
    "",
    `- **Basis data Supabase:** ${h.supabase_ok ? `Aktif (${formatIdInt(h.supabase_latency_ms)} ms)` : "Terputus"}`,
    `- **NER IndoBERT ONNX:** ${h.ner_onnx_active ? h.ner_model_name || "Aktif" : "Aturan lokal"}`,
    `- **Router Asisten ONNX:** ${h.assistant_onnx_active ? h.assistant_model_name || "Aktif" : "Fallback aturan"}`,
    `- **Penyedia LLM:** ${h.llm_configured ? `${h.llm_provider || "Aktif"} (${formatIdInt(h.llm_key_count)} kunci API)` : "Belum dikonfigurasi"}`,
    `- **Pengingat Email:** ${h.email_provider}`,
    "",
    "## 3. Corong Aktivitas Mahasiswa",
    "",
    ...overview.funnel.map(
      (step, idx) => `${idx + 1}. **${step.label}:** ${formatIdInt(step.count)}`,
    ),
    "",
    "## 4. Distribusi Cek Kelayakan Deterministik",
    "",
    `- **Total pemeriksaan:** ${formatIdInt(e.total)}`,
    `- **Memenuhi:** ${formatIdInt(e.memenuhi)}`,
    `- **Perlu dicek:** ${formatIdInt(e.perlu_dicek)}`,
    `- **Belum memenuhi:** ${formatIdInt(e.belum_memenuhi)}`,
    "",
    "## 5. Adopsi Auto-Portofolio",
    "",
    `- **Total situs:** ${formatIdInt(p.total)} (${formatIdInt(p.published)} terbit, ${formatIdInt(p.draft)} draf)`,
    `- **Editorial Atelier:** ${formatIdInt(p.by_template["editorial-atelier"])}`,
    `- **Studio Grid:** ${formatIdInt(p.by_template["studio-grid"])}`,
    `- **Midnight Craft:** ${formatIdInt(p.by_template["midnight-craft"])}`,
    "",
  ];
  return lines.join("\n");
}

/* ---------- Bulk Import CSV/JSON Template & Zero-Dep Parser ---------- */

const OPPORTUNITY_CSV_HEADERS = [
  "title",
  "company",
  "domain",
  "location",
  "work_mode",
  "program_type",
  "min_semester",
  "min_gpa",
  "duration_months",
  "majors",
  "skills",
  "required_documents",
  "deadline",
  "source_platform",
  "source_url",
  "description",
  "is_active",
] as const;

export function buildOpportunityCsvTemplate(): string {
  const sampleRows = [
    [
      "Data Analyst Intern",
      "PT Nusantara Analitika",
      "data",
      "Jakarta Selatan",
      "hybrid",
      "mandiri",
      "5",
      "3.20",
      "6",
      "Statistika;Informatika;Sistem Informasi",
      "SQL;Python;Excel;Tableau",
      "cv;transkrip",
      "2027-06-30",
      "Portal Resmi",
      "https://example.com/karir/data-analyst-intern",
      "Membantu analisis data bisnis mingguan dan membangun dashboard operasional tim.",
      "true",
    ],
    [
      "UI/UX Design Intern",
      "Studio Kreasi Digital",
      "desain",
      "Bandung",
      "remote",
      "mandiri",
      "4",
      "",
      "4",
      "DKV;Desain Produk;Informatika",
      "Figma;Wireframing;User Research",
      "cv;portofolio",
      "2027-07-15",
      "Glints",
      "https://example.com/karir/uiux-intern",
      "Merancang wireframe, prototipe antarmuka, dan pengujian kegunaan bersama tim produk.",
      "true",
    ],
  ];
  const lines = [
    OPPORTUNITY_CSV_HEADERS.join(","),
    ...sampleRows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(",")),
  ];
  return `\uFEFF${lines.join("\n")}`;
}

function parseRfc4180Csv(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) {
    rows.push(row);
  }
  return rows;
}

function splitMultiCell(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v).trim()).filter(Boolean);
  }
  const text = String(raw ?? "").trim();
  if (!text) return [];
  const delimiter = text.includes(";") ? ";" : text.includes("|") ? "|" : ",";
  return text
    .split(delimiter)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseOptionalNumber(raw: unknown, integer = false): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw).trim().replace(",", ".");
  if (!cleaned) return null;
  const parsed = integer ? Number.parseInt(cleaned, 10) : Number.parseFloat(cleaned);
  return Number.isNaN(parsed) ? null : parsed;
}

function parseBoolFlag(raw: unknown, fallback = true): boolean {
  if (typeof raw === "boolean") return raw;
  const cleaned = String(raw ?? "").trim().toLowerCase();
  if (!cleaned) return fallback;
  if (["false", "0", "no", "tidak", "arsip"].includes(cleaned)) return false;
  if (["true", "1", "yes", "ya", "aktif"].includes(cleaned)) return true;
  return fallback;
}

function normalizeImportedRecord(raw: Record<string, unknown>): Record<string, unknown> {
  const get = (key: string) => raw[key];
  const minSem = parseOptionalNumber(get("min_semester"), true);
  const minGpa = parseOptionalNumber(get("min_gpa"), false);
  const dur = parseOptionalNumber(get("duration_months"), false);
  const rawDeadline = String(get("deadline") ?? "").trim();
  const rawUrl = String(get("source_url") ?? "").trim();
  const docs = splitMultiCell(get("required_documents"));

  return {
    title: String(get("title") ?? "").trim(),
    company: String(get("company") ?? "").trim(),
    domain: String(get("domain") ?? "lainnya").trim().toLowerCase() || "lainnya",
    location: String(get("location") ?? "Indonesia").trim() || "Indonesia",
    work_mode:
      String(get("work_mode") ?? "tidak_disebutkan").trim().toLowerCase() ||
      "tidak_disebutkan",
    program_type:
      String(get("program_type") ?? "mandiri").trim().toLowerCase() || "mandiri",
    min_semester: minSem,
    min_gpa: minGpa,
    duration_months: dur,
    majors: splitMultiCell(get("majors")),
    skills: splitMultiCell(get("skills")),
    required_documents: docs.length > 0 ? docs : ["cv"],
    deadline: rawDeadline || null,
    source_platform:
      String(get("source_platform") ?? "Portal Resmi").trim() || "Portal Resmi",
    source_url: rawUrl || null,
    source_type:
      String(get("source_type") ?? "curated").trim().toLowerCase() || "curated",
    description: String(get("description") ?? "").trim(),
    is_active: parseBoolFlag(get("is_active"), true),
  };
}

export function parseOpportunityImportFile(
  filename: string,
  content: string,
): Record<string, unknown>[] {
  const trimmed = content.replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    throw new Error("Berkas kosong. Isi minimal 1 baris data lowongan.");
  }

  const lowerName = filename.toLowerCase();
  if (lowerName.endsWith(".json") || trimmed.startsWith("[") || trimmed.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error("Format JSON tidak valid. Periksa tanda kutip dan koma.");
    }
    const list = Array.isArray(parsed)
      ? parsed
      : typeof parsed === "object" &&
          parsed !== null &&
          Array.isArray((parsed as { items?: unknown }).items)
        ? (parsed as { items: unknown[] }).items
        : null;
    if (!list || list.length === 0) {
      throw new Error("JSON harus berupa array lowongan atau objek dengan properti items.");
    }
    if (list.length > 100) {
      throw new Error("Maksimal 100 baris lowongan dalam sekali impor.");
    }
    return list.map((entry) =>
      normalizeImportedRecord(
        typeof entry === "object" && entry !== null
          ? (entry as Record<string, unknown>)
          : {},
      ),
    );
  }

  const grid = parseRfc4180Csv(trimmed);
  if (grid.length < 2) {
    throw new Error("CSV harus memiliki baris header dan minimal 1 baris data.");
  }
  const headers = grid[0].map((h) => h.trim().toLowerCase());
  if (!headers.includes("title") || !headers.includes("company")) {
    throw new Error("Header CSV wajib memuat kolom title dan company.");
  }
  const dataRows = grid.slice(1);
  if (dataRows.length > 100) {
    throw new Error("Maksimal 100 baris lowongan dalam sekali impor.");
  }

  return dataRows.map((cells) => {
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      obj[h] = cells[idx] ?? "";
    });
    return normalizeImportedRecord(obj);
  });
}

export function formatIdInt(value: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value);
}

export function formatIdPercent(value: number): string {
  return `${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)}%`;
}

export function formatUsd(value: number): string {
  const digits = value > 0 && value < 0.01 ? 4 : 2;
  return `USD ${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)}`;
}

export function formatIdDate(iso: string | null | undefined): string {
  if (!iso) return "Tidak disebutkan";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function formatIdDateTime(iso: string | null | undefined): string {
  if (!iso) return "Belum tersedia";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

const ID_MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

export function formatIdMonth(ym: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!match) return ym;
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return ym;
  return `${ID_MONTH_SHORT[monthIdx]} ${match[1]}`;
}

export function fetchAdminPresence(
  token: string,
  signal?: AbortSignal,
): Promise<AdminLivePresence> {
  return adminRequest<AdminLivePresence>("/v1/admin/presence", token, {
    method: "GET",
    signal,
  });
}

export function fetchAdminGrowth(
  token: string,
  months = 6,
  signal?: AbortSignal,
): Promise<AdminGrowthMetrics> {
  const clamped = Math.max(3, Math.min(12, Math.round(months)));
  return adminRequest<AdminGrowthMetrics>(
    `/v1/admin/growth?months=${clamped}`,
    token,
    {
      method: "GET",
      signal,
    },
  );
}

export function buildSafeMonthlyReportCsv(series: AdminMonthlyPoint[]): string {
  const header = [
    "bulan",
    "pendaftar_baru",
    "total_akun",
    "pengguna_aktif_mau",
    "bedah_lowongan",
    "cek_kelayakan",
    "lamaran_dikirim",
    "sesi_latihan",
    "portofolio_terbit",
    "biaya_ai_usd",
  ].join(",");

  const rows = series.map((item) =>
    [
      escapeCsvCell(formatIdMonth(item.month)),
      escapeCsvCell(item.new_users),
      escapeCsvCell(item.cumulative_users),
      escapeCsvCell(item.active_users),
      escapeCsvCell(item.extractions),
      escapeCsvCell(item.eligibility_runs),
      escapeCsvCell(item.applications_applied),
      escapeCsvCell(item.practice_sessions),
      escapeCsvCell(item.portfolios_published),
      escapeCsvCell(item.llm_cost_usd.toFixed(4)),
    ].join(","),
  );

  return `\uFEFF${header}\n${rows.join("\n")}\n`;
}

export function buildMonthlyGrowthReportMd(data: AdminGrowthMetrics): string {
  const lines: string[] = [
    "# Laporan Pertumbuhan & Rapor Bulanan INTERNSYNC (Mode Zero-PII)",
    "",
    `- **Rentang laporan:** ${data.months} bulan terakhir (WIB)`,
    `- **Diperbarui pada:** ${formatIdDateTime(data.generated_at)}`,
    "- **Jaminan privasi:** 100% agregat anonim non-admin (0 PII mahasiswa, 0 kata sandi/hash)",
    "",
    "## 1. Ringkasan Akuisisi & Keaktifan Mahasiswa",
    "",
    "| Metrik | Nilai |",
    "| :--- | ---: |",
    `| Total mahasiswa terdaftar | ${formatIdInt(data.kpis.total_users)} |`,
    `| Pendaftar baru bulan ini | ${formatIdInt(data.kpis.new_users_this_month)} |`,
    `| Pertumbuhan bulanan (MoM) | ${data.kpis.mom_growth_pct === null ? "Belum ada pembanding" : formatIdPercent(data.kpis.mom_growth_pct)} |`,
    `| Pengguna aktif bulanan (MAU) | ${formatIdInt(data.kpis.mau)} |`,
    `| Pengguna aktif mingguan (WAU) | ${formatIdInt(data.kpis.wau)} |`,
    `| Pengguna aktif harian (DAU) | ${formatIdInt(data.kpis.dau)} |`,
    `| Tingkat aktivasi profil kelayakan | ${formatIdPercent(data.kpis.onboarding_rate_pct)} (${formatIdInt(data.kpis.onboarding_completed)} akun) |`,
    `| Pengguna kembali (30 hari) | ${formatIdInt(data.kpis.returning_users_30d)} |`,
    `| Sedang online saat ekspor | ${formatIdInt(data.live_presence.online_total)} (${formatIdInt(data.live_presence.online_logged_in)} login, ${formatIdInt(data.live_presence.online_guests)} tamu) |`,
    "",
    "## 2. Rapor Bulanan",
    "",
    "| Bulan | Baru | Total Akun | MAU | Bedah | Kelayakan | Dilamar | Latihan | Portofolio | Biaya AI |",
    "| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...data.monthly_series.map(
      (m) =>
        `| ${formatIdMonth(m.month)} | ${formatIdInt(m.new_users)} | ${formatIdInt(m.cumulative_users)} | ${formatIdInt(m.active_users)} | ${formatIdInt(m.extractions)} | ${formatIdInt(m.eligibility_runs)} | ${formatIdInt(m.applications_applied)} | ${formatIdInt(m.practice_sessions)} | ${formatIdInt(m.portfolios_published)} | ${formatUsd(m.llm_cost_usd)} |`,
    ),
    "",
    "## 3. Distribusi Papan Lamaran",
    "",
    `- **Total lamaran:** ${formatIdInt(data.application_pipeline.total)}`,
    `- **Persiapan:** ${formatIdInt(data.application_pipeline.saved)} · **Disiapkan:** ${formatIdInt(data.application_pipeline.preparing)} · **Siap:** ${formatIdInt(data.application_pipeline.ready)}`,
    `- **Dilamar:** ${formatIdInt(data.application_pipeline.applied)} · **Wawancara:** ${formatIdInt(data.application_pipeline.interview)} · **Hasil:** ${formatIdInt(data.application_pipeline.result)} · **Ditarik:** ${formatIdInt(data.application_pipeline.withdrawn)}`,
    "",
  ];

  if (data.demographics.top_programs.length > 0) {
    lines.push("## 4. Top Program Studi (Agregat Anonim)", "");
    for (const p of data.demographics.top_programs) {
      lines.push(
        `- **${p.program}:** ${formatIdInt(p.count)} mahasiswa (${formatIdPercent(p.pct)})`,
      );
    }
    lines.push("");
  }

  if (data.supply_demand_gap.length > 0) {
    lines.push("## 5. Kesenjangan Minat vs Lowongan Aktif", "");
    lines.push("| Bidang | Peminat Mahasiswa | Lowongan Aktif | Status |");
    lines.push("| :--- | ---: | ---: | :--- |");
    for (const g of data.supply_demand_gap) {
      const statusLabel =
        g.status === "kurang_lowongan"
          ? "Perlu ditambah"
          : g.status === "surplus"
            ? "Stok tersedia"
            : "Seimbang";
      lines.push(
        `| ${g.domain} | ${formatIdInt(g.student_demand)} | ${formatIdInt(g.active_opportunities)} | ${statusLabel} |`,
      );
    }
    lines.push("");
  }

  return `${lines.join("\n")}\n`;
}

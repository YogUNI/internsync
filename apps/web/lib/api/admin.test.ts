import { afterEach, describe, expect, it, vi } from "vitest";

import { isAdminUser } from "@/lib/auth/admin";

import {
  archiveExpiredAdminOpportunities,
  buildExecutiveWeeklyReportMd,
  buildOpportunityCsvTemplate,
  buildSafeFeedbackCsv,
  bulkImportAdminOpportunities,
  checkAdminOpportunityLinks,
  createAdminAnnouncement,
  createAdminOpportunity,
  deleteAdminAnnouncement,
  deleteAdminOpportunity,
  draftAdminOpportunityFromText,
  escapeCsvCell,
  fetchAdminAiTelemetry,
  fetchAdminAnnouncements,
  fetchAdminFeedback,
  fetchAdminOpportunities,
  fetchAdminOperations,
  fetchAdminOverview,
  fetchAdminTeam,
  formatIdInt,
  formatIdPercent,
  formatUsd,
  parseOpportunityImportFile,
  purgeAdminExpiredCache,
  retryAdminFailedReminders,
  revokeAdminTeamMember,
  updateAdminAnnouncement,
  updateAdminOpportunity,
} from "./admin";

describe("isAdminUser (ADR 0019 strict app_metadata guard)", () => {
  it("returns true only when app_metadata.role is admin", () => {
    expect(isAdminUser({ app_metadata: { role: "admin" } })).toBe(true);
    expect(isAdminUser({ app_metadata: { role: " ADMIN " } })).toBe(true);
  });

  it("rejects null, missing role, student role, and spoofed user_metadata", () => {
    expect(isAdminUser(null)).toBe(false);
    expect(isAdminUser(undefined)).toBe(false);
    expect(isAdminUser({ app_metadata: {} })).toBe(false);
    expect(isAdminUser({ app_metadata: { role: "student" } })).toBe(false);
    expect(
      isAdminUser({
        app_metadata: {},
        // @ts-expect-error verifying user_metadata is never trusted
        user_metadata: { role: "admin" },
      }),
    ).toBe(false);
  });
});

describe("Safe CSV export anti-formula-injection", () => {
  it("neutralizes spreadsheet formula prefixes and escapes quotes/commas", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+2")).toBe("'+1+2");
    expect(escapeCsvCell("-SUM(A1:A2)")).toBe("'-SUM(A1:A2)");
    expect(escapeCsvCell("@HYPERLINK")).toBe("'@HYPERLINK");
    expect(escapeCsvCell("\t123")).toBe("'\t123");
    expect(escapeCsvCell('Catatan, "penting"')).toBe('"Catatan, ""penting"""');
    expect(escapeCsvCell(null)).toBe("");
  });

  it("prepends UTF-8 BOM and produces safe anonymized CSV rows", () => {
    const csv = buildSafeFeedbackCsv([
      {
        id: "fb-1",
        target_type: "assistant",
        helpful: false,
        note: "=1+1, butuh contoh CV",
        created_at: "2026-12-31T08:00:00Z",
      },
    ]);
    expect(csv.startsWith("\uFEFFid,fitur,status,catatan_anonim,waktu_utc\n")).toBe(
      true,
    );
    expect(csv).toContain('fb-1,assistant,perlu_tindak_lanjut,"\'=1+1, butuh contoh CV",2026-12-31T08:00:00Z');
  });
});

describe("Indonesian formatters", () => {
  it("formats integers, percentages with comma decimals, and USD cleanly", () => {
    expect(formatIdInt(1250)).toBe("1.250");
    expect(formatIdPercent(87.5)).toBe("87,5%");
    expect(formatUsd(0.0045)).toBe("USD 0,0045");
    expect(formatUsd(1.25)).toBe("USD 1,25");
  });
});

describe("Admin API client wrappers", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function mockJsonFetch(payload: unknown, status = 200) {
    const spy = vi.fn(async () =>
      new Response(JSON.stringify(payload), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
    globalThis.fetch = spy as unknown as typeof fetch;
    return spy;
  }

  it("sends Authorization Bearer token across all admin endpoints", async () => {
    const spy = mockJsonFetch({ ok: true });

    await fetchAdminOverview("tok-admin");
    await fetchAdminOpportunities("tok-admin", {
      status: "active",
      domain: "teknologi",
      q: "backend",
    });
    await createAdminOpportunity("tok-admin", {
      title: "Backend Intern",
      company: "PT Contoh",
      domain: "teknologi",
      location: "Jakarta",
      work_mode: "hybrid",
      program_type: "mandiri",
      min_semester: 5,
      min_gpa: 3.2,
      duration_months: 6,
      majors: ["Informatika"],
      skills: ["Python"],
      required_documents: ["cv"],
      deadline: "2027-02-01",
      source_platform: "Portal Resmi",
      source_url: "https://example.com/intern",
      source_type: "curated",
      description: "Program magang backend selama 6 bulan.",
      is_active: true,
    });
    await updateAdminOpportunity("tok-admin", "opp-1", { is_active: false });
    await deleteAdminOpportunity("tok-admin", "opp-1");
    await archiveExpiredAdminOpportunities("tok-admin");
    await checkAdminOpportunityLinks("tok-admin", { limit: 20 });
    await bulkImportAdminOpportunities("tok-admin", {
      items: [{ title: "Intern", company: "PT Uji" }],
      dry_run: true,
    });
    await draftAdminOpportunityFromText("tok-admin", {
      text: "Dibuka lowongan magang backend developer Jakarta.",
    });
    await fetchAdminAiTelemetry("tok-admin", 30);
    await fetchAdminFeedback("tok-admin", { target_type: "assistant", helpful: "false" });
    await fetchAdminOperations("tok-admin");
    await purgeAdminExpiredCache("tok-admin");
    await retryAdminFailedReminders("tok-admin");
    await fetchAdminAnnouncements("tok-admin");
    await createAdminAnnouncement("tok-admin", {
      title: "Magang BUMN Dibuka",
      body: "Cek syarat dan kecocokan profilmu sekarang.",
      tone: "info",
      cta_label: "Eksplor",
      cta_href: "/lowongan",
      starts_at: null,
      ends_at: null,
      is_active: true,
    });
    await updateAdminAnnouncement("tok-admin", "ann-1", { is_active: false });
    await deleteAdminAnnouncement("tok-admin", "ann-1");
    await fetchAdminTeam("tok-admin");
    await revokeAdminTeamMember("tok-admin", "admin-2");

    expect(spy).toHaveBeenCalledTimes(20);
    for (const call of spy.mock.calls) {
      const init = (call as unknown as [string, RequestInit])[1];
      const headers = new Headers(init.headers);
      expect(headers.get("Authorization")).toBe("Bearer tok-admin");
    }

    const urls = spy.mock.calls.map((c) => String((c as unknown as [string])[0]));
    expect(urls[0]).toMatch(/\/v1\/admin\/overview$/);
    expect(urls[1]).toContain("/v1/admin/opportunities?status=active&domain=teknologi&q=backend");
    expect(urls[6]).toMatch(/\/v1\/admin\/opportunities\/check-links$/);
    expect(urls[7]).toMatch(/\/v1\/admin\/opportunities\/bulk-import$/);
    expect(urls[8]).toMatch(/\/v1\/admin\/opportunities\/draft-from-text$/);
    expect(urls[9]).toMatch(/\/v1\/admin\/ai-telemetry\?days=30$/);
    expect(urls[10]).toContain("/v1/admin/feedback?target_type=assistant&helpful=false");
    expect(urls[11]).toMatch(/\/v1\/admin\/operations$/);
    expect(urls[12]).toMatch(/\/v1\/admin\/operations\/purge-cache$/);
    expect(urls[13]).toMatch(/\/v1\/admin\/operations\/retry-failed-reminders$/);
    expect(urls[14]).toMatch(/\/v1\/admin\/announcements$/);
    expect(urls[16]).toMatch(/\/v1\/admin\/announcements\/ann-1$/);
    expect(urls[18]).toMatch(/\/v1\/admin\/team$/);
    expect(urls[19]).toMatch(/\/v1\/admin\/team\/revoke$/);
  });
});

describe("Executive Weekly Markdown report builder", () => {
  it("formats Zero-PII executive Markdown report cleanly", () => {
    const md = buildExecutiveWeeklyReportMd({
      generated_at: "2026-12-31T12:00:00Z",
      kpis: {
        extractions_total: 20,
        extractions_7d: 10,
        postings_total: 15,
        confirm_rate_pct: 75,
        opportunities_active: 34,
        opportunities_expired: 1,
        opportunities_archived: 2,
        llm_spent_today_usd: 0.05,
        llm_budget_daily_usd: 2,
        llm_budget_pct: 2.5,
        feedback_total: 8,
        feedback_helpful_pct: 87.5,
      },
      runtime_health: {
        supabase_ok: true,
        supabase_latency_ms: 90,
        ner_onnx_active: true,
        ner_model_name: "ner_indobert_v2",
        assistant_onnx_active: true,
        assistant_model_name: "assistant_tier_c",
        llm_configured: true,
        llm_provider: "gemini",
        llm_extract_model: "gemini-2.5-flash",
        llm_dialog_model: "gemini-2.5-flash",
        llm_key_count: 4,
        email_provider: "resend",
        google_cse_configured: false,
      },
      funnel: [
        { stage: "extractions", label: "Bedah lowongan", count: 20 },
      ],
      eligibility_distribution: {
        memenuhi: 5,
        perlu_dicek: 3,
        belum_memenuhi: 2,
        total: 10,
      },
      portfolio_adoption: {
        total: 4,
        published: 2,
        draft: 2,
        by_template: {
          "editorial-atelier": 2,
          "studio-grid": 1,
          "midnight-craft": 1,
        },
      },
    });
    expect(md).toContain("# Laporan Operasional Mingguan INTERNSYNC (Mode Zero-PII)");
    expect(md).toContain("Bedah lowongan (7 hari terakhir) | 10");
    expect(md).toContain("ner_indobert_v2");
    expect(md).toContain("Memenuhi:** 5");
  });
});

describe("Bulk import CSV/JSON template and parser", () => {
  it("generates a valid UTF-8 BOM CSV template that round-trips cleanly", () => {
    const csv = buildOpportunityCsvTemplate();
    expect(csv.startsWith("\uFEFFtitle,company,domain,")).toBe(true);
    const parsed = parseOpportunityImportFile("template.csv", csv);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].title).toBe("Data Analyst Intern");
    expect(parsed[0].min_gpa).toBe(3.2);
    expect(parsed[0].skills).toEqual(["SQL", "Python", "Excel", "Tableau"]);
    expect(parsed[1].min_gpa).toBeNull();
  });

  it("parses Indonesian comma decimals, quoted commas, and JSON arrays", () => {
    const csv = [
      "title,company,domain,location,min_semester,min_gpa,skills,description",
      '"Backend, Cloud Intern","PT Awan, Tbk",teknologi,Jakarta,5,"3,35","Go;Docker","Magang backend cloud 6 bulan."',
    ].join("\n");
    const csvRows = parseOpportunityImportFile("loker.csv", csv);
    expect(csvRows[0].title).toBe("Backend, Cloud Intern");
    expect(csvRows[0].company).toBe("PT Awan, Tbk");
    expect(csvRows[0].min_gpa).toBe(3.35);
    expect(csvRows[0].skills).toEqual(["Go", "Docker"]);

    const jsonRows = parseOpportunityImportFile(
      "loker.json",
      JSON.stringify({
        items: [
          {
            title: "QA Intern",
            company: "PT Kualitas",
            domain: "teknologi",
            description: "Pengujian otomatis aplikasi web dan API.",
          },
        ],
      }),
    );
    expect(jsonRows).toHaveLength(1);
    expect(jsonRows[0].title).toBe("QA Intern");
  });
});

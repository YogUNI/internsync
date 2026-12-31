import { QueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import type { Database } from "@/lib/supabase/database.types";

import {
  confirmSensitiveAction,
  executeAssistantIntent,
  executeUndoAction,
  type ExecutorContext,
} from "./action-executor";
import { parseUtteranceLocally } from "./local-engine";

type DbSpy = ReturnType<typeof vi.fn<(...args: unknown[]) => Promise<{ error: null }>>>;

function makeSupabaseMock(overrides: {
  userId?: string | null;
  profileRow?: Record<string, unknown> | null;
  applications?: Record<string, unknown>[];
  postings?: Record<string, unknown>[];
  tasks?: Record<string, unknown>[];
  upsertSpy?: DbSpy;
  updateSpy?: DbSpy;
}) {
  const upsertSpy: DbSpy = overrides.upsertSpy ?? vi.fn().mockResolvedValue({ error: null });
  const updateSpy: DbSpy = overrides.updateSpy ?? vi.fn().mockResolvedValue({ error: null });

  const supabase = {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: {
          session:
            overrides.userId === null
              ? null
              : { user: { id: overrides.userId ?? "user-1" }, access_token: "tok-1" },
        },
      }),
    },
    from: vi.fn((table: string) => {
      if (table === "profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: overrides.profileRow ?? {
                  program_name: "Sistem Informasi",
                  semester: 4,
                  final_year: false,
                  gpa: 3.4,
                  interests: [],
                  skills: ["python"],
                  documents_owned: ["cv"],
                  experiences: [],
                },
                error: null,
              }),
            }),
          }),
          upsert: upsertSpy,
        };
      }
      if (table === "applications") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({
                  data: overrides.applications ?? [],
                  error: null,
                }),
              }),
            }),
          }),
          update: vi.fn((payload: unknown) => ({
            eq: vi.fn((col: string, val: string) => updateSpy(table, payload, col, val)),
          })),
        };
      }
      if (table === "postings") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue({
                    data: overrides.postings ?? [],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "tasks") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: overrides.tasks ?? [],
                error: null,
              }),
            }),
          }),
          update: vi.fn((payload: unknown) => ({
            eq: vi.fn((col: string, val: string) => updateSpy(table, payload, col, val)),
          })),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    }),
  } as unknown as SupabaseClient<Database>;

  return { supabase, upsertSpy, updateSpy };
}

function makeCtx(
  supabase: SupabaseClient<Database>,
  overrides: Partial<ExecutorContext> = {},
): ExecutorContext {
  return {
    supabase,
    queryClient: new QueryClient(),
    pathname: "/beranda",
    navigate: vi.fn(),
    refresh: vi.fn(),
    lastUndo: null,
    onUndoConsumed: vi.fn(),
    ...overrides,
  };
}

describe("action-executor (MAT-18)", () => {
  it("answers privacy questions locally from verified KB without touching DB", async () => {
    const { supabase } = makeSupabaseMock({ userId: null });
    const ctx = makeCtx(supabase);
    const parsed = parseUtteranceLocally("apakah profilku dikirim ke AI?");
    const res = await executeAssistantIntent(parsed, ctx);

    expect(res.ok).toBe(true);
    expect(res.reply.toLowerCase()).toContain("tidak pernah dikirim");
    expect(res.targetLink?.href).toBe("/privasi");
  });

  it("navigates smoothly on Level 1 navigate commands", async () => {
    const { supabase } = makeSupabaseMock({});
    const navigate = vi.fn();
    const ctx = makeCtx(supabase, { navigate });
    const parsed = parseUtteranceLocally("buka papan lamaran");
    const res = await executeAssistantIntent(parsed, ctx);

    expect(res.ok).toBe(true);
    expect(navigate).toHaveBeenCalledWith("/papan");
  });

  it("updates profile on Level 2 with 1-click Undo snapshot and restores cleanly", async () => {
    const upsertSpy = vi.fn().mockResolvedValue({ error: null });
    const { supabase } = makeSupabaseMock({ upsertSpy });
    const navigate = vi.fn();
    const ctx = makeCtx(supabase, { navigate });

    const parsed = parseUtteranceLocally("gw anak TI smt 6 ipk 3,84 skill nambah react sm sql");
    const res = await executeAssistantIntent(parsed, ctx);

    expect(res.ok).toBe(true);
    expect(upsertSpy).toHaveBeenCalledTimes(1);
    const savedPayload = upsertSpy.mock.calls[0][0] as Record<string, unknown>;
    expect(savedPayload.semester).toBe(6);
    expect(savedPayload.gpa).toBe(3.84);
    expect(savedPayload.skills).toContain("react");
    expect(savedPayload.skills).toContain("sql");
    expect(savedPayload.skills).toContain("python");
    expect(res.undo?.kind).toBe("profile");
    expect(navigate).toHaveBeenCalledWith("/akun#ringkasan-profil");

    // 1-click Undo restores previous snapshot
    const undoRes = await executeUndoAction(res.undo!, ctx);
    expect(undoRes.ok).toBe(true);
    expect(upsertSpy).toHaveBeenCalledTimes(2);
    const restoredPayload = upsertSpy.mock.calls[1][0] as Record<string, unknown>;
    expect(restoredPayload.semester).toBe(4);
    expect(restoredPayload.gpa).toBe(3.4);
    expect(restoredPayload.skills).toEqual(["python"]);
  });

  it("enforces canMove() rules (blocks invalid transitions like result -> withdrawn) while allowing flexible active jumps", async () => {
    const updateSpy = vi.fn().mockResolvedValue({ error: null });
    const { supabase } = makeSupabaseMock({
      updateSpy,
      applications: [
        {
          id: "app-1",
          posting_id: "post-1",
          status: "result",
          deadline: null,
          updated_at: "2026-12-28T00:00:00Z",
          postings: { id: "post-1", title: "Frontend Intern", company: "PT Raksa", deadline: null },
        },
      ],
    });
    const ctx = makeCtx(supabase);

    const parsed = parseUtteranceLocally("tarik lamaran frontend ke ditarik");
    const res = await executeAssistantIntent(parsed, ctx);

    expect(res.ok).toBe(false);
    expect(updateSpy).not.toHaveBeenCalled();
    expect(res.reply).toContain("Wawancara");
  });

  it("NEVER auto-executes Level 3 withdrawn; requires explicit confirmation first", async () => {
    const updateSpy = vi.fn().mockResolvedValue({ error: null });
    const { supabase } = makeSupabaseMock({
      updateSpy,
      applications: [
        {
          id: "app-1",
          posting_id: "post-1",
          status: "preparing",
          deadline: null,
          updated_at: "2026-12-28T00:00:00Z",
          postings: { id: "post-1", title: "Data Intern", company: "PT Karya", deadline: null },
        },
      ],
    });
    const ctx = makeCtx(supabase);

    const parsed = parseUtteranceLocally("tarik lamaran data intern ke ditarik");
    const res = await executeAssistantIntent(parsed, ctx);

    expect(res.ok).toBe(true);
    expect(res.confirmation?.targetStatus).toBe("withdrawn");
    expect(updateSpy).not.toHaveBeenCalled();

    // Only mutates after explicit confirmSensitiveAction()
    const confirmed = await confirmSensitiveAction(res.confirmation!, ctx);
    expect(confirmed.ok).toBe(true);
    expect(updateSpy).toHaveBeenCalledWith(
      "applications",
      { status: "withdrawn" },
      "id",
      "app-1",
    );
  });

  it("toggles task status with 1-click Undo support", async () => {
    const updateSpy = vi.fn().mockResolvedValue({ error: null });
    const { supabase } = makeSupabaseMock({
      updateSpy,
      applications: [
        {
          id: "app-1",
          posting_id: "post-1",
          status: "preparing",
          deadline: null,
          updated_at: "2026-12-28T00:00:00Z",
          postings: { id: "post-1", title: "Backend Intern", company: "PT Raksa", deadline: null },
        },
      ],
      tasks: [
        { id: "task-1", title: "Rapikan CV terbaru", status: "todo" },
        { id: "task-2", title: "Kirim lamaran", status: "todo" },
      ],
    });
    const ctx = makeCtx(supabase, { pathname: "/peta/post-1" });

    const parsed = parseUtteranceLocally("udah kelar bikin cv buat loker raksa");
    const res = await executeAssistantIntent(parsed, ctx);

    expect(res.ok).toBe(true);
    expect(updateSpy).toHaveBeenCalledWith("tasks", { status: "done" }, "id", "task-1");
    expect(res.undo).toEqual({
      kind: "task_status",
      taskId: "task-1",
      beforeStatus: "todo",
      title: "Rapikan CV terbaru",
    });
  });

  it("blocks guest mutations gracefully with a login link", async () => {
    const { supabase } = makeSupabaseMock({ userId: null });
    const ctx = makeCtx(supabase, { pathname: "/beranda" });

    const parsed = parseUtteranceLocally("gw anak TI smt 6 ipk 3,8");
    const res = await executeAssistantIntent(parsed, ctx);

    expect(res.ok).toBe(false);
    expect(res.requiresAuth).toBe(true);
    expect(res.targetLink?.href).toContain("/masuk");
    expect(res.reply).not.toContain("(RLS)");
  });

  it("supports skills_remove and interests_add with full 1-click Undo restoration and clean copy", async () => {
    const upsertSpy = vi.fn().mockResolvedValue({ error: null });
    const { supabase } = makeSupabaseMock({
      upsertSpy,
      profileRow: {
        program_name: "Teknik Informatika",
        semester: 5,
        final_year: false,
        gpa: 3.6,
        interests: ["frontend"],
        skills: ["python", "php", "react"],
        documents_owned: ["cv"],
        experiences: [],
      },
    });
    const ctx = makeCtx(supabase);

    const rmParsed = parseUtteranceLocally("hapus skill php dari profilku");
    const rmRes = await executeAssistantIntent(rmParsed, ctx);
    expect(rmRes.ok).toBe(true);
    expect(rmRes.reply).not.toContain("secara lokal (< 2 ms)");
    expect(rmRes.reply).not.toContain("(RLS)");
    expect((upsertSpy.mock.calls[0][0] as Record<string, unknown>).skills).toEqual([
      "python",
      "react",
    ]);

    const undoRm = await executeUndoAction(rmRes.undo!, ctx);
    expect(undoRm.ok).toBe(true);
    expect((upsertSpy.mock.calls[1][0] as Record<string, unknown>).skills).toEqual([
      "python",
      "php",
      "react",
    ]);

    const intParsed = parseUtteranceLocally("tambah minat backend dan data analyst");
    const intRes = await executeAssistantIntent(intParsed, ctx);
    expect(intRes.ok).toBe(true);
    expect((upsertSpy.mock.calls[2][0] as Record<string, unknown>).interests).toEqual([
      "frontend",
      "backend",
      "data analyst",
    ]);
  });

  it("returns friendly pendingSlotPrompt with empty steps (no red error steps) when details are missing", async () => {
    const { supabase } = makeSupabaseMock({});
    const ctx = makeCtx(supabase);

    const askGpa = await executeAssistantIntent(parseUtteranceLocally("edit ipk gw dong"), ctx);
    expect(askGpa.ok).toBe(true);
    expect(askGpa.steps).toEqual([]);
    expect(askGpa.pendingSlotPrompt).toEqual({ intent: "update_profile", field: "gpa" });
    expect(askGpa.reply).toContain("IPK-mu");

    const askMove = await executeAssistantIntent(
      parseUtteranceLocally("pindahin lamaran gojek dong"),
      ctx,
    );
    expect(askMove.ok).toBe(true);
    expect(askMove.steps).toEqual([]);
    expect(askMove.pendingSlotPrompt).toEqual({
      intent: "move_application",
      postingQuery: "gojek",
    });
    expect(askMove.reply).toContain("Gojek");
  });

  it("handles physical button guidance navigation and dynamic /peta resolution smoothly", async () => {
    const navigate = vi.fn();
    const { supabase } = makeSupabaseMock({
      applications: [
        {
          id: "app-1",
          posting_id: "post-42",
          status: "preparing",
          deadline: null,
          updated_at: "2026-12-30T00:00:00Z",
          postings: { id: "post-42", title: "Backend Intern", company: "Gojek", deadline: null },
        },
      ],
    });
    const ctx = makeCtx(supabase, { navigate });

    const icsRes = await executeAssistantIntent(parseUtteranceLocally("klik ekspor kalender"), ctx);
    expect(icsRes.ok).toBe(true);
    expect(navigate).toHaveBeenCalledWith("/peta/post-42");
    expect(icsRes.reply).toContain("Ekspor Kalender (.ics)");

    const cvRes = await executeAssistantIntent(parseUtteranceLocally("pencet tombol upload cv"), ctx);
    expect(cvRes.ok).toBe(true);
    expect(navigate).toHaveBeenCalledWith("/akun#edit-profil");
    expect(cvRes.reply).toContain("Unggah CV PDF");
  });

  it("keeps profile-review.ts 100% free of em-dashes and routes ready profiles to /bedah", async () => {
    const { buildLocalProfileReview } = await import("./profile-review");
    for (const sample of [
      null,
      {
        program_name: "Teknik Informatika",
        semester: 6,
        final_year: false,
        gpa: 3.8,
        skills: ["react", "typescript", "python", "sql"],
        interests: ["frontend"],
        documents_owned: ["cv", "portofolio"],
        experiences: [
          {
            title: "Frontend Intern",
            organization: "PT Karya",
            period: "2025",
            highlight: "Membangun antarmuka dashboard analitik magang untuk 500 pengguna.",
          },
        ],
      },
      {
        program_name: null,
        semester: null,
        final_year: false,
        gpa: null,
        skills: ["python"],
        interests: [],
        documents_owned: [],
        experiences: [],
      },
    ]) {
      const review = buildLocalProfileReview(sample);
      expect(review.reply).not.toContain("—");
      if (sample && sample.gpa === 3.8) {
        expect(review.targetLink.href).toBe("/bedah");
        expect(review.reply).toContain("/bedah");
      }
    }
  });

  it("handles P0-E company fallback (#29), explicit range errors (#5, #8), and short extract guard (#45)", async () => {
    const updateSpy = vi.fn().mockResolvedValue({ error: null });
    const { supabase } = makeSupabaseMock({
      updateSpy,
      applications: [
        {
          id: "app-gojek",
          posting_id: "post-1",
          status: "ready",
          deadline: null,
          updated_at: "2026-12-30T00:00:00Z",
          postings: { id: "post-1", title: "Backend Intern", company: "Gojek", deadline: null },
        },
        {
          id: "app-tokped",
          posting_id: "post-2",
          status: "applied",
          deadline: null,
          updated_at: "2026-12-29T00:00:00Z",
          postings: { id: "post-2", title: "Frontend Intern", company: "Tokopedia", deadline: null },
        },
      ],
    });
    const ctx = makeCtx(supabase);

    // P0-E (#29): Matches Tokopedia even without "lamaran" prefix
    const msg29 = "alhamdulillah tokopedia udah dipanggil wawancara nih, geser dong";
    const mvRes = await executeAssistantIntent(parseUtteranceLocally(msg29), {
      ...ctx,
      rawText: msg29,
    });
    expect(mvRes.ok).toBe(true);
    expect(updateSpy).toHaveBeenCalledWith("applications", { status: "interview" }, "id", "app-tokped");

    // P1 (#5, #8): Out-of-range GPA & semester return clear range explanation + pendingSlotPrompt
    const badGpa = await executeAssistantIntent(
      parseUtteranceLocally("ubah ipk gw jadi 4.5 dong"),
      ctx,
    );
    expect(badGpa.steps).toEqual([]);
    expect(badGpa.reply).toContain("0,00 sampai 4,00");
    expect(badGpa.pendingSlotPrompt).toEqual({ intent: "update_profile", field: "gpa" });

    const badSem = await executeAssistantIntent(
      parseUtteranceLocally("ganti semester gw jadi 20"),
      ctx,
    );
    expect(badSem.steps).toEqual([]);
    expect(badSem.reply).toContain("1 sampai 14");
    expect(badSem.pendingSlotPrompt).toEqual({ intent: "update_profile", field: "semester" });

    // P1 (#45): Short command "tolong bedah lowongan ini" asks for full posting text cleanly
    const shortExt = await executeAssistantIntent(
      parseUtteranceLocally("tolong bedah lowongan ini"),
      ctx,
    );
    expect(shortExt.steps).toEqual([]);
    expect(shortExt.reply).toContain("lebih lengkap");
  });
});

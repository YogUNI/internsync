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

  it("enforces canMove() 1-step rule and blocks invalid jumps", async () => {
    const updateSpy = vi.fn().mockResolvedValue({ error: null });
    const { supabase } = makeSupabaseMock({
      updateSpy,
      applications: [
        {
          id: "app-1",
          posting_id: "post-1",
          status: "saved",
          deadline: null,
          updated_at: "2026-12-28T00:00:00Z",
          postings: { id: "post-1", title: "Frontend Intern", company: "PT Raksa", deadline: null },
        },
      ],
    });
    const ctx = makeCtx(supabase);

    const parsed = parseUtteranceLocally("pindahin loker frontend ke dilamar");
    const res = await executeAssistantIntent(parsed, ctx);

    expect(res.ok).toBe(false);
    expect(updateSpy).not.toHaveBeenCalled();
    expect(res.reply).toContain("Persiapan");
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
  });
});

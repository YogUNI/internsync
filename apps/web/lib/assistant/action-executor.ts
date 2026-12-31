/**
 * Deterministic Typed Action Executor for INTERNSYNC Conversational Assistant (MAT-18).
 *
 * Security & Privacy Guarantees:
 * - Zero profile/PII ever sent to external LLM providers (Golden Rule #3).
 * - All Supabase mutations run under the signed-in student's RLS session.
 * - Level 1 (read_navigate): executes read/navigation smoothly.
 * - Level 2 (write_undoable): mutates non-destructive profile/task data with 1-click Undo snapshot.
 * - Level 3 (sensitive_confirm): NEVER auto-executes (`withdrawn`); returns confirmation payload.
 */

import type { QueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  createExtraction,
  createExtractionFromUrl,
  isGuestResponse,
} from "@/lib/api/client";
import {
  fetchOpportunities,
  type OpportunityItem,
} from "@/lib/api/opportunities";
import {
  allowedMoves,
  canMove,
  statusLabel,
  type ApplicationStatus,
} from "@/lib/applications/status";
import {
  markFreshExtraction,
  saveGuestExtraction,
  saveSourceMeta,
} from "@/lib/extraction/session-store";
import {
  dispatchPortfolioDesignPatch,
  dispatchPortfolioDesignUndo,
  parsePortfolioDesignIntent,
  readPortfolioDesignSnapshot,
  type PortfolioStylePreset,
} from "@/lib/portfolio/design-bridge";
import {
  normalizeExperiences,
  normalizeSkills,
  parseExperiences,
  type ProfileExperience,
  type ProfilePayload,
} from "@/lib/profile/schema";
import type { Database } from "@/lib/supabase/database.types";

import { type AssistantParseResult } from "./action-protocol";
import { answerFromKnowledgeBase, OUT_OF_SCOPE_REPLY } from "./knowledge";
import {
  type PendingProfileField,
  type PendingSlotPrompt,
} from "./local-engine";
import { buildLocalProfileReview } from "./profile-review";

export type StepStatus = "pending" | "running" | "done" | "error";

export type ExecutedStep = {
  id: string;
  label: string;
  status: StepStatus;
  detail?: string;
};

export type UndoPayload =
  | {
      kind: "profile";
      userId: string;
      before: ProfilePayload;
      summary: string;
    }
  | {
      kind: "task_status";
      taskId: string;
      beforeStatus: "todo" | "done";
      title: string;
    }
  | {
      kind: "portfolio_design";
      summary: string;
    };

export type PendingConfirmation = {
  intent: "move_application";
  applicationId: string;
  postingId: string;
  title: string;
  fromStatus: ApplicationStatus;
  targetStatus: "withdrawn";
};

export type ExecutionOutcome = {
  ok: boolean;
  reply: string;
  chips?: string[];
  steps: ExecutedStep[];
  navigatedTo?: string;
  targetLink?: { label: string; href: string };
  undo?: UndoPayload;
  confirmation?: PendingConfirmation;
  opportunities?: OpportunityItem[];
  portfolioPresets?: PortfolioStylePreset[];
  recommendedPresetId?: string;
  requiresAuth?: boolean;
  pendingSlotPrompt?: PendingSlotPrompt;
};

export type ExecutorContext = {
  supabase: SupabaseClient<Database>;
  queryClient: QueryClient;
  pathname: string;
  rawText?: string;
  navigate: (href: string) => void;
  refresh: () => void;
  lastUndo: UndoPayload | null;
  onUndoConsumed: () => void;
  onStepUpdate?: (steps: ExecutedStep[]) => void;
};

type AppRowWithPosting = {
  id: string;
  posting_id: string;
  status: string;
  deadline: string | null;
  updated_at: string;
  postings: { id: string; title: string; company: string | null; deadline: string | null } | null;
};

const PRE_APPLY_STATUSES = new Set(["saved", "preparing", "ready"]);

function parseIsoDay(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return null;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function daysUntil(iso: string, today = new Date()): number | null {
  const due = parseIsoDay(iso);
  if (!due) return null;
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.round((due.getTime() - base) / (24 * 60 * 60 * 1000));
}

function currentPostingIdFromPath(pathname: string): string | null {
  const m = /^\/(?:kelayakan|peta)\/([^/?#]+)/.exec(pathname);
  return m ? decodeURIComponent(m[1]) : null;
}

function formatGpaId(gpa: number): string {
  return gpa.toFixed(2).replace(".", ",");
}

const MSG_MATCH_STOP = new Set([
  "lamaran",
  "lowongan",
  "loker",
  "intern",
  "internship",
  "magang",
  "posisi",
  "sudah",
  "udah",
  "belum",
  "pindahkan",
  "pindahin",
  "geser",
  "tarik",
  "wawancara",
  "interview",
  "dilamar",
  "persiapan",
  "siap",
  "hasil",
  "ditarik",
  "apply",
  "submit",
  "dipanggil",
  "lolos",
  "tugas",
  "selesai",
  "centang",
  "kelayakan",
  "peta",
  "cek",
  "tolong",
  "dong",
  "nih",
  "bro",
  "kak",
  "alhamdulillah",
]);

function matchByQuery<T extends { title: string; company?: string | null }>(
  items: T[],
  query: string | undefined,
  fallbackMessage?: string,
): T | null {
  if (items.length === 0) return null;
  if (!query || query === "latest") {
    if (fallbackMessage && fallbackMessage.trim()) {
      const msgLow = fallbackMessage.toLowerCase();
      // First pass: direct company name match inside the free-form user message (#29)
      const byCompany = items.find((item) => {
        const comp = (item.company ?? "").trim().toLowerCase();
        if (comp.length < 3) return false;
        if (msgLow.includes(comp)) return true;
        const compTokens = comp
          .replace(/^pt\.?\s+/i, "")
          .split(/\s+/)
          .filter((t) => t.length >= 3 && !MSG_MATCH_STOP.has(t));
        return compTokens.some((tok) => msgLow.includes(tok));
      });
      if (byCompany) return byCompany;

      // Second pass: distinctive title token match inside the user message
      const byTitle = items.find((item) => {
        const titleTokens = item.title
          .toLowerCase()
          .split(/\s+/)
          .filter((t) => t.length >= 3 && !MSG_MATCH_STOP.has(t));
        return titleTokens.some((tok) => msgLow.includes(tok));
      });
      if (byTitle) return byTitle;
    }
    return items[0];
  }
  const q = query.trim().toLowerCase();
  const exact = items.find(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      (item.company ?? "").toLowerCase().includes(q),
  );
  if (exact) return exact;
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) return items[0];
  return (
    items.find((item) => {
      const hay = `${item.title} ${item.company ?? ""}`.toLowerCase();
      return tokens.some((tok) => hay.includes(tok));
    }) ?? null
  );
}

function emitSteps(
  steps: ExecutedStep[],
  onStepUpdate?: (steps: ExecutedStep[]) => void,
): void {
  onStepUpdate?.(steps.map((s) => ({ ...s })));
}

async function getSignedInSession(
  supabase: SupabaseClient<Database>,
): Promise<{ userId: string; accessToken: string | null } | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) return null;
  return { userId: session.user.id, accessToken: session.access_token ?? null };
}

function guestRequiredOutcome(steps: ExecutedStep[], nextPath: string): ExecutionOutcome {
  return {
    ok: false,
    requiresAuth: true,
    reply:
      "Untuk menyimpan atau membaca data akunmu, kamu perlu masuk dulu ya. Profil dan lamaranmu tetap aman di akunmu dan tidak pernah dikirim ke AI eksternal.",
    steps: steps.map((s, idx) =>
      idx === 0 ? { ...s, status: "done" } : { ...s, status: "error", detail: "Perlu masuk akun" },
    ),
    targetLink: { label: "Masuk ke akun", href: `/masuk?next=${encodeURIComponent(nextPath)}` },
  };
}

export async function executeUndoAction(
  undo: UndoPayload,
  ctx: Pick<ExecutorContext, "supabase" | "queryClient" | "refresh">,
): Promise<{ ok: boolean; reply: string }> {
  if (undo.kind === "profile") {
    const { error } = await ctx.supabase.from("profiles").upsert(
      {
        user_id: undo.userId,
        program_name: undo.before.program_name,
        semester: undo.before.semester,
        final_year: undo.before.final_year,
        gpa: undo.before.gpa,
        interests: undo.before.interests,
        skills: undo.before.skills,
        documents_owned: undo.before.documents_owned,
        experiences: undo.before.experiences,
      },
      { onConflict: "user_id" },
    );
    if (error) {
      return { ok: false, reply: "Gagal mengembalikan profil sebelumnya. Coba lagi sebentar ya." };
    }
    await Promise.all([
      ctx.queryClient.invalidateQueries({ queryKey: ["profile"] }),
      ctx.queryClient.invalidateQueries({ queryKey: ["eligibility"] }),
    ]);
    ctx.refresh();
    return { ok: true, reply: `Perubahan profil (${undo.summary}) berhasil dikembalikan seperti semula.` };
  }

  if (undo.kind === "portfolio_design") {
    dispatchPortfolioDesignUndo();
    return {
      ok: true,
      reply: `Perubahan desain portofolio (${undo.summary}) sudah dikembalikan ke tampilan sebelumnya.`,
    };
  }

  const { error } = await ctx.supabase
    .from("tasks")
    .update({ status: undo.beforeStatus })
    .eq("id", undo.taskId);
  if (error) {
    return { ok: false, reply: "Gagal mengembalikan status tugas. Coba ulangi sebentar ya." };
  }
  await Promise.all([
    ctx.queryClient.invalidateQueries({ queryKey: ["plan"] }),
    ctx.queryClient.invalidateQueries({ queryKey: ["tasks"] }),
  ]);
  ctx.refresh();
  return {
    ok: true,
    reply: `Status tugas "${undo.title}" dikembalikan ke ${undo.beforeStatus === "done" ? "Selesai" : "Belum selesai"}.`,
  };
}

export async function confirmSensitiveAction(
  confirmation: PendingConfirmation,
  ctx: Pick<ExecutorContext, "supabase" | "queryClient" | "navigate" | "refresh">,
): Promise<ExecutionOutcome> {
  const steps: ExecutedStep[] = [
    { id: "confirm", label: "Konfirmasi penarikan lamaran diterima", status: "done" },
    { id: "update", label: `Memindahkan "${confirmation.title}" ke Ditarik`, status: "running" },
  ];

  const { error } = await ctx.supabase
    .from("applications")
    .update({ status: "withdrawn" })
    .eq("id", confirmation.applicationId);

  if (error) {
    steps[1] = { ...steps[1], status: "error", detail: "Gagal memperbarui status" };
    return {
      ok: false,
      reply: "Gagal menarik lamaran. Pastikan koneksi stabil lalu coba lagi di Papan.",
      steps,
      targetLink: { label: "Buka Papan Lamaran", href: "/papan" },
    };
  }

  steps[1] = { ...steps[1], status: "done" };
  await ctx.queryClient.invalidateQueries({ queryKey: ["applications"] });
  ctx.navigate("/papan");
  ctx.refresh();
  return {
    ok: true,
    reply: `Lamaran "${confirmation.title}" sudah dipindahkan ke bagian Ditarik di Papan Lamaran.`,
    chips: ["Status: Ditarik"],
    steps,
    navigatedTo: "/papan",
    targetLink: { label: "Lihat di Papan", href: "/papan" },
  };
}

export async function executeAssistantIntent(
  parsed: AssistantParseResult,
  ctx: ExecutorContext,
): Promise<ExecutionOutcome> {
  const baseSteps: ExecutedStep[] = [
    { id: "understand", label: "Memahami permintaanmu", status: "done" },
    ...parsed.actionPlan.map((step) => ({
      id: step.id,
      label: step.label,
      status: "pending" as StepStatus,
    })),
  ];

  // 1. Out of scope
  if (parsed.intent === "out_of_scope") {
    return { ok: true, reply: OUT_OF_SCOPE_REPLY, steps: [] };
  }

  // 2. Explain feature (static verified KB OR 100% local deterministic Profile Review)
  if (parsed.intent === "explain_feature") {
    if (parsed.slots.topic === "profile_review") {
      const reviewSteps: ExecutedStep[] = [
        { id: "load_profile", label: "Membaca data profilmu", status: "running" },
      ];
      emitSteps(reviewSteps, ctx.onStepUpdate);
      const session = await getSignedInSession(ctx.supabase);
      if (!session) {
        return guestRequiredOutcome(reviewSteps, "/akun");
      }
      const { data: row } = await ctx.supabase
        .from("profiles")
        .select(
          "program_name, semester, final_year, gpa, skills, interests, documents_owned, experiences",
        )
        .eq("user_id", session.userId)
        .maybeSingle();

      const review = buildLocalProfileReview(
        row
          ? {
              program_name: row.program_name,
              semester: row.semester,
              final_year: Boolean(row.final_year),
              gpa: row.gpa !== null ? Number(row.gpa) : null,
              skills: Array.isArray(row.skills) ? row.skills.map(String) : [],
              interests: Array.isArray(row.interests) ? row.interests.map(String) : [],
              documents_owned: Array.isArray(row.documents_owned)
                ? row.documents_owned.map(String)
                : [],
              experiences: parseExperiences(row.experiences),
            }
          : null,
      );
      reviewSteps[0] = { ...reviewSteps[0], status: "done" };
      emitSteps(reviewSteps, ctx.onStepUpdate);
      return {
        ok: true,
        reply: review.reply,
        chips: review.chips,
        steps: [],
        targetLink: review.targetLink,
      };
    }

    const answer = answerFromKnowledgeBase(parsed.slots.topic);
    return {
      ok: true,
      reply: answer.reply,
      steps: [],
      targetLink: answer.link,
    };
  }

  // 3. Navigate & physical button guidance
  if (parsed.intent === "navigate") {
    const rawRoute = typeof parsed.slots.route === "string" ? parsed.slots.route : "/beranda";
    const uiHint = typeof parsed.slots.ui_hint === "string" ? parsed.slots.ui_hint : undefined;
    const steps: ExecutedStep[] = [
      { id: "understand", label: "Memahami tujuan halaman", status: "done" },
      { id: "navigate", label: "Menyiapkan halaman tujuan", status: "running" },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    let dest = rawRoute;
    let fallbackNote: string | null = null;

    if (rawRoute === "/kelayakan" || rawRoute === "/peta" || rawRoute === "/hasil") {
      const routePostingId = currentPostingIdFromPath(ctx.pathname);
      if (routePostingId) {
        dest = `${rawRoute}/${routePostingId}`;
      } else {
        const session = await getSignedInSession(ctx.supabase);
        if (session) {
          if (rawRoute === "/peta") {
            const { data } = await ctx.supabase
              .from("applications")
              .select("posting_id")
              .eq("user_id", session.userId)
              .order("updated_at", { ascending: false })
              .limit(1);
            const firstId = data?.[0]?.posting_id;
            if (firstId) {
              dest = `/peta/${firstId}`;
            } else {
              dest = "/papan";
              fallbackNote =
                "Belum ada Peta Persiapan aktif di akunmu. Aku buka Papan Lamaran (/papan) dulu ya supaya kamu bisa pilih lowongan dan buat petanya.";
            }
          } else {
            const { data } = await ctx.supabase
              .from("postings")
              .select("id")
              .eq("user_id", session.userId)
              .eq("archived", false)
              .order("confirmed_at", { ascending: false })
              .limit(1);
            const firstId = data?.[0]?.id;
            if (firstId) {
              dest = `${rawRoute}/${firstId}`;
            } else {
              dest = "/bedah";
              fallbackNote =
                "Belum ada lowongan tersimpan untuk dicek. Aku buka halaman Bedah Lowongan (/bedah) dulu ya supaya kamu bisa tempel lowongan pertamamu.";
            }
          }
        } else {
          dest = rawRoute === "/peta" ? "/papan" : "/bedah";
          fallbackNote =
            rawRoute === "/peta"
              ? "Aku buka Papan Lamaran (/papan) dulu ya. Masuk ke akunmu lalu pilih lowongan untuk membuka Peta Persiapannya."
              : "Aku buka halaman Bedah Lowongan (/bedah) dulu ya supaya kamu bisa tempel teks atau tautan lowongan.";
        }
      }
    }

    ctx.navigate(dest);
    const finished: ExecutedStep[] = [
      steps[0],
      { id: "navigate", label: `Mengarahkan ke ${dest}`, status: "done" },
    ];
    emitSteps(finished, ctx.onStepUpdate);

    let reply = fallbackNote ?? `Siap, aku sudah membukakan halaman ${dest} untukmu.`;
    if (uiHint === "upload_cv") {
      reply =
        "Siap, aku sudah buka halaman Edit Profil (/akun#edit-profil). Klik tombol Unggah CV PDF di sana ya, berkasnya dibaca langsung di browsermu.";
    } else if (uiHint === "export_ics") {
      reply = fallbackNote
        ? "Belum ada Peta Persiapan aktif di akunmu. Aku buka Papan Lamaran (/papan) dulu ya, pilih lowongan dan buat petanya lalu klik tombol Ekspor Kalender (.ics)."
        : `Siap, aku sudah buka Peta Persiapanmu (${dest}). Klik tombol Ekspor Kalender (.ics) di bagian atas halaman untuk mengunduh jadwalnya ya.`;
    } else if (uiHint === "export_portfolio") {
      reply =
        "Siap, aku sudah buka Studio Portofolio (/portofolio). Klik tombol Unduh PDF atau Ekspor PPTX di bilah atas untuk menyimpan portofoliomu ya.";
    } else if (uiHint === "account_security") {
      reply =
        "Demi keamanan akunmu, ekspor data atau hapus akun perlu dikonfirmasi langsung oleh kamu. Aku sudah buka bagian Keamanan Akun (/akun#keamanan) ya.";
    }

    return {
      ok: true,
      reply,
      chips: [`Halaman: ${dest}`],
      steps: finished,
      navigatedTo: dest,
      targetLink: { label: `Buka ${dest}`, href: dest },
    };
  }

  // 3b. Customize portfolio (100% browser-local Co-Designer, 0 PII to LLM, works for guests & signed-in)
  if (parsed.intent === "customize_portfolio") {
    const rawPrompt =
      typeof parsed.slots.raw_prompt === "string"
        ? parsed.slots.raw_prompt
        : parsed.normalizedText;
    const normPrompt =
      typeof parsed.slots.normalized_prompt === "string"
        ? parsed.slots.normalized_prompt
        : parsed.normalizedText;

    const steps: ExecutedStep[] = [
      {
        id: "design_parse",
        label: "Membaca permintaan gaya desain portofolio",
        status: "done",
      },
      {
        id: "design_apply",
        label: "Menyiapkan perubahan di Studio Portofolio",
        status: "running",
      },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    const snapshot = readPortfolioDesignSnapshot();
    const result = parsePortfolioDesignIntent(rawPrompt, normPrompt, snapshot);
    const onPortfolioPage = ctx.pathname === "/portofolio" || ctx.pathname.startsWith("/portofolio/");

    if (result.mode === "presets") {
      steps[1] = {
        ...steps[1],
        label: "Menyiapkan 3 preset gaya studio 1-klik",
        status: "done",
      };
      emitSteps(steps, ctx.onStepUpdate);
      return {
        ok: true,
        reply: result.reply,
        steps,
        portfolioPresets: result.presets,
        recommendedPresetId: result.recommendedPresetId,
        targetLink: onPortfolioPage
          ? undefined
          : { label: "Buka Studio Portofolio", href: "/portofolio" },
      };
    }

    const summary = result.changes.slice(0, 3).join(", ");
    dispatchPortfolioDesignPatch(result.patch, {
      focusSection: result.focusSection,
      summary,
      queueForNavigation: !onPortfolioPage,
    });

    if (!onPortfolioPage) {
      ctx.navigate("/portofolio");
    }

    steps[1] = {
      ...steps[1],
      label: onPortfolioPage
        ? "Pratinjau Studio Portofolio diperbarui langsung"
        : "Membuka Studio Portofolio & menerapkan gaya",
      status: "done",
    };
    emitSteps(steps, ctx.onStepUpdate);

    return {
      ok: true,
      reply: result.reply,
      chips: result.changes.slice(0, 4),
      steps,
      navigatedTo: onPortfolioPage ? undefined : "/portofolio",
      targetLink: onPortfolioPage
        ? undefined
        : { label: "Lihat Studio Portofolio", href: "/portofolio" },
      undo: {
        kind: "portfolio_design",
        summary: summary || "perubahan gaya portofolio",
      },
    };
  }

  // 4. Undo last action
  if (parsed.intent === "undo_last_action") {
    if (!ctx.lastUndo) {
      const doneSteps = baseSteps.map((s) => ({ ...s, status: "done" as StepStatus }));
      return {
        ok: true,
        reply:
          "Saat ini tidak ada perubahan profil atau tugas yang bisa diurungkan. Perubahan status papan bersifat satu arah sesuai aturan papan.",
        steps: doneSteps,
      };
    }
    const steps = baseSteps.map((s, i) => ({
      ...s,
      status: i === 0 ? ("done" as StepStatus) : ("running" as StepStatus),
    }));
    emitSteps(steps, ctx.onStepUpdate);
    const res = await executeUndoAction(ctx.lastUndo, ctx);
    if (res.ok) ctx.onUndoConsumed();
    const finished = steps.map((s, i) => ({
      ...s,
      status: i === 0 ? ("done" as StepStatus) : res.ok ? ("done" as StepStatus) : ("error" as StepStatus),
    }));
    emitSteps(finished, ctx.onStepUpdate);
    return { ok: res.ok, reply: res.reply, steps: finished };
  }

  // 5. Extract posting (works for both signed-in and guest!)
  if (parsed.intent === "extract_posting") {
    const steps: ExecutedStep[] = [
      { id: "understand", label: "Memahami permintaan bedah lowongan", status: "done" },
      { id: "extract", label: "Membedah syarat lowongan", status: "running" },
      { id: "navigate", label: "Membuka Lembar Bedah", status: "pending" },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    const session = await getSignedInSession(ctx.supabase);
    const sourceType = parsed.slots.source_type === "url" ? "url" : "text";
    try {
      if (sourceType === "url" && typeof parsed.slots.url === "string") {
        const url = parsed.slots.url;
        const response = await createExtractionFromUrl(url, session?.accessToken);
        steps[1] = { ...steps[1], status: "done" };
        steps[2] = { ...steps[2], status: "running" };
        emitSteps(steps, ctx.onStepUpdate);

        if (isGuestResponse(response)) {
          saveGuestExtraction(response, {
            mode: "url",
            rawText: response.extracted_text ?? "",
            sourceUrl: url,
          });
          markFreshExtraction("tamu");
          ctx.navigate("/hasil/tamu");
          steps[2] = { ...steps[2], status: "done" };
          return {
            ok: true,
            reply: "Tautan lowongan berhasil dibedah. Aku sudah membukakan Lembar Bedah di halamanmu.",
            chips: ["Sumber: Tautan publik"],
            steps,
            navigatedTo: "/hasil/tamu",
            targetLink: { label: "Lihat Lembar Bedah", href: "/hasil/tamu" },
          };
        }
        saveSourceMeta(response.id, {
          mode: "url",
          rawText: response.extracted_text ?? "",
          sourceUrl: url,
        });
        markFreshExtraction(response.id);
        const dest = `/hasil/${response.id}`;
        ctx.navigate(dest);
        steps[2] = { ...steps[2], status: "done" };
        return {
          ok: true,
          reply: "Tautan lowongan berhasil dibedah beserta kutipan syaratnya. Silakan cek di Lembar Bedah.",
          chips: ["Sumber: Tautan publik"],
          steps,
          navigatedTo: dest,
          targetLink: { label: "Buka Lembar Bedah", href: dest },
        };
      }

      const rawText = typeof parsed.slots.text === "string" ? parsed.slots.text.trim() : "";
      if (rawText.length < 40) {
        return {
          ok: true,
          reply:
            "Tempelkan teks syarat lowongan yang lebih lengkap atau tautan publik lowongannya di sini ya, nanti langsung aku bedahkan.",
          steps: [],
          targetLink: { label: "Buka Bedah Lowongan", href: "/bedah" },
        };
      }

      const response = await createExtraction(rawText, session?.accessToken);
      steps[1] = { ...steps[1], status: "done" };
      steps[2] = { ...steps[2], status: "running" };
      emitSteps(steps, ctx.onStepUpdate);

      if (isGuestResponse(response)) {
        saveGuestExtraction(response, { mode: "text", rawText });
        markFreshExtraction("tamu");
        ctx.navigate("/hasil/tamu");
        steps[2] = { ...steps[2], status: "done" };
        return {
          ok: true,
          reply: "Lowongan berhasil dibedah. Aku sudah membukakan Lembar Bedah untuk kamu periksa.",
          chips: ["Sumber: Teks lowongan"],
          steps,
          navigatedTo: "/hasil/tamu",
          targetLink: { label: "Lihat Lembar Bedah", href: "/hasil/tamu" },
        };
      }
      saveSourceMeta(response.id, { mode: "text", rawText });
      markFreshExtraction(response.id);
      const dest = `/hasil/${response.id}`;
      ctx.navigate(dest);
      steps[2] = { ...steps[2], status: "done" };
      return {
        ok: true,
        reply: "Lowongan berhasil dibedah beserta kutipan buktinya. Aku sudah arahkan ke Lembar Bedah.",
        chips: ["Sumber: Teks lowongan"],
        steps,
        navigatedTo: dest,
        targetLink: { label: "Buka Lembar Bedah", href: dest },
      };
    } catch {
      steps[1] = { ...steps[1], status: "error", detail: "Ekstraksi gagal" };
      return {
        ok: false,
        reply:
          "Lowongan ini belum berhasil dibaca otomatis (misalnya tautan butuh login atau server sibuk). Kamu bisa menempel teks lowongannya langsung di Beranda.",
        steps,
        targetLink: { label: "Tempel di Beranda", href: "/beranda" },
      };
    }
  }

  // 5b. Search opportunities (Level 1 Read — works for signed-in profile ranking and guests)
  if (parsed.intent === "search_opportunities") {
    const q = typeof parsed.slots.query === "string" ? parsed.slots.query : "";
    const domain = typeof parsed.slots.domain === "string" ? parsed.slots.domain : undefined;
    const workMode =
      typeof parsed.slots.work_mode === "string" ? parsed.slots.work_mode : undefined;
    const steps: ExecutedStep[] = [
      { id: "understand", label: "Membaca kata kunci pencarian magang", status: "done" },
      { id: "search", label: "Mencari lowongan cocok di Eksplor Magang", status: "running" },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    const session = await getSignedInSession(ctx.supabase);
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (domain) qs.set("domain", domain);
    if (workMode) qs.set("work_mode", workMode);
    const exploreHref = `/lowongan${qs.toString() ? `?${qs.toString()}` : ""}`;

    try {
      const data = await fetchOpportunities(
        {
          q,
          domain,
          work_mode: workMode,
          include_live: true,
          limit: 4,
        },
        session?.accessToken,
      );
      const items = data.items ?? [];
      const total = data.total ?? items.length;
      steps[1] = {
        ...steps[1],
        status: "done",
        detail: `${total} peluang ditemukan`,
      };
      emitSteps(steps, ctx.onStepUpdate);

      if (items.length === 0) {
        return {
          ok: true,
          reply:
            "Belum ketemu lowongan yang persis cocok dengan filter tadi. Kamu bisa cek semua katalog atau pakai Radar Pencarian Langsung di halaman Eksplor Magang.",
          steps,
          targetLink: { label: "Buka Eksplor Magang", href: exploreHref },
        };
      }

      const intro = data.profile_applied
        ? `Ketemu ${total} peluang magang dan sudah aku urutkan sesuai profilmu! Ini ${items.length} yang paling pas buat kamu cek dulu:`
        : `Ketemu ${total} peluang magang yang relevan! Ini ${items.length} pilihan teratas untukmu:`;
      const chips: string[] = [];
      if (domain) chips.push(`Bidang: ${domain}`);
      if (workMode) chips.push(`Mode: ${workMode}`);
      if (data.profile_applied) chips.push("Cocok profil otomatis");

      return {
        ok: true,
        reply: intro,
        chips,
        steps,
        opportunities: items,
        targetLink: { label: `Lihat semua (${total}) di Eksplor Magang`, href: exploreHref },
      };
    } catch {
      steps[1] = { ...steps[1], status: "error", detail: "Layanan belum terjangkau" };
      emitSteps(steps, ctx.onStepUpdate);
      return {
        ok: false,
        reply:
          "Daftar lowongan sedang belum bisa dimuat sekarang. Kamu bisa buka halaman Eksplor Magang langsung atau coba lagi sebentar lagi.",
        steps,
        targetLink: { label: "Buka Eksplor Magang", href: exploreHref },
      };
    }
  }

  // All remaining intents read/write signed-in student data via RLS
  const session = await getSignedInSession(ctx.supabase);
  if (!session) {
    return guestRequiredOutcome(baseSteps, ctx.pathname || "/beranda");
  }

  // 6. Update profile (Level 2 Undoable)
  if (parsed.intent === "update_profile") {
    const slots = parsed.slots;
    const skillsAdd = Array.isArray(slots.skills_add)
      ? slots.skills_add.filter((s): s is string => typeof s === "string")
      : [];
    const skillsRemove = Array.isArray(slots.skills_remove)
      ? slots.skills_remove.filter((s): s is string => typeof s === "string")
      : [];
    const interestsAdd = Array.isArray(slots.interests_add)
      ? slots.interests_add.filter((s): s is string => typeof s === "string")
      : [];
    const docsAdd = Array.isArray(slots.documents_add)
      ? slots.documents_add.filter((d): d is string => typeof d === "string")
      : [];

    const hasAnyField =
      typeof slots.semester === "number" ||
      typeof slots.gpa === "number" ||
      typeof slots.final_year === "boolean" ||
      typeof slots.program_name === "string" ||
      skillsAdd.length > 0 ||
      skillsRemove.length > 0 ||
      interestsAdd.length > 0 ||
      docsAdd.length > 0;

    if (!hasAnyField) {
      if (typeof slots.invalid_gpa === "number") {
        return {
          ok: true,
          reply: "IPK hanya bisa diisi antara 0,00 sampai 4,00 ya. Mau diubah jadi berapa?",
          steps: [],
          pendingSlotPrompt: { intent: "update_profile", field: "gpa" },
        };
      }
      if (typeof slots.invalid_semester === "number") {
        return {
          ok: true,
          reply: "Semester di profil berlaku 1 sampai 14 ya. Kamu sekarang semester berapa?",
          steps: [],
          pendingSlotPrompt: { intent: "update_profile", field: "semester" },
        };
      }
      const hintText = parsed.normalizedText.toLowerCase();
      let field: PendingProfileField = "any";
      let reply =
        "Boleh, bagian profil mana yang mau aku ubah? Kamu bisa langsung sebutin santai aja, misalnya IPK, semester, prodi, skill, atau minatmu.";
      if (/\b(ipk|gpa)\b/.test(hintText)) {
        field = "gpa";
        reply = "Siap, IPK-mu mau diubah jadi berapa?";
      } else if (/\b(semester|smt)\b/.test(hintText)) {
        field = "semester";
        reply = "Sekarang mau diubah ke semester berapa?";
      } else if (/\b(prodi|jurusan)\b/.test(hintText)) {
        field = "program_name";
        reply = "Boleh, program studi atau jurusanmu apa?";
      } else if (/\b(hapus|buang|hilang)\b.*\b(skill|keahlian)\b/.test(hintText)) {
        field = "skills_remove";
        reply = "Skill apa aja yang mau dihapus dari profilmu?";
      } else if (/\b(skill|keahlian)\b/.test(hintText)) {
        field = "skills_add";
        reply = "Skill apa aja yang mau ditambahkan ke profilmu?";
      } else if (/\bminat\b/.test(hintText)) {
        field = "interests_add";
        reply = "Bidang magang apa aja yang lagi kamu minati?";
      }
      return {
        ok: true,
        reply,
        steps: [],
        pendingSlotPrompt: { intent: "update_profile", field },
      };
    }

    const steps: ExecutedStep[] = [
      { id: "understand", label: "Memahami pembaruan profil", status: "done" },
      { id: "save_profile", label: "Menyimpan perubahan ke profilmu", status: "running" },
      { id: "navigate", label: "Membuka ringkasan profil", status: "pending" },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    const { data: current } = await ctx.supabase
      .from("profiles")
      .select(
        "program_name, semester, final_year, gpa, interests, skills, documents_owned, experiences",
      )
      .eq("user_id", session.userId)
      .maybeSingle();

    const before: ProfilePayload = {
      program_name: current?.program_name ?? null,
      semester: current?.semester ?? null,
      final_year: Boolean(current?.final_year),
      gpa: current?.gpa ?? null,
      interests: current?.interests ?? [],
      skills: current?.skills ?? [],
      documents_owned: current?.documents_owned ?? [],
      experiences: parseExperiences(current?.experiences),
    };

    const removeSet = new Set(skillsRemove.map((s) => s.trim().toLowerCase()));
    const keptSkills =
      removeSet.size > 0
        ? before.skills.filter((s) => !removeSet.has(s.trim().toLowerCase()))
        : before.skills;

    const nextSkills =
      skillsAdd.length > 0 ? normalizeSkills([...keptSkills, ...skillsAdd]) : keptSkills;

    const nextInterests =
      interestsAdd.length > 0
        ? slots.interests_replace === true
          ? normalizeSkills(interestsAdd, 10)
          : normalizeSkills([...before.interests, ...interestsAdd], 10)
        : before.interests;

    const nextDocs =
      docsAdd.length > 0
        ? Array.from(new Set([...before.documents_owned, ...docsAdd]))
        : before.documents_owned;

    const updated: ProfilePayload = {
      ...before,
      program_name:
        typeof slots.program_name === "string" ? slots.program_name : before.program_name,
      semester: typeof slots.semester === "number" ? slots.semester : before.semester,
      final_year:
        typeof slots.final_year === "boolean" ? slots.final_year : before.final_year,
      gpa: typeof slots.gpa === "number" ? slots.gpa : before.gpa,
      interests: nextInterests,
      skills: nextSkills,
      documents_owned: nextDocs,
    };

    const { error } = await ctx.supabase.from("profiles").upsert(
      {
        user_id: session.userId,
        program_name: updated.program_name,
        semester: updated.semester,
        final_year: updated.final_year,
        gpa: updated.gpa,
        interests: updated.interests,
        skills: updated.skills,
        documents_owned: updated.documents_owned,
        experiences: updated.experiences,
      },
      { onConflict: "user_id" },
    );

    if (error) {
      steps[1] = { ...steps[1], status: "error", detail: "Gagal menyimpan profil" };
      return {
        ok: false,
        reply: "Maaf, pembaruan profil belum tersimpan. Coba ulangi atau ubah langsung di halaman Akun.",
        steps,
        targetLink: { label: "Buka halaman Akun", href: "/akun#edit-profil" },
      };
    }

    const chips: string[] = [];
    if (typeof slots.program_name === "string") chips.push(`Prodi: ${slots.program_name}`);
    if (typeof slots.semester === "number") chips.push(`Semester ${slots.semester}`);
    if (typeof slots.gpa === "number") chips.push(`IPK ${formatGpaId(slots.gpa)}`);
    if (slots.final_year === true) chips.push("Tingkat akhir");
    for (const sk of skillsAdd) {
      chips.push(`+${sk}`);
    }
    for (const sk of skillsRemove) {
      chips.push(`-${sk}`);
    }
    for (const item of interestsAdd) {
      chips.push(`Minat: ${item}`);
    }
    for (const doc of docsAdd) {
      chips.push(`Dokumen: ${doc}`);
    }

    steps[1] = { ...steps[1], status: "done" };
    steps[2] = { ...steps[2], status: "running" };
    emitSteps(steps, ctx.onStepUpdate);

    await Promise.all([
      ctx.queryClient.invalidateQueries({ queryKey: ["profile"] }),
      ctx.queryClient.invalidateQueries({ queryKey: ["eligibility"] }),
    ]);

    const dest = "/akun#ringkasan-profil";
    if (!ctx.pathname.startsWith("/akun")) {
      ctx.navigate(dest);
    }
    ctx.refresh();
    steps[2] = { ...steps[2], status: "done" };
    emitSteps(steps, ctx.onStepUpdate);

    return {
      ok: true,
      reply: `Beres! Profilmu sudah diperbarui (${chips.join(", ")}). Kalau salah ketik, tinggal klik Urungkan di bawah ya.`,
      chips,
      steps,
      navigatedTo: dest,
      targetLink: { label: "Lihat ringkasan profil", href: dest },
      undo: {
        kind: "profile",
        userId: session.userId,
        before,
        summary: chips.join(", "),
      },
    };
  }

  // 7. Add experience (Level 2 Undoable)
  if (parsed.intent === "add_experience") {
    const title = typeof parsed.slots.title === "string" ? parsed.slots.title.trim() : "";
    const organization =
      typeof parsed.slots.organization === "string" ? parsed.slots.organization.trim() : "";
    const period = typeof parsed.slots.period === "string" ? parsed.slots.period.trim() : "";

    if (!title && !organization) {
      return {
        ok: true,
        reply:
          "Boleh, pengalaman apa yang mau dicatat? Tulis santai aja posisi atau proyek, tempat, sama tahunnya.",
        steps: [],
        pendingSlotPrompt: { intent: "add_experience" },
      };
    }

    const steps: ExecutedStep[] = [
      { id: "understand", label: "Membaca detail pengalaman", status: "done" },
      { id: "save_exp", label: "Menambahkan pengalaman ke profilmu", status: "running" },
      { id: "navigate", label: "Menampilkan profil terbarui", status: "pending" },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    const { data: current } = await ctx.supabase
      .from("profiles")
      .select(
        "program_name, semester, final_year, gpa, interests, skills, documents_owned, experiences",
      )
      .eq("user_id", session.userId)
      .maybeSingle();

    const before: ProfilePayload = {
      program_name: current?.program_name ?? null,
      semester: current?.semester ?? null,
      final_year: Boolean(current?.final_year),
      gpa: current?.gpa ?? null,
      interests: current?.interests ?? [],
      skills: current?.skills ?? [],
      documents_owned: current?.documents_owned ?? [],
      experiences: parseExperiences(current?.experiences),
    };

    const newItem: ProfileExperience = {
      title: title || "Pengalaman",
      organization,
      period,
      highlight: "",
    };
    const merged = normalizeExperiences([newItem, ...before.experiences]);

    const { error } = await ctx.supabase.from("profiles").upsert(
      {
        user_id: session.userId,
        program_name: before.program_name,
        semester: before.semester,
        final_year: before.final_year,
        gpa: before.gpa,
        interests: before.interests,
        skills: before.skills,
        documents_owned: before.documents_owned,
        experiences: merged,
      },
      { onConflict: "user_id" },
    );

    if (error) {
      steps[1] = { ...steps[1], status: "error", detail: "Gagal menyimpan pengalaman" };
      return {
        ok: false,
        reply: "Pengalaman belum berhasil tersimpan. Kamu bisa menambahkannya langsung di halaman Akun.",
        steps,
        targetLink: { label: "Edit di Akun", href: "/akun#edit-profil" },
      };
    }

    const label = [newItem.title, newItem.organization, newItem.period].filter(Boolean).join(" · ");
    steps[1] = { ...steps[1], status: "done" };
    steps[2] = { ...steps[2], status: "running" };
    await ctx.queryClient.invalidateQueries({ queryKey: ["profile"] });
    const dest = "/akun#ringkasan-profil";
    if (!ctx.pathname.startsWith("/akun")) ctx.navigate(dest);
    ctx.refresh();
    steps[2] = { ...steps[2], status: "done" };
    emitSteps(steps, ctx.onStepUpdate);

    return {
      ok: true,
      reply: `Pengalaman "${label}" sudah ditambahkan ke profilmu. Kamu bisa lengkapi ringkasannya kapan saja atau klik Urungkan.`,
      chips: [label],
      steps,
      navigatedTo: dest,
      targetLink: { label: "Lihat di profil", href: dest },
      undo: {
        kind: "profile",
        userId: session.userId,
        before,
        summary: `tambah pengalaman ${newItem.title}`,
      },
    };
  }

  // 8. List urgent deadlines (Level 1 Read)
  if (parsed.intent === "list_urgent") {
    const daysThreshold =
      typeof parsed.slots.days_threshold === "number" ? parsed.slots.days_threshold : 3;
    const steps: ExecutedStep[] = [
      { id: "understand", label: "Memahami pencarian tenggat dekat", status: "done" },
      { id: "query", label: `Memeriksa lamaran bertenggat <= ${daysThreshold} hari`, status: "running" },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    const { data, error } = await ctx.supabase
      .from("applications")
      .select("id, posting_id, status, deadline, updated_at, postings(id, title, company, deadline)")
      .eq("user_id", session.userId)
      .order("updated_at", { ascending: false })
      .limit(30);

    if (error) {
      steps[1] = { ...steps[1], status: "error" };
      return {
        ok: false,
        reply: "Gagal memuat daftar lamaran. Coba buka Papan Lamaran langsung.",
        steps,
        targetLink: { label: "Buka Papan", href: "/papan" },
      };
    }

    const rows = (data ?? []) as unknown as AppRowWithPosting[];
    const urgent = rows
      .map((row) => {
        const effDeadline = row.deadline ?? row.postings?.deadline ?? null;
        if (!effDeadline || !PRE_APPLY_STATUSES.has(row.status)) return null;
        const left = daysUntil(effDeadline);
        if (left === null || left < 0 || left > daysThreshold) return null;
        return {
          postingId: row.posting_id,
          title: row.postings?.title ?? "Lowongan",
          company: row.postings?.company ?? null,
          daysLeft: left,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.daysLeft - b.daysLeft);

    steps[1] = { ...steps[1], status: "done" };
    emitSteps(steps, ctx.onStepUpdate);

    if (urgent.length === 0) {
      return {
        ok: true,
        reply: `Aman! Tidak ada lamaran pra-daftar yang tenggatnya dalam ${daysThreshold} hari ke depan.`,
        chips: [`0 lamaran <= ${daysThreshold} hari`],
        steps,
        targetLink: { label: "Buka Papan Lamaran", href: "/papan" },
      };
    }

    const lines = urgent.slice(0, 4).map((u) => {
      const dueLabel =
        u.daysLeft === 0 ? "Hari ini" : u.daysLeft === 1 ? "Besok" : `${u.daysLeft} hari lagi`;
      return `${u.title}${u.company ? ` (${u.company})` : ""}: ${dueLabel}`;
    });
    const first = urgent[0];
    return {
      ok: true,
      reply: `Ada ${urgent.length} lamaran yang tenggatnya dekat: ${lines.join("; ")}.`,
      chips: urgent.slice(0, 3).map((u) => `${u.title} (H-${u.daysLeft})`),
      steps,
      targetLink: { label: `Buka peta ${first.title}`, href: `/peta/${first.postingId}` },
    };
  }

  // 9. Check eligibility (Level 1 Read + Navigate)
  if (parsed.intent === "check_eligibility") {
    const steps: ExecutedStep[] = [
      { id: "understand", label: "Memahami permintaan cek kelayakan", status: "done" },
      { id: "lookup", label: "Mencari lowongan terkait di akunmu", status: "running" },
      { id: "navigate", label: "Membuka rincian kelayakan", status: "pending" },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    const routePostingId = currentPostingIdFromPath(ctx.pathname);
    const query = typeof parsed.slots.posting_query === "string" ? parsed.slots.posting_query : "latest";

    const { data } = await ctx.supabase
      .from("postings")
      .select("id, title, company")
      .eq("user_id", session.userId)
      .eq("archived", false)
      .order("confirmed_at", { ascending: false })
      .limit(20);

    const postings = data ?? [];
    const fallbackMsg = `${ctx.rawText ?? ""} ${parsed.normalizedText}`;
    const target =
      (query === "latest" && routePostingId
        ? postings.find((p) => p.id === routePostingId)
        : null) ?? matchByQuery(postings, query, fallbackMsg);

    if (!target) {
      steps[1] = { ...steps[1], status: "error", detail: "Belum ada lowongan tersimpan" };
      return {
        ok: false,
        reply:
          "Belum ada lowongan terkonfirmasi yang cocok di akunmu. Tempel lowongan dulu di Beranda atau langsung di chat ini.",
        steps,
        targetLink: { label: "Tempel lowongan di Beranda", href: "/beranda" },
      };
    }

    steps[1] = { ...steps[1], status: "done" };
    steps[2] = { ...steps[2], status: "running" };
    const dest = `/kelayakan/${target.id}`;
    ctx.navigate(dest);
    steps[2] = { ...steps[2], status: "done" };
    emitSteps(steps, ctx.onStepUpdate);

    return {
      ok: true,
      reply: `Siap, aku sudah buka rincian kelayakan untuk "${target.title}".`,
      chips: [target.title],
      steps,
      navigatedTo: dest,
      targetLink: { label: "Buka halaman kelayakan", href: dest },
    };
  }

  // 10. Check plan (Level 1 Read + Navigate)
  if (parsed.intent === "check_plan") {
    const steps: ExecutedStep[] = [
      { id: "understand", label: "Memahami permintaan peta persiapan", status: "done" },
      { id: "lookup", label: "Membaca sisa tugas di peta persiapan", status: "running" },
      { id: "navigate", label: "Membuka Peta Persiapan", status: "pending" },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    const routePostingId = currentPostingIdFromPath(ctx.pathname);
    const query = typeof parsed.slots.posting_query === "string" ? parsed.slots.posting_query : "latest";

    const { data } = await ctx.supabase
      .from("applications")
      .select("id, posting_id, status, deadline, updated_at, postings(id, title, company, deadline)")
      .eq("user_id", session.userId)
      .order("updated_at", { ascending: false })
      .limit(20);

    const apps = ((data ?? []) as unknown as AppRowWithPosting[]).map((a) => ({
      ...a,
      title: a.postings?.title ?? "Lowongan",
      company: a.postings?.company ?? null,
    }));
    const fallbackMsg = `${ctx.rawText ?? ""} ${parsed.normalizedText}`;
    const target =
      (query === "latest" && routePostingId
        ? apps.find((a) => a.posting_id === routePostingId)
        : null) ?? matchByQuery(apps, query, fallbackMsg);

    if (!target) {
      steps[1] = { ...steps[1], status: "error", detail: "Belum ada peta aktif" };
      return {
        ok: false,
        reply: "Belum ada lamaran dengan Peta Persiapan di akunmu. Bedah lowongan lalu buat petanya dulu ya.",
        steps,
        targetLink: { label: "Buka Papan Lamaran", href: "/papan" },
      };
    }

    const { data: tasks } = await ctx.supabase
      .from("tasks")
      .select("id, title, status, due_date")
      .eq("application_id", target.id)
      .order("sort_order", { ascending: true });

    const allTasks = tasks ?? [];
    const undone = allTasks.filter((t) => t.status !== "done");
    const doneCount = allTasks.length - undone.length;

    steps[1] = { ...steps[1], status: "done" };
    steps[2] = { ...steps[2], status: "running" };
    const dest = `/peta/${target.posting_id}`;
    if (!ctx.pathname.startsWith(dest)) ctx.navigate(dest);
    steps[2] = { ...steps[2], status: "done" };
    emitSteps(steps, ctx.onStepUpdate);

    const summary =
      allTasks.length === 0
        ? `Peta "${target.title}" belum memiliki tugas. Aku sudah membukanya untukmu.`
        : undone.length === 0
          ? `Semua ${allTasks.length} tugas untuk "${target.title}" sudah selesai!`
          : `Progres "${target.title}": ${doneCount}/${allTasks.length} selesai. Sisa terdekat: ${undone
              .slice(0, 3)
              .map((t) => t.title)
              .join(", ")}.`;

    return {
      ok: true,
      reply: summary,
      chips: [`${doneCount}/${allTasks.length} tugas selesai`],
      steps,
      navigatedTo: dest,
      targetLink: { label: "Buka Peta Persiapan", href: dest },
    };
  }

  // 11. Move application (strict canMove() + Level 3 confirmation for withdrawn)
  if (parsed.intent === "move_application") {
    const targetStatus = parsed.slots.target_status as ApplicationStatus | undefined;
    const query = typeof parsed.slots.posting_query === "string" ? parsed.slots.posting_query : "latest";

    const steps: ExecutedStep[] = [
      { id: "understand", label: "Memahami target status lamaran", status: "done" },
      { id: "validate", label: "Memeriksa tahap tujuan lamaran", status: "running" },
      { id: "move", label: "Memperbarui status di Papan Lamaran", status: "pending" },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    if (!targetStatus) {
      const namedLabel =
        query && query !== "latest"
          ? `Lamaran ${query.replace(/\b\w/g, (ch) => ch.toUpperCase())}`
          : "Lamaran itu";
      return {
        ok: true,
        reply: `${namedLabel} mau dipindah ke tahap mana? Persiapan, Siap, Dilamar, Wawancara, Hasil, atau Ditarik?`,
        steps: [],
        pendingSlotPrompt: {
          intent: "move_application",
          postingQuery: query,
        },
      };
    }

    const { data } = await ctx.supabase
      .from("applications")
      .select("id, posting_id, status, deadline, updated_at, postings(id, title, company, deadline)")
      .eq("user_id", session.userId)
      .order("updated_at", { ascending: false })
      .limit(25);

    const apps = ((data ?? []) as unknown as AppRowWithPosting[]).map((a) => ({
      ...a,
      title: a.postings?.title ?? "Lowongan",
      company: a.postings?.company ?? null,
    }));
    const fallbackMsg = `${ctx.rawText ?? ""} ${parsed.normalizedText}`;
    const target = matchByQuery(apps, query, fallbackMsg);
    if (!target) {
      steps[1] = { ...steps[1], status: "error", detail: "Lamaran tidak ditemukan" };
      return {
        ok: false,
        reply: "Aku belum menemukan lamaran yang cocok di papanmu. Cek nama posisinya di Papan Lamaran ya.",
        steps,
        targetLink: { label: "Buka Papan Lamaran", href: "/papan" },
      };
    }

    const currentStatus = target.status as ApplicationStatus;
    if (!canMove(currentStatus, targetStatus)) {
      const nextValid = allowedMoves(currentStatus).map((s) => statusLabel(s));
      steps[1] = { ...steps[1], status: "error", detail: "Perpindahan tahap tidak tersedia" };
      return {
        ok: false,
        reply:
          currentStatus === targetStatus
            ? `Lamaran "${target.title}" sudah berada di tahap ${statusLabel(currentStatus)}.`
            : nextValid.length > 0
              ? `Lamaran "${target.title}" saat ini di tahap ${statusLabel(currentStatus)} dan belum bisa dipindah ke ${statusLabel(targetStatus)}. Pilihan yang tersedia: ${nextValid.join(" atau ")}.`
              : `Lamaran "${target.title}" sudah berada di tahap akhir (${statusLabel(currentStatus)}) dan tidak bisa dipindahkan lagi.`,
        chips: [`Saat ini: ${statusLabel(currentStatus)}`],
        steps,
        targetLink: { label: "Buka Papan Lamaran", href: "/papan" },
      };
    }

    // Level 3 sensitive action: require explicit confirmation before withdrawing
    if (targetStatus === "withdrawn") {
      steps[1] = { ...steps[1], status: "done" };
      steps[2] = { ...steps[2], status: "pending", detail: "Menunggu konfirmasimu" };
      emitSteps(steps, ctx.onStepUpdate);
      return {
        ok: true,
        reply: `Memindahkan "${target.title}" ke arsip / ditarik akan menghentikan pengingat tenggatnya (masih bisa dipulihkan ke Tersimpan). Yakin ingin melanjutkan?`,
        chips: [`${statusLabel(currentStatus)} -> Diarsipkan`],
        steps,
        confirmation: {
          intent: "move_application",
          applicationId: target.id,
          postingId: target.posting_id,
          title: target.title,
          fromStatus: currentStatus,
          targetStatus: "withdrawn",
        },
      };
    }

    steps[1] = { ...steps[1], status: "done" };
    steps[2] = { ...steps[2], status: "running" };
    emitSteps(steps, ctx.onStepUpdate);

    const { error } = await ctx.supabase
      .from("applications")
      .update({ status: targetStatus })
      .eq("id", target.id);

    if (error) {
      steps[2] = { ...steps[2], status: "error", detail: "Gagal menyimpan status" };
      return {
        ok: false,
        reply: "Gagal memindahkan status kartu di database. Coba geser langsung di Papan Lamaran.",
        steps,
        targetLink: { label: "Buka Papan Lamaran", href: "/papan" },
      };
    }

    await ctx.queryClient.invalidateQueries({ queryKey: ["applications"] });
    if (!ctx.pathname.startsWith("/papan")) ctx.navigate("/papan");
    ctx.refresh();
    steps[2] = { ...steps[2], status: "done" };
    emitSteps(steps, ctx.onStepUpdate);

    return {
      ok: true,
      reply: `Kartu "${target.title}" berhasil dipindahkan dari ${statusLabel(currentStatus)} ke ${statusLabel(targetStatus)}.`,
      chips: [`${statusLabel(currentStatus)} -> ${statusLabel(targetStatus)}`],
      steps,
      navigatedTo: "/papan",
      targetLink: { label: "Lihat di Papan", href: "/papan" },
    };
  }

  // 12. Toggle task (Level 2 Undoable)
  if (parsed.intent === "toggle_task") {
    const wantDone = parsed.slots.done !== false;
    const taskQuery =
      typeof parsed.slots.task_query === "string" ? parsed.slots.task_query.toLowerCase() : "";
    const postingQuery =
      typeof parsed.slots.posting_query === "string" ? parsed.slots.posting_query : "latest";
    const routePostingId = currentPostingIdFromPath(ctx.pathname);

    const steps: ExecutedStep[] = [
      { id: "understand", label: "Memahami tugas yang ditandai", status: "done" },
      { id: "lookup", label: "Mencari tugas di peta persiapan", status: "running" },
      { id: "toggle", label: "Memperbarui status centang tugas", status: "pending" },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    const { data: appData } = await ctx.supabase
      .from("applications")
      .select("id, posting_id, status, deadline, updated_at, postings(id, title, company, deadline)")
      .eq("user_id", session.userId)
      .order("updated_at", { ascending: false })
      .limit(20);

    const apps = ((appData ?? []) as unknown as AppRowWithPosting[]).map((a) => ({
      ...a,
      title: a.postings?.title ?? "Lowongan",
      company: a.postings?.company ?? null,
    }));
    const fallbackMsg = `${ctx.rawText ?? ""} ${parsed.normalizedText}`;
    const targetApp =
      (postingQuery === "latest" && routePostingId
        ? apps.find((a) => a.posting_id === routePostingId)
        : null) ?? matchByQuery(apps, postingQuery, fallbackMsg);

    if (!targetApp) {
      steps[1] = { ...steps[1], status: "error", detail: "Peta belum ditemukan" };
      return {
        ok: false,
        reply: "Aku belum menemukan peta persiapan yang cocok di akunmu.",
        steps,
        targetLink: { label: "Buka Papan Lamaran", href: "/papan" },
      };
    }

    const { data: tasks } = await ctx.supabase
      .from("tasks")
      .select("id, title, status")
      .eq("application_id", targetApp.id)
      .order("sort_order", { ascending: true });

    const allTasks = tasks ?? [];
    const matchedTask =
      (taskQuery
        ? allTasks.find((t) => t.title.toLowerCase().includes(taskQuery))
        : null) ??
      allTasks.find((t) => (wantDone ? t.status !== "done" : t.status === "done")) ??
      allTasks[0];

    if (!matchedTask) {
      steps[1] = { ...steps[1], status: "error", detail: "Tugas kosong" };
      return {
        ok: false,
        reply: `Belum ada tugas di peta "${targetApp.title}".`,
        steps,
        targetLink: { label: "Buka Peta Persiapan", href: `/peta/${targetApp.posting_id}` },
      };
    }

    const nextStatus: "done" | "todo" = wantDone ? "done" : "todo";
    const beforeStatus: "done" | "todo" = matchedTask.status === "done" ? "done" : "todo";

    steps[1] = { ...steps[1], status: "done" };
    steps[2] = { ...steps[2], status: "running" };
    emitSteps(steps, ctx.onStepUpdate);

    const { error } = await ctx.supabase
      .from("tasks")
      .update({ status: nextStatus })
      .eq("id", matchedTask.id);

    if (error) {
      steps[2] = { ...steps[2], status: "error", detail: "Gagal menyimpan" };
      return {
        ok: false,
        reply: "Status tugas belum berhasil diperbarui. Coba centang langsung di Peta Persiapan.",
        steps,
        targetLink: { label: "Buka Peta", href: `/peta/${targetApp.posting_id}` },
      };
    }

    await Promise.all([
      ctx.queryClient.invalidateQueries({ queryKey: ["plan"] }),
      ctx.queryClient.invalidateQueries({ queryKey: ["tasks"] }),
    ]);
    const dest = `/peta/${targetApp.posting_id}`;
    if (!ctx.pathname.startsWith(dest)) ctx.navigate(dest);
    ctx.refresh();
    steps[2] = { ...steps[2], status: "done" };
    emitSteps(steps, ctx.onStepUpdate);

    return {
      ok: true,
      reply: `Tugas "${matchedTask.title}" di peta "${targetApp.title}" ditandai ${nextStatus === "done" ? "Selesai" : "Belum selesai"}.`,
      chips: [nextStatus === "done" ? `Selesai: ${matchedTask.title}` : `Belum selesai: ${matchedTask.title}`],
      steps,
      navigatedTo: dest,
      targetLink: { label: "Lihat Peta Persiapan", href: dest },
      undo: {
        kind: "task_status",
        taskId: matchedTask.id,
        beforeStatus,
        title: matchedTask.title,
      },
    };
  }

  // 13. Start practice (Level 1 Navigate)
  if (parsed.intent === "start_practice") {
    const query = typeof parsed.slots.posting_query === "string" ? parsed.slots.posting_query : undefined;
    const steps: ExecutedStep[] = [
      { id: "understand", label: "Menyiapkan skenario Ruang Latihan", status: "done" },
      { id: "navigate", label: "Membuka Ruang Latihan", status: "running" },
    ];
    emitSteps(steps, ctx.onStepUpdate);

    let dest = "/latihan";
    let matchedTitle: string | null = null;
    const routePostingId = currentPostingIdFromPath(ctx.pathname);

    if (query) {
      const { data } = await ctx.supabase
        .from("postings")
        .select("id, title, company")
        .eq("user_id", session.userId)
        .eq("archived", false)
        .order("confirmed_at", { ascending: false })
        .limit(15);
      const found = matchByQuery(data ?? [], query);
      if (found) {
        dest = `/latihan?posting=${encodeURIComponent(found.id)}`;
        matchedTitle = found.title;
      }
    } else if (routePostingId) {
      dest = `/latihan?posting=${encodeURIComponent(routePostingId)}`;
    }

    ctx.navigate(dest);
    steps[1] = { ...steps[1], status: "done" };
    emitSteps(steps, ctx.onStepUpdate);

    return {
      ok: true,
      reply: matchedTitle
        ? `Ruang Latihan siap dibuka dengan konteks posisi "${matchedTitle}". Audio tidak pernah disimpan.`
        : "Aku sudah membukakan Ruang Latihan untukmu. Pilih situasi dan gaya penguji lalu mulai kapan saja.",
      chips: [matchedTitle ? `Posisi: ${matchedTitle}` : "Ruang Latihan"],
      steps,
      navigatedTo: dest,
      targetLink: { label: "Buka Ruang Latihan", href: dest },
    };
  }

  // 14. Career consultation (local bridge until F6 SSE streaming connects)
  if (parsed.intent === "career_consult") {
    return {
      ok: true,
      reply:
        "Pertanyaan konsultasi magang dan karirmu sudah kuterima. Kamu bisa mulai dengan melengkapi profil di /akun, membedah syarat lowongan incaran di /beranda, atau berlatih wawancara di /latihan.",
      steps: [
        { id: "understand", label: "Memahami pertanyaan konsultasi magang", status: "done" },
        { id: "answer", label: "Menyiapkan saran awal persiapan magang", status: "done" },
      ],
      targetLink: { label: "Buka Beranda", href: "/beranda" },
    };
  }

  return {
    ok: false,
    reply: OUT_OF_SCOPE_REPLY,
    steps: baseSteps.map((s) => ({ ...s, status: "done" as StepStatus })),
  };
}

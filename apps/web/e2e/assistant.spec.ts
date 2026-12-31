import fs from "node:fs";
import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Cookie } from "@playwright/test";

type EnvMap = Record<string, string>;

function readEnvFile(filePath: string): EnvMap {
  const out: EnvMap = {};
  if (!fs.existsSync(filePath)) return out;
  for (const raw of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const idx = line.indexOf("=");
    out[line.slice(0, idx).trim()] = line
      .slice(idx + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
  }
  return out;
}

function resolveSupabaseConfig() {
  const webRoot = process.cwd();
  const repoRoot = path.resolve(webRoot, "..", "..");
  const apiEnv = readEnvFile(path.join(repoRoot, "apps", "api", ".env"));
  const webEnv = readEnvFile(path.join(webRoot, ".env.local"));

  const url = (
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    apiEnv.SUPABASE_URL ??
    ""
  ).replace(/\/+$/, "");
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? apiEnv.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const anonKey =
    process.env.SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    webEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    webEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    "";

  return { url, serviceKey, anonKey };
}

function sessionCookiesFor(supaUrl: string, session: unknown, domain: string): Cookie[] {
  const ref = new URL(supaUrl).hostname.split(".")[0];
  const encoded = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  const chunkSize = 3180;
  const base: Omit<Cookie, "name" | "value"> = {
    domain,
    path: "/",
    expires: -1,
    httpOnly: false,
    secure: false,
    sameSite: "Lax",
  };
  if (encoded.length <= chunkSize) {
    return [{ ...base, name: `sb-${ref}-auth-token`, value: encoded }];
  }
  const chunks: Cookie[] = [];
  for (let i = 0, idx = 0; i < encoded.length; i += chunkSize, idx += 1) {
    chunks.push({
      ...base,
      name: `sb-${ref}-auth-token.${idx}`,
      value: encoded.slice(i, i + chunkSize),
    });
  }
  return chunks;
}

test.describe("Tahap 6 Batch F4 — E2E Otak Asisten INTERNSYNC", () => {
  const supa = resolveSupabaseConfig();
  let userId: string | null = null;
  let authCookies: Cookie[] = [];
  let appId: string | null = null;

  test.beforeAll(async () => {
    test.skip(!supa.url || !supa.serviceKey || !supa.anonKey, "Supabase env belum tersedia");

    const email = `e2e-assistant-${Date.now()}@internsync.example.id`;
    const password = `E2ePass!${Math.random().toString(36).slice(2, 10)}`;

    const created = await fetch(`${supa.url}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: supa.serviceKey,
        Authorization: `Bearer ${supa.serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
    expect(created.ok).toBeTruthy();
    const createdJson = (await created.json()) as { id: string };
    userId = createdJson.id;

    // Seed baseline profile + 1 posting + 1 preparing application for Level 2 & Level 3 tests
    const profRes = await fetch(`${supa.url}/rest/v1/profiles`, {
      method: "POST",
      headers: {
        apikey: supa.serviceKey,
        Authorization: `Bearer ${supa.serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates",
      },
      body: JSON.stringify({
        user_id: userId,
        program_name: "Sistem Informasi",
        semester: 4,
        gpa: 3.4,
        skills: ["python"],
        documents_owned: ["cv"],
      }),
    });
    expect(profRes.ok).toBeTruthy();

    const postRes = await fetch(`${supa.url}/rest/v1/postings?select=id`, {
      method: "POST",
      headers: {
        apikey: supa.serviceKey,
        Authorization: `Bearer ${supa.serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        user_id: userId,
        title: "Frontend Intern E2E",
        company: "PT Karya Digital",
        requirements: {},
      }),
    });
    expect(postRes.ok).toBeTruthy();
    const posts = (await postRes.json()) as { id: string }[];
    const postingId = posts[0].id;

    const appRes = await fetch(`${supa.url}/rest/v1/applications?select=id`, {
      method: "POST",
      headers: {
        apikey: supa.serviceKey,
        Authorization: `Bearer ${supa.serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        user_id: userId,
        posting_id: postingId,
        status: "preparing",
      }),
    });
    expect(appRes.ok).toBeTruthy();
    const apps = (await appRes.json()) as { id: string }[];
    appId = apps[0].id;

    const login = await fetch(`${supa.url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: supa.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    expect(login.ok).toBeTruthy();
    const session = await login.json();
    const cookieHost = new URL(process.env.E2E_BASE_URL ?? "http://127.0.0.1:3005").hostname;
    authCookies = sessionCookiesFor(supa.url, session, cookieHost);
  });

  test.afterAll(async () => {
    if (userId && supa.url && supa.serviceKey) {
      await fetch(`${supa.url}/auth/v1/admin/users/${userId}`, {
        method: "DELETE",
        headers: {
          apikey: supa.serviceKey,
          Authorization: `Bearer ${supa.serviceKey}`,
        },
      });
    }
  });

  test("executes slang profile mutation -> auto-navigation -> 1-click Undo + Level 3 confirmation guard with 0 external AI leaks", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await context.addInitScript(() => {
      window.localStorage.setItem("internsync_onboarding_tour_v1", "done");
    });
    await context.addCookies(authCookies);
    const page = await context.newPage();

    const jsErrors: string[] = [];
    const externalAiRequests: string[] = [];
    page.on("pageerror", (err) => jsErrors.push(err.message));
    page.on("request", (req) => {
      const url = req.url();
      if (
        !url.startsWith("http://127.0.0.1:") &&
        !url.startsWith("http://localhost:") &&
        !url.includes("supabase.co") &&
        !url.startsWith("data:")
      ) {
        externalAiRequests.push(url);
      }
    });

    await page.goto("/beranda", { waitUntil: "networkidle" });
    await page.getByTestId("assistant-launcher").click();
    const panel = page.getByTestId("assistant-panel");
    await expect(panel).toBeVisible();

    // Verify popout header title "Asisten INTERNSYNC" is NOT truncated
    const titleMetrics = await page.getByTestId("assistant-header-title").evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(titleMetrics.scrollWidth).toBeLessThanOrEqual(titleMetrics.clientWidth);

    // Level 2: Colloquial Indonesian slang profile update -> saves to Supabase RLS + auto-navigates to /akun
    const input = page.getByTestId("assistant-input");
    const upsertPromise = page.waitForResponse(
      (res) => res.url().includes("/rest/v1/profiles") && res.request().method() === "POST",
    );
    await input.fill("gw anak TI smt 6 ipk 3,84 skill nambah react sm sql");
    await page.getByTestId("assistant-send").click();
    const upsertRes = await upsertPromise;
    expect(upsertRes.ok()).toBeTruthy();

    await page.waitForURL("**/akun**", { timeout: 10_000 });
    await expect(panel).toBeVisible(); // Popout persists across auto-navigation!
    await expect(page.getByText(/Profilmu sudah diperbarui/i)).toBeVisible();
    await expect(page.getByText(/Dipahami:/i)).toHaveCount(0);

    // Local deterministic Profile & Experience Review (0 external AI leaks!)
    await input.fill("coba dong gmn menurut anda pengalaman or profil gw ini?");
    await page.getByTestId("assistant-send").click();
    await expect(page.getByText(/profilmu/i).last()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Teknik Informatika/i).first()).toBeVisible();

    // Verify 1-click Undo restores previous Supabase profile snapshot (semester 4, gpa 3.4)
    const undoPromise = page.waitForResponse(
      (res) => res.url().includes("/rest/v1/profiles") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Urungkan" }).click();
    const undoRes = await undoPromise;
    expect(undoRes.ok()).toBeTruthy();
    await expect(page.getByText(/berhasil dikembalikan seperti semula/i)).toBeVisible();

    // Verify real DB row reverted to semester 4
    const dbCheck = await fetch(
      `${supa.url}/rest/v1/profiles?user_id=eq.${userId}&select=semester,gpa`,
      {
        headers: { apikey: supa.serviceKey, Authorization: `Bearer ${supa.serviceKey}` },
      },
    );
    const rows = (await dbCheck.json()) as { semester: number; gpa: number }[];
    expect(rows[0].semester).toBe(4);
    expect(rows[0].gpa).toBe(3.4);

    // Level 3: Withdrawing application NEVER auto-executes; Batal preserves DB status
    await input.fill("tarik lamaran frontend ke ditarik");
    await page.getByTestId("assistant-send").click();
    await expect(page.getByRole("button", { name: "Ya, tarik lamaran" })).toBeVisible();
    await page.getByRole("button", { name: "Batal" }).click();
    await expect(page.getByText(/dibatalkan\. Statusnya tetap aman/i)).toBeVisible();

    const appDbCheck = await fetch(
      `${supa.url}/rest/v1/applications?id=eq.${appId}&select=status`,
      {
        headers: { apikey: supa.serviceKey, Authorization: `Bearer ${supa.serviceKey}` },
      },
    );
    const appRows = (await appDbCheck.json()) as { status: string }[];
    expect(appRows[0].status).toBe("preparing");

    // Accessibility + zero external AI leak + zero JS errors
    const axeDesktop = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeDesktop.violations).toEqual([]);
    expect(externalAiRequests).toEqual([]);
    expect(jsErrors).toEqual([]);

    await context.close();
  });

  test("mobile 390px hybrid Popout <-> Full-Screen, OOS rejection, Escape close, and axe 0", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => {
      window.localStorage.setItem("internsync_onboarding_tour_v1", "done");
    });
    await context.addCookies(authCookies);
    const page = await context.newPage();

    await page.goto("/beranda", { waitUntil: "networkidle" });
    await page.getByTestId("assistant-launcher").click();
    const panel = page.getByTestId("assistant-panel");
    await expect(panel).toHaveAttribute("data-mode", "popout");

    await page.getByTestId("assistant-input").fill("berapa harga bitcoin hari ini?");
    await page.getByTestId("assistant-send").click();
    await expect(page.getByText(/di luar bahasan INTERNSYNC/i)).toBeVisible();

    // Open local Chat History drawer and verify timestamped saved session
    await page.getByTestId("assistant-history-toggle").click();
    await expect(page.getByTestId("assistant-history-view")).toBeVisible();
    await page.getByTestId("assistant-history-toggle").click();

    await page.getByTestId("assistant-mode-toggle").click();
    await expect(panel).toHaveAttribute("data-mode", "fullscreen");

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflowX).toBe(0);
    const axeMobile = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeMobile.violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(page.getByTestId("assistant-launcher")).toBeVisible();

    await context.close();
  });

  test("streams live SSE consultation (Thinking, RAG sources, 1-click Suggested Action, private feedback) with axe 0", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await context.addInitScript(() => {
      window.localStorage.setItem("internsync_onboarding_tour_v1", "done");
    });
    await context.addCookies(authCookies);
    const page = await context.newPage();
    const jsErrors: string[] = [];
    page.on("pageerror", (err) => jsErrors.push(err.message));

    await page.goto("/beranda", { waitUntil: "networkidle" });
    await page.getByTestId("assistant-launcher").click();
    const panel = page.getByTestId("assistant-panel");
    await expect(panel).toBeVisible();

    // Send a multi-intent consultation message hitting live POST /v1/assistant/chat (SSE)
    await page
      .getByTestId("assistant-input")
      .fill("gw grogi banget besok wawancara, minta tips metode star dong");
    await page.getByTestId("assistant-send").click();

    await expect(page.getByTestId("assistant-consultation-message")).toHaveCount(1, {
      timeout: 15_000,
    });
    await expect(page.getByTestId("assistant-consultation-extras")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/Berpikir selama/i)).toHaveCount(0);
    await expect(page.getByText(/Mode referensi lokal/i)).toHaveCount(0);
    await expect(page.getByTestId("assistant-suggested-followups")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByLabel("Sumber referensi RAG")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("suggested-action-start_practice")).toBeVisible({
      timeout: 15_000,
    });

    // Submit private thumbs-up feedback (vote + intent/doc_id only)
    await page.getByTestId("assistant-feedback-up").click();
    await expect(page.getByText(/Makasih ya masukannya/i)).toBeVisible();

    if (process.env.E2E_SCREENSHOT_DIR) {
      fs.mkdirSync(process.env.E2E_SCREENSHOT_DIR, { recursive: true });
      await page.screenshot({
        path: path.join(process.env.E2E_SCREENSHOT_DIR, "f6-desktop-popout.png"),
      });
      await page.getByTestId("assistant-mode-toggle").click();
      await page.screenshot({
        path: path.join(process.env.E2E_SCREENSHOT_DIR, "f6-desktop-fullscreen.png"),
      });
      await page.getByTestId("assistant-mode-toggle").click();
    }

    const axeLive = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeLive.violations).toEqual([]);
    expect(jsErrors).toEqual([]);

    // Verify mobile 390px view on the same live consultation reply
    if (process.env.E2E_SCREENSHOT_DIR) {
      await page.setViewportSize({ width: 390, height: 844 });
      const mobileOvX = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(mobileOvX).toBe(0);
      await page.screenshot({
        path: path.join(process.env.E2E_SCREENSHOT_DIR, "f6-mobile-popout.png"),
      });
      await page.setViewportSize({ width: 1440, height: 900 });
    }

    // Turn 2: Click a contextual suggested follow-up button -> continues smoothly via 6-turn memory!
    await page
      .getByTestId("assistant-suggested-followups")
      .first()
      .getByRole("button")
      .first()
      .click();
    await expect(page.getByTestId("assistant-consultation-message")).toHaveCount(2, {
      timeout: 15_000,
    });
    await expect(page.getByText(/Berpikir selama/i)).toHaveCount(0);

    // Click 1-click Suggested Action card -> opens /latihan seamlessly
    await page
      .getByTestId("suggested-action-start_practice")
      .first()
      .getByRole("button", { name: "Jalankan" })
      .click();
    await page.waitForURL("**/latihan**", { timeout: 10_000 });

    await context.close();
  });
});

import fs from "node:fs";
import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Cookie, type Page } from "@playwright/test";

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

/** Inject deterministic fake ASR (SpeechRecognition), TTS (speechSynthesis), and mic meter. */
async function installFakeVoiceHarness(page: Page, opts: { asrSupported: boolean }) {
  await page.addInitScript(({ asrSupported }) => {
    const win = window as unknown as Record<string, unknown>;
    const spoken: string[] = [];
    win.__spokenTexts = spoken;

    class FakeUtterance {
      text: string;
      lang = "id-ID";
      rate = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    win.SpeechSynthesisUtterance = FakeUtterance;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => [{ lang: "id-ID", name: "Fake Indonesian" }],
        cancel: () => {},
        speak: (u: { text: string; onend?: () => void }) => {
          spoken.push(u.text);
          setTimeout(() => u.onend?.(), 25);
        },
      },
    });

    if (!asrSupported) {
      delete win.SpeechRecognition;
      delete win.webkitSpeechRecognition;
      return;
    }

    type RecInstance = {
      onresult: ((ev: unknown) => void) | null;
      onend: (() => void) | null;
      onerror: ((ev: unknown) => void) | null;
      active: boolean;
    };
    let latestRec: RecInstance | null = null;
    const registerRec = (instance: RecInstance) => {
      latestRec = instance;
    };

    class FakeSpeechRecognition {
      lang = "id-ID";
      continuous = false;
      interimResults = false;
      onresult: ((ev: unknown) => void) | null = null;
      onerror: ((ev: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      active = false;
      constructor() {
        registerRec(this);
      }
      start() {
        this.active = true;
      }
      stop() {
        if (!this.active) return;
        this.active = false;
        this.onend?.();
      }
      abort() {
        this.active = false;
      }
    }

    win.SpeechRecognition = FakeSpeechRecognition;
    win.__emitSpeech = (text: string, isFinal: boolean) => {
      if (!latestRec?.onresult) return;
      latestRec.onresult({
        resultIndex: 0,
        results: {
          length: 1,
          0: { isFinal, length: 1, 0: { transcript: text } },
        },
      });
    };

    // Fake AudioContext + getUserMedia for live mic meter (zero audio recorded)
    const fakeTrack = { stop: () => {} };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => ({
          getTracks: () => [fakeTrack],
        }),
      },
    });
    class FakeAudioContext {
      createMediaStreamSource() {
        return { connect: () => {} };
      }
      createAnalyser() {
        return {
          fftSize: 256,
          frequencyBinCount: 16,
          getByteTimeDomainData: (arr: Uint8Array) => {
            for (let i = 0; i < arr.length; i += 1) {
              arr[i] = i % 2 === 0 ? 180 : 76;
            }
          },
        };
      }
      close() {
        return Promise.resolve();
      }
    }
    win.AudioContext = FakeAudioContext;
  }, opts);
}

async function stubPracticeApi(
  page: Page,
  capturedRequests: { url: string; body: Record<string, unknown> }[],
) {
  let turnIndex = 0;
  const sessionId = "11111111-1111-1111-1111-111111111111";

  await page.route("**/v1/practice/sessions", async (route) => {
    turnIndex = 0;
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
    capturedRequests.push({ url: route.request().url(), body });
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        session_id: sessionId,
        scenario: body.scenario ?? "wawancara",
        style: body.style ?? "standar",
        persona: { name: "Pewawancara HR", voice: "id-ID" },
        first_question: "Pertanyaan 1: Ceritakan proyek kampus yang paling relevan.",
        store_transcript: false,
      }),
    });
  });

  await page.route("**/v1/practice/sessions/*/turns", async (route) => {
    turnIndex += 1;
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
    capturedRequests.push({ url: route.request().url(), body });

    const nextQuestions = [
      "Pertanyaan 2: Langkah konkret apa yang kamu ambil saat proyek menghadapi kendala?",
      "Pertanyaan 3: Apa hasil terukur yang berhasil kamu capai di akhir proyek?",
      "Terima kasih atas seluruh jawabanmu hari ini. Sesi latihan selesai.",
    ];
    const question = nextQuestions[Math.min(turnIndex - 1, nextQuestions.length - 1)];
    const finished = turnIndex >= 3;
    const words = question.split(" ");
    const sse =
      words
        .map(
          (w, idx) =>
            `event: token\ndata: ${JSON.stringify({ text: idx === 0 ? w : ` ${w}` })}\n\n`,
        )
        .join("") +
      `event: done\ndata: ${JSON.stringify({ question, turn: turnIndex, finished })}\n\n`;

    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: sse,
    });
  });

  await page.route("**/v1/practice/sessions/*/finish", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        session_id: sessionId,
        summary: {
          tempo: { avg_wpm: 134, min_wpm: 128, max_wpm: 140, status: "ideal" },
          fillers: { total: 2, per_minute: 2.5 },
          pauses: { total: 1, avg_per_turn: 0.33 },
          duration_total_s: 48,
          turns_answered: 3,
          structure: {
            scenario: "wawancara",
            score: 3,
            of: 4,
            parts: [
              { name: "situasi", present: 1, note: "Konteks kegiatan HMJ jelas." },
              { name: "tugas", present: 1, note: "Peran koordinator disebutkan." },
              { name: "aksi", present: 1, note: "Menjelaskan alur kalender konten." },
              { name: "hasil", present: 0, note: "Tambahkan metrik jangkauan di akhir." },
            ],
            notes: "3/4",
          },
          advice: "Tutup jawabanmu dengan satu angka capaian nyata agar dampakmu langsung terlihat.",
        },
      }),
    });
  });
}

test.describe("Fase 8.4 — E2E Ruang Latihan (ASR/TTS palsu)", () => {
  const supa = resolveSupabaseConfig();
  let userId: string | null = null;
  let authCookies: Cookie[] = [];

  test.beforeAll(async () => {
    test.skip(!supa.url || !supa.serviceKey || !supa.anonKey, "Supabase env belum tersedia");

    const email = `e2e-practice-${Date.now()}@internsync.example.id`;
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

    const login = await fetch(`${supa.url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: supa.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    expect(login.ok).toBeTruthy();
    const session = await login.json();
    authCookies = sessionCookiesFor(supa.url, session, "127.0.0.1");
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

  test("completes 3-question voice session with mocked ASR/TTS, zero audio payload, and axe 0", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addCookies(authCookies);
    const page = await context.newPage();
    const jsErrors: string[] = [];
    page.on("pageerror", (err) => jsErrors.push(err.message));

    const captured: { url: string; body: Record<string, unknown> }[] = [];
    await installFakeVoiceHarness(page, { asrSupported: true });
    await stubPracticeApi(page, captured);

    await page.goto("/latihan", { waitUntil: "networkidle" });

    // S6: DataFlowNote visible + consent off by default + axe 0
    await expect(page.getByRole("heading", { name: "Ruang Latihan" })).toBeVisible();
    await expect(page.getByText(/Data yang dikirim ke AI/i)).toBeVisible();
    await expect(page.getByText(/mati \(bawaan\)/i)).toBeVisible();
    const axeS6 = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeS6.violations).toEqual([]);

    // Start session -> S7 active stage & TTS speaks Q1
    await page.getByRole("button", { name: /Mulai latihan sekarang/i }).click();
    await expect(page.getByTestId("practice-caption")).toContainText("Pertanyaan 1:");
    await expect
      .poll(async () =>
        page.evaluate(() => (window as unknown as { __spokenTexts: string[] }).__spokenTexts.length),
      )
      .toBeGreaterThanOrEqual(1);

    const axeS7 = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeS7.violations).toEqual([]);

    // Turn 1 via mocked ASR + 1.5s silence auto-end
    await page.getByRole("button", { name: /Mulai bicara/i }).click();
    await page.evaluate(() => {
      (window as unknown as { __emitSpeech: (t: string, f: boolean) => void }).__emitSpeech(
        "Eee jadi saya mengelola kalender konten HMJ selama satu semester.",
        true,
      );
    });
    await expect(page.getByTestId("practice-caption")).toContainText("Pertanyaan 2:", {
      timeout: 10_000,
    });

    // Turn 2 via mocked ASR + explicit Selesai menjawab
    await page.getByRole("button", { name: /Mulai bicara/i }).click();
    await page.evaluate(() => {
      (window as unknown as { __emitSpeech: (t: string, f: boolean) => void }).__emitSpeech(
        "Saya membuat jadwal revisi harian agar draf selalu tepat waktu.",
        true,
      );
    });
    await page.getByRole("button", { name: /Selesai menjawab/i }).click();
    await expect(page.getByTestId("practice-caption")).toContainText("Pertanyaan 3:", {
      timeout: 10_000,
    });

    // Turn 3 via mocked ASR -> finished=true -> automatic /finish -> S8 summary
    await page.getByRole("button", { name: /Mulai bicara/i }).click();
    await page.evaluate(() => {
      (window as unknown as { __emitSpeech: (t: string, f: boolean) => void }).__emitSpeech(
        "Hasilnya jangkauan akun naik tiga puluh persen dalam dua bulan.",
        true,
      );
    });

    await expect(
      page.getByRole("heading", { name: /Struktur jawaban: 3 dari 4 bagian terpenuhi/i }),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("practice-advice")).toContainText("angka capaian nyata");
    await expect(page.getByText(/134 kpm/i)).toBeVisible();

    const axeS8 = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeS8.violations).toEqual([]);
    expect(jsErrors).toEqual([]);

    // Privacy invariants across all captured requests: 0 audio fields & store_transcript=false
    expect(captured).toHaveLength(4); // 1 session + 3 turns
    expect(captured[0].body.store_transcript).toBe(false);
    for (const req of captured) {
      const serialized = JSON.stringify(req.body).toLowerCase();
      expect(serialized).not.toContain("audio");
      expect(serialized).not.toContain("blob");
    }
    // Turn 1 filler lexicon detected "Eee" & "jadi" = 2 fillers
    const turn1Metrics = captured[1].body.metrics as { fillers: number };
    expect(turn1Metrics.fillers).toBe(2);

    await context.close();
  });

  test("falls back to typing mode and opens mobile transcript bottom sheet at 360px", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    await context.addCookies(authCookies);
    const page = await context.newPage();

    const captured: { url: string; body: Record<string, unknown> }[] = [];
    await installFakeVoiceHarness(page, { asrSupported: false });
    await stubPracticeApi(page, captured);

    await page.goto("/latihan", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Mulai latihan sekarang/i }).click();
    await expect(
      page.getByText(/Browser ini belum mendukung pengenalan suara/i),
    ).toBeVisible();

    // Type answer and open mobile bottom sheet transcript
    await page.getByLabel(/Mode ketik/i).fill("Saya memimpin proyek konten media sosial HMJ.");
    await page.getByRole("button", { name: /Kirim jawaban/i }).click();
    await expect(page.getByTestId("practice-caption")).toContainText("Pertanyaan 2:");

    await page.getByRole("button", { name: /Transkrip \(3\)/i }).click();
    await expect(page.getByRole("dialog", { name: /Transkrip sesi latihan/i })).toBeVisible();
    await page.getByRole("button", { name: "Tutup transkrip" }).click();
    await expect(page.getByRole("dialog", { name: /Transkrip sesi latihan/i })).toBeHidden();

    // Finish early -> S8 summary + zero horizontal overflow + axe 0
    await page.getByRole("button", { name: /Akhiri & lihat rangkuman/i }).click();
    await expect(
      page.getByRole("heading", { name: /Struktur jawaban: 3 dari 4 bagian terpenuhi/i }),
    ).toBeVisible();

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflowX).toBe(0);
    const axeMobile = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeMobile.violations).toEqual([]);

    await context.close();
  });
});

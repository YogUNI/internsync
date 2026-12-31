import { afterEach, describe, expect, it, vi } from "vitest";

import { streamAssistantChat } from "./assistant";

function makeSseResponse(blocks: string[]): Response {
  const payload = blocks.join("\n\n") + "\n\n";
  return new Response(payload, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("streamAssistantChat SSE client (MAT-24)", () => {
  it("parses thinking, sources, token, suggested_actions, and done events and caps history to 6 turns", async () => {
    const sse = makeSseResponse([
      'event: thinking\ndata: {"stage":"normalize","label":"Memahami gaya bahasa pesanmu..."}',
      'event: sources\ndata: {"items":[{"chunk_id":"02#cv","doc_id":"02_cv_dan_portofolio","doc_title":"Panduan CV","section_title":"Struktur CV ATS","score":4.2}]}',
      'event: token\ndata: {"text":"Mulai dari "}',
      'event: token\ndata: {"text":"**CV ATS 1 halaman**."}',
      'event: suggested_actions\ndata: {"actions":[{"intent":"start_practice","label":"Coba Ruang Latihan","description":"Simulasi wawancara","slots":{"scenario":"wawancara"},"safety_level":"read_navigate","target_route":"/latihan"}]}',
      'event: done\ndata: {"intent":"career_consult","confidence":0.91,"router":"tier_a","used_llm":true,"fallback_mode":null,"prompt_injection_blocked":false,"sources":[{"chunk_id":"02#cv","doc_id":"02_cv_dan_portofolio","doc_title":"Panduan CV","section_title":"Struktur CV ATS","score":4.2}],"suggested_actions":[{"intent":"start_practice","label":"Coba Ruang Latihan","description":"Simulasi wawancara","slots":{"scenario":"wawancara"},"safety_level":"read_navigate","target_route":"/latihan"}],"suggested_followups":["  Contoh nulis poin proyek pakai rumus XYZ di CV  ","",123,"Cara bikin portofolio kuat meski belum ada klien","Extra ketiga"],"latency_ms":42.5}',
    ]);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(sse);
    const thinking: string[] = [];
    const tokens: string[] = [];
    const sources: string[] = [];
    const actions: string[] = [];

    const history = Array.from({ length: 8 }, (_, idx) => ({
      role: (idx % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: `pesan ${idx}`,
    }));

    const done = await streamAssistantChat(
      { message: "tips cv ats", history, active_route: "/beranda" },
      "tok-123",
      {
        onThinking: (e) => thinking.push(e.stage),
        onSources: (items) => sources.push(...items.map((i) => i.doc_id)),
        onToken: (t) => tokens.push(t),
        onSuggestedActions: (list) => actions.push(...list.map((a) => a.intent)),
      },
    );

    expect(thinking).toEqual(["normalize"]);
    expect(sources).toEqual(["02_cv_dan_portofolio"]);
    expect(tokens.join("")).toBe("Mulai dari **CV ATS 1 halaman**.");
    expect(actions).toEqual(["start_practice"]);
    expect(done.used_llm).toBe(true);
    expect(done.suggested_followups).toEqual([
      "Contoh nulis poin proyek pakai rumus XYZ di CV",
      "Cara bikin portofolio kuat meski belum ada klien",
    ]);

    const [, init] = fetchSpy.mock.calls[0];
    const parsedBody = JSON.parse(String(init?.body)) as { history: unknown[] };
    expect(parsedBody.history).toHaveLength(6);
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer tok-123");
  });

  it("defaults suggested_followups to empty array when legacy server omits the field", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      makeSseResponse([
        'event: token\ndata: {"text":"Halo!"}',
        'event: done\ndata: {"intent":"career_consult","confidence":0.85,"router":"tier_a","used_llm":true,"fallback_mode":null,"prompt_injection_blocked":false,"sources":[],"suggested_actions":[],"latency_ms":12}',
      ]),
    );

    const done = await streamAssistantChat({ message: "halo" });
    expect(done.suggested_followups).toEqual([]);
  });

  it("throws ApiProblem when the SSE stream ends without a done event", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      makeSseResponse(['event: token\ndata: {"text":"terputus"}']),
    );
    await expect(
      streamAssistantChat({ message: "tips magang" }),
    ).rejects.toMatchObject({ status: 502, code: "internal_error" });
  });
});

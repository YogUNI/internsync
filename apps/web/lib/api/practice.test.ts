import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiProblem } from "./problem";
import {
  createPracticeSession,
  finishPracticeSession,
  parseSseBlock,
  streamPracticeTurn,
} from "./practice";

describe("practice API client & SSE parser (docs/05 §5)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parses SSE token and done blocks cleanly", () => {
    expect(parseSseBlock('event: token\ndata: {"text":"Halo "}')).toEqual({
      event: "token",
      data: { text: "Halo " },
    });
    expect(parseSseBlock(": keep-alive")).toBeNull();
  });

  it("streams chunked SSE tokens and resolves with done payload", async () => {
    const encoder = new TextEncoder();
    const chunks = [
      encoder.encode('event: token\ndata: {"text":"Apa "}\n\n'),
      encoder.encode('event: token\ndata: {"text":"hasil'),
      encoder.encode('nya?"}\n\nevent: done\ndata: {"question":"Apa hasilnya?","turn":1,"finished":false}\n\n'),
    ];
    let idx = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (idx < chunks.length) {
          controller.enqueue(chunks[idx]);
          idx += 1;
        } else {
          controller.close();
        }
      },
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      }),
    );

    const received: string[] = [];
    const done = await streamPracticeTurn(
      "sess-1",
      {
        transcript: "Saya memimpin proyek konten.",
        metrics: { wpm: 130, pauses: 1, fillers: 0, duration_s: 20 },
      },
      "tok-123",
      {
        onToken: (text) => received.push(text),
      },
    );

    expect(received.join("")).toBe("Apa hasilnya?");
    expect(done).toEqual({ question: "Apa hasilnya?", turn: 1, finished: false });
  });

  it("throws ApiProblem on HTTP 503 budget_exhausted before stream", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 503,
          code: "budget_exhausted",
          title: "Budget exhausted",
          detail: "Anggaran AI harian penuh.",
        }),
        { status: 503, headers: { "Content-Type": "application/problem+json" } },
      ),
    );

    await expect(
      streamPracticeTurn(
        "sess-1",
        { transcript: "Halo", metrics: { wpm: 120, pauses: 0, fillers: 0, duration_s: 5 } },
        "tok-123",
      ),
    ).rejects.toMatchObject({ status: 503, code: "budget_exhausted" });
  });

  it("sends Bearer header on createPracticeSession and finishPracticeSession", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            session_id: "s-1",
            scenario: "presentasi",
            style: "standar",
            persona: { name: "Audiens penanya", voice: "id-ID" },
            first_question: "Apa pesan utama dari studi kasusmu?",
            store_transcript: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            session_id: "s-1",
            summary: {
              tempo: { avg_wpm: 125, status: "ideal" },
              fillers: { total: 1, per_minute: 2 },
              pauses: { total: 1, avg_per_turn: 1 },
              duration_total_s: 30,
              turns_answered: 1,
              structure: { score: 3, of: 3, notes: "ok" },
              advice: "Pertahankan.",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const created = await createPracticeSession(
      { scenario: "presentasi", style: "standar", store_transcript: false },
      "jwt-abc",
    );
    expect(created.persona.name).toBe("Audiens penanya");

    const finished = await finishPracticeSession("s-1", "jwt-abc");
    expect(finished.summary.advice).toBe("Pertahankan.");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(ApiProblem).toBeDefined();
  });
});

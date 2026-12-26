/** Typed HTTP + SSE client for Practice Room endpoints (docs/05 §5, Fase 8.2). */

import { apiBaseUrl } from "./client";
import { ApiProblem, parseProblem } from "./problem";
import type { components } from "./schema";

export type CreatePracticeSessionRequest =
  components["schemas"]["CreatePracticeSessionRequest"];
export type CreatePracticeSessionOut =
  components["schemas"]["CreatePracticeSessionOut"];
export type PracticeTurnRequest = components["schemas"]["PracticeTurnRequest"];
export type PracticeTurnDoneEvent = {
  question: string;
  turn: number;
  finished: boolean;
};
export type FinishPracticeSessionOut =
  components["schemas"]["FinishPracticeSessionOut"];
export type PracticeSummary = components["schemas"]["PracticeSummary"];
export type PracticeScenario = NonNullable<CreatePracticeSessionRequest["scenario"]>;
export type PracticeStyle = NonNullable<CreatePracticeSessionRequest["style"]>;

export type ParsedSseEvent = {
  event: string;
  data: unknown;
};

/** Parse one complete SSE block (`event: ...\ndata: ...`). */
export function parseSseBlock(block: string): ParsedSseEvent | null {
  let eventName = "message";
  const dataLines: string[] = [];

  for (const rawLine of block.split(/\r?\n/)) {
    if (!rawLine || rawLine.startsWith(":")) continue;
    if (rawLine.startsWith("event:")) {
      eventName = rawLine.slice(6).trim();
    } else if (rawLine.startsWith("data:")) {
      dataLines.push(rawLine.slice(5).trim());
    }
  }

  if (dataLines.length === 0) return null;
  const rawData = dataLines.join("\n");
  try {
    return { event: eventName, data: JSON.parse(rawData) as unknown };
  } catch {
    return { event: eventName, data: rawData };
  }
}

export async function createPracticeSession(
  body: CreatePracticeSessionRequest,
  token: string,
  signal?: AbortSignal,
): Promise<CreatePracticeSessionOut> {
  const response = await fetch(`${apiBaseUrl()}/v1/practice/sessions`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    throw await parseProblem(response);
  }
  return (await response.json()) as CreatePracticeSessionOut;
}

export async function streamPracticeTurn(
  sessionId: string,
  body: PracticeTurnRequest,
  token: string,
  handlers?: {
    onToken?: (text: string) => void;
    onDone?: (payload: PracticeTurnDoneEvent) => void;
    signal?: AbortSignal;
  },
): Promise<PracticeTurnDoneEvent> {
  const response = await fetch(
    `${apiBaseUrl()}/v1/practice/sessions/${encodeURIComponent(sessionId)}/turns`,
    {
      method: "POST",
      headers: {
        Accept: "text/event-stream",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: handlers?.signal,
    },
  );
  if (!response.ok) {
    throw await parseProblem(response);
  }

  let donePayload: PracticeTurnDoneEvent | null = null;
  let accumulated = "";

  const handleBlock = (block: string) => {
    const parsed = parseSseBlock(block);
    if (!parsed || typeof parsed.data !== "object" || parsed.data === null) return;
    if (parsed.event === "token") {
      const text = (parsed.data as { text?: unknown }).text;
      if (typeof text === "string" && text.length > 0) {
        accumulated += text;
        handlers?.onToken?.(text);
      }
    } else if (parsed.event === "done") {
      const obj = parsed.data as Partial<PracticeTurnDoneEvent>;
      donePayload = {
        question: typeof obj.question === "string" ? obj.question : accumulated.trim(),
        turn: typeof obj.turn === "number" ? obj.turn : 1,
        finished: Boolean(obj.finished),
      };
      handlers?.onDone?.(donePayload);
    }
  };

  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        if (block.trim()) handleBlock(block);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) handleBlock(buffer);
  } else {
    const text = await response.text();
    for (const block of text.split(/\r?\n\r?\n/)) {
      if (block.trim()) handleBlock(block);
    }
  }

  if (!donePayload) {
    throw new ApiProblem({
      status: 502,
      code: "internal_error",
      title: "Incomplete stream",
      detail: "Aliran jawaban penguji terputus sebelum selesai.",
    });
  }
  return donePayload;
}

export async function finishPracticeSession(
  sessionId: string,
  token: string,
  signal?: AbortSignal,
): Promise<FinishPracticeSessionOut> {
  const response = await fetch(
    `${apiBaseUrl()}/v1/practice/sessions/${encodeURIComponent(sessionId)}/finish`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  );
  if (!response.ok) {
    throw await parseProblem(response);
  }
  return (await response.json()) as FinishPracticeSessionOut;
}

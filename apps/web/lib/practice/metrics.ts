/** Deterministic speech delivery metrics for Practice Room (docs/07 §5, docs/10 8.2). */

export type TurnMetricsPayload = {
  wpm: number;
  pauses: number;
  fillers: number;
  duration_s: number;
};

/** Indonesian filler lexicon from docs/07 §5 (multi-word phrases checked first). */
export const FILLER_LEXICON = [
  "apa ya",
  "eee",
  "emm",
  "ehm",
  "anu",
  "jadi",
  "nah",
  "gitu",
  "kayak",
] as const;

export const PAUSE_THRESHOLD_MS = 1200;

const MULTI_WORD_FILLERS = [/\bapa\s+ya\b/gi];
const SINGLE_WORD_FILLER_PATTERNS = [
  /^e{2,}$/i,
  /^e+m+$/i,
  /^e+h+m+$/i,
  /^anu$/i,
  /^jadi$/i,
  /^nah$/i,
  /^gitu$/i,
  /^kayak$/i,
];

function stripPunctuation(token: string): string {
  return token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

export function countWords(transcript: string): number {
  const trimmed = transcript.trim();
  if (!trimmed) return 0;
  return trimmed
    .split(/\s+/)
    .map(stripPunctuation)
    .filter((token) => token.length > 0).length;
}

export function countFillers(transcript: string): number {
  const trimmed = transcript.trim();
  if (!trimmed) return 0;

  let count = 0;
  let remaining = trimmed;
  for (const pattern of MULTI_WORD_FILLERS) {
    const matches = remaining.match(pattern);
    if (matches) {
      count += matches.length;
      remaining = remaining.replace(pattern, " ");
    }
  }

  const tokens = remaining
    .split(/\s+/)
    .map(stripPunctuation)
    .filter((token) => token.length > 0);

  for (const token of tokens) {
    if (SINGLE_WORD_FILLER_PATTERNS.some((re) => re.test(token))) {
      count += 1;
    }
  }
  return count;
}

export function countPauses(
  timestampsMs: readonly number[],
  thresholdMs: number = PAUSE_THRESHOLD_MS,
): number {
  if (timestampsMs.length < 2) return 0;
  let pauses = 0;
  for (let i = 1; i < timestampsMs.length; i += 1) {
    const gap = timestampsMs[i] - timestampsMs[i - 1];
    if (gap > thresholdMs) {
      pauses += 1;
    }
  }
  return pauses;
}

export function computeMetrics(
  transcript: string,
  timestampsMs: readonly number[],
  options?: { durationMs?: number; pauseThresholdMs?: number },
): TurnMetricsPayload {
  const words = countWords(transcript);
  const fillers = countFillers(transcript);
  const pauses = countPauses(timestampsMs, options?.pauseThresholdMs ?? PAUSE_THRESHOLD_MS);

  let durationMs = options?.durationMs ?? 0;
  if (durationMs <= 0 && timestampsMs.length >= 2) {
    durationMs = Math.max(0, timestampsMs[timestampsMs.length - 1] - timestampsMs[0]);
  }
  const duration_s = Math.round((durationMs / 1000) * 10) / 10;
  const wpm =
    words > 0 && duration_s > 0
      ? Math.round((words / (duration_s / 60)) * 10) / 10
      : 0;

  return { wpm, pauses, fillers, duration_s };
}

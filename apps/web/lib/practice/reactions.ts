/**
 * Deterministic adaptive character reactions for Practice Room (docs/07 §8, MAT-14).
 *
 * Rules are transparent, unit-tested delivery cues only — never interrupt the user
 * and never judge personality, intelligence, or eligibility.
 */

import type { PracticeScenario } from "@/lib/api/practice";
import { countWords, type TurnMetricsPayload } from "@/lib/practice/metrics";
import type { PracticePhase } from "@/lib/practice/session-machine";

export type ReactionKind =
  | "fast_tempo"
  | "long_pause"
  | "dense_jargon"
  | "missing_outcome";

export type ReactionExpression =
  | "raised_brow_tilt"
  | "patient_nod"
  | "curious_tilt"
  | "curious_brow";

export type AdaptiveReaction = {
  kind: ReactionKind;
  expression: ReactionExpression;
  label: string;
  cue: string | null;
  interrupt: false;
};

export const FAST_TEMPO_WPM = 170;
export const LONG_PAUSE_MS = 5000;
export const JARGON_MIN_HITS = 4;
export const OUTCOME_MIN_WORDS = 12;

const TECHNICAL_TERMS = new Set([
  "api",
  "rest",
  "restful",
  "graphql",
  "grpc",
  "sql",
  "nosql",
  "orm",
  "crud",
  "jwt",
  "oauth",
  "sso",
  "ci/cd",
  "cicd",
  "devops",
  "docker",
  "kubernetes",
  "k8s",
  "microservices",
  "microservice",
  "monolith",
  "serverless",
  "webhook",
  "middleware",
  "endpoint",
  "latency",
  "throughput",
  "caching",
  "redis",
  "sharding",
  "indexing",
  "refactoring",
  "refaktor",
  "polymorphism",
  "asynchronous",
  "async",
  "concurrency",
  "deadlock",
  "ssr",
  "csr",
  "hydration",
  "pipeline",
  "etl",
  "warehouse",
  "regression",
  "overfitting",
  "hyperparameter",
  "embedding",
  "transformer",
  "tokenizer",
  "seo",
  "sem",
  "ctr",
  "cpc",
  "cpm",
  "roas",
  "roi",
  "kpi",
  "okr",
  "crm",
  "erp",
  "hris",
  "sla",
  "gaap",
  "psak",
  "ebitda",
  "amortisasi",
  "depresiasi",
  "rekonsiliasi",
  "wireframe",
  "prototyping",
  "heuristic",
  "kerning",
]);

const PLAIN_EXPLANATION_PATTERNS = [
  /\bartinya\b/i,
  /\bmaksudnya\b/i,
  /\byaitu\b/i,
  /\bsingkatnya\b/i,
  /\bsederhananya\b/i,
  /\bsehingga\s+pengguna\b/i,
];

const OUTCOME_PATTERNS = [
  /\b\d+(?:[.,]\d+)?\s*(?:%|persen|kali|x|jam|menit|detik|hari|minggu|bulan|orang|user|pengguna|klien|peserta|pengunjung|views|klik|order|transaksi|rupiah|ribu|juta|miliar)\b/i,
  /\b(?:hasilnya|dampaknya|capaiannya|outputnya|akhirnya)\b/i,
  /\b(?:berhasil|meningkat|meningkatkan|naik|menaikkan|turun|menurunkan|mengurangi|menghemat|mempercepat|tercapai|terselesaikan|diadopsi|diluncurkan|dipakai\s+oleh|juara|terpilih|lolos)\b/i,
  /\bselesai\s+tepat\s+waktu\b/i,
];

function normalizeToken(raw: string): string {
  return raw.replace(/^[^\p{L}\p{N}/-]+|[^\p{L}\p{N}/-]+$/gu, "").toLowerCase();
}

/** Count distinct technical jargon tokens in a transcript. */
export function countTechnicalTerms(transcript: string): number {
  const trimmed = transcript.trim();
  if (!trimmed) return 0;

  const found = new Set<string>();
  const tokens = trimmed.split(/\s+/);
  for (const raw of tokens) {
    const clean = normalizeToken(raw);
    if (!clean) continue;
    if (TECHNICAL_TERMS.has(clean)) {
      found.add(clean);
      continue;
    }
    // Uncommon all-caps 3-5 letter acronyms (excluding common Indonesian abbreviations like HMJ/BEM/UKM/CV/HR/PR)
    const stripped = raw.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
    if (
      /^[A-Z]{3,5}$/.test(stripped) &&
      !["HMJ", "BEM", "UKM", "HIMA", "KRS", "KHS", "IPK", "KTM", "PKM", "KKN", "SKS", "GPA"].includes(
        stripped,
      )
    ) {
      found.add(stripped.toLowerCase());
    }
  }
  return found.size;
}

/** Check whether an interview answer mentions a concrete result or measurable impact. */
export function hasConcreteOutcome(transcript: string): boolean {
  const trimmed = transcript.trim();
  if (!trimmed) return false;
  return OUTCOME_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Evaluate a single non-judgmental adaptive character reaction after a student's turn.
 * Priority: fast tempo -> dense technical jargon -> missing concrete outcome (wawancara).
 */
export function evaluateTurnReaction({
  scenario,
  transcript,
  metrics,
  enabled,
}: {
  scenario: PracticeScenario;
  transcript: string;
  metrics: TurnMetricsPayload;
  enabled: boolean;
}): AdaptiveReaction | null {
  if (!enabled) return null;

  if (metrics.wpm > FAST_TEMPO_WPM) {
    return {
      kind: "fast_tempo",
      expression: "raised_brow_tilt",
      label: "Isyarat tempo",
      cue: "Coba pelan sedikit agar tiap poinnya lebih mudah diikuti.",
      interrupt: false,
    };
  }

  const jargonCount = countTechnicalTerms(transcript);
  const alreadyExplained = PLAIN_EXPLANATION_PATTERNS.some((pattern) =>
    pattern.test(transcript),
  );
  if (jargonCount >= JARGON_MIN_HITS && !alreadyExplained) {
    return {
      kind: "dense_jargon",
      expression: "curious_tilt",
      label: "Isyarat istilah",
      cue: "Kalau ada istilah teknis, boleh jelaskan singkat dampaknya agar mudah dipahami.",
      interrupt: false,
    };
  }

  if (
    scenario === "wawancara" &&
    countWords(transcript) >= OUTCOME_MIN_WORDS &&
    !hasConcreteOutcome(transcript)
  ) {
    return {
      kind: "missing_outcome",
      expression: "curious_brow",
      label: "Isyarat hasil",
      cue: "Boleh tambahkan satu hasil nyata atau angka dampak dari aksimu.",
      interrupt: false,
    };
  }

  return null;
}

/**
 * Evaluate patient non-interrupting nod when the student pauses >= 5 seconds while thinking.
 */
export function evaluatePauseReaction({
  silenceMs,
  phase,
  enabled,
}: {
  silenceMs: number;
  phase: PracticePhase;
  enabled: boolean;
}): AdaptiveReaction | null {
  if (!enabled) return null;
  if (phase !== "listening" && phase !== "waiting_for_user") return null;
  if (silenceMs < LONG_PAUSE_MS) return null;

  return {
    kind: "long_pause",
    expression: "patient_nod",
    label: "Mengangguk menunggu",
    cue: null,
    interrupt: false,
  };
}

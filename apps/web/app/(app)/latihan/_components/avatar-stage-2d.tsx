"use client";

import { Mic, Sparkles, Volume2 } from "lucide-react";

import { Mascot, type MascotPose } from "@/components/brand/mascot";
import type {
  AdaptiveReaction,
  ReactionExpression,
} from "@/lib/practice/reactions";
import type { PracticePhase } from "@/lib/practice/session-machine";
import type { TtsRate } from "@/lib/practice/use-tts";
import { cn } from "@/lib/utils";

import { VoiceControlsBar } from "./voice-controls-bar";

type AvatarStage2DProps = {
  phase: PracticePhase;
  personaName: string;
  scenarioLabel: string;
  styleLabel: string;
  currentQuestion: string;
  streamingText: string;
  interimTranscript: string;
  turnCount: number;
  micLevel: number;
  thinkingSlow: boolean;
  reaction?: AdaptiveReaction | null;
  ttsSupported?: boolean;
  ttsSpeaking?: boolean;
  ttsRate?: TtsRate;
  ttsMuted?: boolean;
  onChangeTtsRate?: (rate: TtsRate) => void;
  onToggleTtsMute?: () => void;
  onReplayQuestion?: () => void;
  onSkipSpeech?: () => void;
};

const REACTION_POSE: Record<ReactionExpression, MascotPose> = {
  raised_brow_tilt: "pointing",
  patient_nod: "kind",
  curious_tilt: "curious",
  curious_brow: "curious",
};

const REACTION_RING: Record<ReactionExpression, string> = {
  raised_brow_tilt: "motion-safe:rotate-2 ring-2 ring-sky",
  patient_nod: "motion-safe:translate-y-0.5 ring-2 ring-ok/80",
  curious_tilt: "motion-safe:-rotate-2 ring-2 ring-sky/80",
  curious_brow: "motion-safe:-rotate-1 ring-2 ring-sky/80",
};

const PHASE_COPY: Record<
  PracticePhase,
  { label: string; hint: string; pose: MascotPose }
> = {
  idle: {
    label: "Siap dimulai",
    hint: "Pilih situasi dan mulai sesi latihan.",
    pose: "cheerful",
  },
  asking: {
    label: "Penguji berbicara",
    hint: "Dengarkan pertanyaan, atau tekan Lewati suara untuk langsung menjawab.",
    pose: "pointing",
  },
  waiting_for_user: {
    label: "Giliranmu menjawab",
    hint: "Tekan Spasi atau tombol mikrofon untuk bicara, atau ketik jawaban di bawah.",
    pose: "laptop",
  },
  listening: {
    label: "Mendengarkan jawabanmu",
    hint: "Bicara dengan tenang. Giliran otomatis selesai setelah hening 1,5 detik.",
    pose: "curious",
  },
  thinking: {
    label: "Menyusun pertanyaan berikutnya",
    hint: "Penguji sedang menyiapkan tanggapan singkat atas jawabanmu.",
    pose: "determined",
  },
  finished: {
    label: "Sesi selesai",
    hint: "Menyiapkan rangkuman struktur jawaban dan penyampaianmu.",
    pose: "happy",
  },
};

export function AvatarStage2D({
  phase,
  personaName,
  scenarioLabel,
  styleLabel,
  currentQuestion,
  streamingText,
  interimTranscript,
  turnCount,
  micLevel,
  thinkingSlow,
  reaction = null,
  ttsSupported = false,
  ttsSpeaking = false,
  ttsRate = 1.0,
  ttsMuted = false,
  onChangeTtsRate,
  onToggleTtsMute,
  onReplayQuestion,
  onSkipSpeech,
}: AvatarStage2DProps) {
  const statusInfo = PHASE_COPY[phase];
  const activePose = reaction
    ? REACTION_POSE[reaction.expression]
    : statusInfo.pose;
  const captionText =
    phase === "thinking" && streamingText.trim().length > 0
      ? streamingText
      : currentQuestion;
  const clampedLevel = Math.max(0, Math.min(1, micLevel));
  const meterBars = [0.2, 0.4, 0.6, 0.8, 0.95];

  return (
    <section
      aria-label="Panggung penguji virtual"
      className="relative overflow-hidden rounded-[28px] bg-navy p-5 text-white shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-pill bg-sky px-2.5 py-1 font-mono text-xs font-semibold text-navy">
            {phase === "listening" ? (
              <Mic className="size-3.5" aria-hidden="true" />
            ) : phase === "asking" || ttsSpeaking ? (
              <Volume2 className="size-3.5" aria-hidden="true" />
            ) : (
              <Sparkles className="size-3.5" aria-hidden="true" />
            )}
            {statusInfo.label}
          </span>
          <span className="font-mono text-xs text-cloud">
            {scenarioLabel} · {styleLabel}
          </span>
        </div>

        <span className="font-mono text-xs text-sky">
          Pertanyaan {Math.min(turnCount + 1, 3)} / 3
        </span>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-[172px_1fr] sm:items-center">
        <div className="flex flex-col items-center gap-2">
          <div
            data-phase={phase}
            data-reaction={reaction?.kind ?? "none"}
            className={cn(
              "relative flex size-36 items-center justify-center rounded-full bg-navy-2/80 p-2 transition-transform duration-300",
              reaction
                ? REACTION_RING[reaction.expression]
                : cn(
                    (phase === "asking" || ttsSpeaking) &&
                      "motion-safe:scale-[1.03] ring-2 ring-sky",
                    phase === "listening" && "ring-2 ring-ok",
                    phase === "thinking" && "motion-safe:-rotate-2 ring-2 ring-warn",
                    phase === "waiting_for_user" && "ring-1 ring-white/20",
                    phase === "finished" && "ring-2 ring-sky/60",
                  ),
            )}
          >
            <Mascot
              pose={activePose}
              alt={`Karakter ${personaName} dalam status ${statusInfo.label}${reaction ? `, ${reaction.label}` : ""}`}
              size={136}
              priority
              className="w-28 sm:w-32"
            />
          </div>

          <div className="text-center">
            <p className="font-head text-sm font-semibold text-white">{personaName}</p>
            {reaction ? (
              <span
                data-testid="practice-reaction-badge"
                className="mt-1 inline-flex rounded-pill border border-sky/35 bg-navy-2 px-2.5 py-0.5 font-mono text-xs text-sky"
              >
                {reaction.label}
              </span>
            ) : null}
            <div
              role="meter"
              aria-label="Level suara mikrofon"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(clampedLevel * 100)}
              className="mt-2 flex h-5 items-end justify-center gap-1"
            >
              {meterBars.map((threshold, idx) => {
                const active =
                  phase === "listening"
                    ? clampedLevel >= threshold * 0.65
                    : phase === "asking" || ttsSpeaking
                      ? idx % 2 === 0
                      : false;
                return (
                  <span
                    key={threshold}
                    className={cn(
                      "w-1.5 rounded-pill transition-all duration-150",
                      active ? "h-4 bg-sky" : "h-1.5 bg-white/20",
                    )}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <div
            aria-live="polite"
            className="rounded-md border border-white/15 bg-navy-2 p-4"
          >
            <p className="font-mono text-xs text-sky">Pertanyaan penguji</p>
            <p
              data-testid="practice-caption"
              className="mt-1.5 font-body text-base leading-relaxed text-white"
            >
              {captionText || "Menyiapkan pertanyaan pertama..."}
            </p>
            {phase === "thinking" && thinkingSlow && !streamingText ? (
              <p className="mt-2 font-body text-xs text-cloud">
                Respon agak lama dari biasanya. Pertanyaan teks akan segera tampil.
              </p>
            ) : null}
          </div>

          {reaction?.cue ? (
            <div
              role="status"
              aria-live="polite"
              data-testid="practice-reaction-cue"
              className="rounded-xl border border-sky/35 bg-navy-2/90 px-4 py-3"
            >
              <p className="font-mono text-xs text-sky">
                Isyarat penyampaian · {reaction.label}
              </p>
              <p className="mt-1 font-body text-sm leading-relaxed text-cloud">
                {reaction.cue}
              </p>
            </div>
          ) : null}

          {phase === "listening" ? (
            <div
              aria-live="polite"
              className="rounded-md border border-sky/40 bg-navy-2/80 px-4 py-3"
            >
              <p className="font-mono text-xs text-sky">Transkrip sementara</p>
              <p className="mt-1 font-body text-sm leading-relaxed text-cloud">
                {interimTranscript.trim() || "Mulai berbicara sekarang..."}
              </p>
            </div>
          ) : (
            <p className="font-body text-xs leading-relaxed text-cloud">
              {statusInfo.hint}
            </p>
          )}

          <VoiceControlsBar
            phase={phase}
            hasQuestion={currentQuestion.trim().length > 0}
            ttsSupported={ttsSupported}
            ttsSpeaking={ttsSpeaking}
            ttsRate={ttsRate}
            ttsMuted={ttsMuted}
            onChangeTtsRate={onChangeTtsRate}
            onToggleTtsMute={onToggleTtsMute}
            onReplayQuestion={onReplayQuestion}
            onSkipSpeech={onSkipSpeech}
          />
        </div>
      </div>
    </section>
  );
}

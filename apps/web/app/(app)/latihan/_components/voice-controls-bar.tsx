"use client";

import { RotateCcw, SkipForward, Volume2, VolumeX } from "lucide-react";

import type { PracticePhase } from "@/lib/practice/session-machine";
import {
  formatTtsRateLabel,
  TTS_RATE_OPTIONS,
  type TtsRate,
} from "@/lib/practice/use-tts";
import { cn } from "@/lib/utils";

export type VoiceControlsBarProps = {
  phase: PracticePhase;
  hasQuestion: boolean;
  ttsSupported: boolean;
  ttsSpeaking: boolean;
  ttsRate: TtsRate;
  ttsMuted: boolean;
  onChangeTtsRate?: (rate: TtsRate) => void;
  onToggleTtsMute?: () => void;
  onReplayQuestion?: () => void;
  onSkipSpeech?: () => void;
};

export function VoiceControlsBar({
  phase,
  hasQuestion,
  ttsSupported,
  ttsSpeaking,
  ttsRate,
  ttsMuted,
  onChangeTtsRate,
  onToggleTtsMute,
  onReplayQuestion,
  onSkipSpeech,
}: VoiceControlsBarProps) {
  const canReplay =
    hasQuestion && phase !== "thinking" && phase !== "finished" && phase !== "listening";
  const showSkip = (phase === "asking" || ttsSpeaking) && Boolean(onSkipSpeech);

  if (!ttsSupported && !showSkip) {
    return null;
  }

  return (
    <div
      data-testid="practice-voice-controls"
      className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3"
    >
      {ttsSupported && onReplayQuestion ? (
        <button
          type="button"
          disabled={!canReplay}
          onClick={onReplayQuestion}
          aria-label="Putar ulang pertanyaan"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-white/20 bg-navy-2 px-3.5 font-body text-xs font-semibold text-white transition-colors hover:border-sky disabled:opacity-45"
        >
          <RotateCcw className="size-3.5 text-sky" aria-hidden="true" />
          Putar ulang
        </button>
      ) : null}

      {ttsSupported && onChangeTtsRate ? (
        <div
          role="group"
          aria-label="Kecepatan suara penguji"
          className="inline-flex items-center rounded-pill border border-white/20 bg-navy-2 p-0.5"
        >
          {TTS_RATE_OPTIONS.map((option) => {
            const active = ttsRate === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeTtsRate(option)}
                className={cn(
                  "inline-flex min-h-10 items-center rounded-pill px-2.5 font-mono text-xs font-semibold transition-colors",
                  active
                    ? "bg-sky text-navy"
                    : "text-cloud hover:text-white",
                )}
              >
                {formatTtsRateLabel(option)}
              </button>
            );
          })}
        </div>
      ) : null}

      {ttsSupported && onToggleTtsMute ? (
        <button
          type="button"
          aria-pressed={ttsMuted}
          aria-label={ttsMuted ? "Nyalakan suara penguji" : "Bisukan suara penguji"}
          onClick={onToggleTtsMute}
          className={cn(
            "inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
            ttsMuted
              ? "border-warn/60 bg-navy-2 text-warn"
              : "border-white/20 bg-navy-2 text-cloud hover:border-sky hover:text-white",
          )}
        >
          {ttsMuted ? (
            <>
              <VolumeX className="size-3.5" aria-hidden="true" />
              Suara bisu
            </>
          ) : (
            <>
              <Volume2 className="size-3.5 text-sky" aria-hidden="true" />
              Bisukan
            </>
          )}
        </button>
      ) : null}

      {showSkip && onSkipSpeech ? (
        <button
          type="button"
          onClick={onSkipSpeech}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-sky/50 bg-navy-2 px-3.5 font-body text-xs font-semibold text-white transition-colors hover:bg-sky hover:text-navy"
        >
          <SkipForward className="size-3.5" aria-hidden="true" />
          Lewati suara & langsung jawab
        </button>
      ) : null}
    </div>
  );
}

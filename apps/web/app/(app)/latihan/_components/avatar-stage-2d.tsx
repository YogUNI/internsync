"use client";

import { Mic, SkipForward, Sparkles, Volume2 } from "lucide-react";
import Image from "next/image";

import type { PracticePhase } from "@/lib/practice/session-machine";
import { cn } from "@/lib/utils";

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
  onSkipSpeech?: () => void;
};

const PHASE_COPY: Record<PracticePhase, { label: string; hint: string }> = {
  idle: {
    label: "Siap dimulai",
    hint: "Pilih situasi dan mulai sesi latihan.",
  },
  asking: {
    label: "Penguji berbicara",
    hint: "Dengarkan pertanyaan, atau tekan Lewati suara untuk langsung menjawab.",
  },
  waiting_for_user: {
    label: "Giliranmu menjawab",
    hint: "Tekan Spasi atau tombol mikrofon untuk bicara, atau ketik jawaban di bawah.",
  },
  listening: {
    label: "Mendengarkan jawabanmu",
    hint: "Bicara dengan tenang. Giliran otomatis selesai setelah hening 1,5 detik.",
  },
  thinking: {
    label: "Menyusun pertanyaan berikutnya",
    hint: "Penguji sedang menyiapkan tanggapan singkat atas jawabanmu.",
  },
  finished: {
    label: "Sesi selesai",
    hint: "Menyiapkan rangkuman struktur jawaban dan penyampaianmu.",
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
  onSkipSpeech,
}: AvatarStage2DProps) {
  const statusInfo = PHASE_COPY[phase];
  const captionText =
    phase === "thinking" && streamingText.trim().length > 0
      ? streamingText
      : currentQuestion;
  const clampedLevel = Math.max(0, Math.min(1, micLevel));
  const meterBars = [0.2, 0.4, 0.6, 0.8, 0.95];
  const avatarSrc =
    phase === "thinking"
      ? "/images/mascot/owl-think.jpg"
      : "/images/mascot/owl-cta.jpg";

  return (
    <section
      aria-label="Panggung penguji virtual"
      className="relative overflow-hidden rounded-lg bg-navy p-5 text-white shadow-card sm:p-6"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-3 right-3 size-4 border-t-2 border-r-2 border-sky/50"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 left-3 size-4 border-b-2 border-l-2 border-sky/50"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-pill bg-sky px-2.5 py-1 font-mono text-xs font-semibold text-navy">
            {phase === "listening" ? (
              <Mic className="size-3.5" aria-hidden="true" />
            ) : phase === "asking" ? (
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

      <div className="mt-5 grid gap-5 sm:grid-cols-[164px_1fr] sm:items-center">
        <div className="flex flex-col items-center gap-3">
          <div
            data-phase={phase}
            className={cn(
              "relative flex size-36 items-center justify-center rounded-full border-2 bg-navy-2 p-2 transition-transform duration-300",
              phase === "asking" && "border-sky scale-[1.02]",
              phase === "listening" && "border-ok",
              phase === "thinking" && "border-warn -rotate-2",
              phase === "waiting_for_user" && "border-white/25",
              phase === "finished" && "border-sky/60",
            )}
          >
            <Image
              src={avatarSrc}
              alt={`Karakter ${personaName} dalam status ${statusInfo.label}`}
              width={128}
              height={128}
              className="size-32 rounded-full object-cover"
            />
          </div>

          <div className="text-center">
            <p className="font-head text-sm font-semibold text-white">{personaName}</p>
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
                    : phase === "asking"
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
            <p className="font-mono text-xs text-sky">Caption pertanyaan</p>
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

          {phase === "asking" && onSkipSpeech ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onSkipSpeech}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-sm border border-white/25 bg-navy-2 px-4 font-body text-sm font-semibold text-white transition-colors hover:border-sky"
              >
                <SkipForward className="size-4" aria-hidden="true" />
                Lewati suara & langsung jawab
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

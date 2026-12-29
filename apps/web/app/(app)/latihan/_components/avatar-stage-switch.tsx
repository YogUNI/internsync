"use client";

import dynamic from "next/dynamic";
import { Component, type ReactNode, useCallback, useMemo, useState } from "react";

import type { PracticeScenario, PracticeStyle } from "@/lib/api/practice";
import type { LipSyncController } from "@/lib/practice/lipsync";
import type { AdaptiveReaction } from "@/lib/practice/reactions";
import type { PracticePhase } from "@/lib/practice/session-machine";
import type { TtsRate } from "@/lib/practice/use-tts";
import {
  detectWebGlSupport,
  type AvatarRenderMode,
} from "@/lib/practice/webgl-guard";

import { AvatarStage2D } from "./avatar-stage-2d";

const LazyAvatarStage3D = dynamic(
  () => import("./avatar-stage-3d").then((mod) => mod.AvatarStage3D),
  {
    ssr: false,
    loading: () => (
      <section
        role="status"
        aria-busy="true"
        aria-label="Menyiapkan panggung 3D penguji"
        className="flex min-h-[340px] flex-col items-center justify-center gap-2 rounded-[28px] bg-navy p-6 text-white shadow-card"
      >
        <span className="font-mono text-xs text-sky">Menyiapkan panggung 3D VRM...</span>
      </section>
    ),
  },
);

type BoundaryProps = {
  onError: () => void;
  fallback: ReactNode;
  children: ReactNode;
};

type BoundaryState = {
  hasError: boolean;
};

class Stage3DErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export type AvatarStageSwitchProps = {
  mode: AvatarRenderMode;
  phase: PracticePhase;
  scenario: PracticeScenario;
  style: PracticeStyle;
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
  lipSync?: LipSyncController | null;
  ttsSupported?: boolean;
  ttsSpeaking?: boolean;
  ttsRate?: TtsRate;
  ttsMuted?: boolean;
  onChangeTtsRate?: (rate: TtsRate) => void;
  onToggleTtsMute?: () => void;
  onReplayQuestion?: () => void;
  onSkipSpeech?: () => void;
  onAutoFallback?: (reason: string) => void;
};

export function AvatarStageSwitch({
  mode,
  phase,
  scenario,
  style,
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
  lipSync = null,
  ttsSupported = false,
  ttsSpeaking = false,
  ttsRate = 1.0,
  ttsMuted = false,
  onChangeTtsRate,
  onToggleTtsMute,
  onReplayQuestion,
  onSkipSpeech,
  onAutoFallback,
}: AvatarStageSwitchProps) {
  const [failedOnAttempt, setFailedOnAttempt] = useState<number>(0);
  const [attempt, setAttempt] = useState<number>(1);
  const webglSupported = useMemo(
    () => (mode === "3d" ? detectWebGlSupport() : false),
    [mode],
  );

  const handleFallback = useCallback(
    (reason: string) => {
      setFailedOnAttempt(attempt);
      onAutoFallback?.(reason);
    },
    [attempt, onAutoFallback],
  );

  const stage2D = (
    <AvatarStage2D
      phase={phase}
      personaName={personaName}
      scenarioLabel={scenarioLabel}
      styleLabel={styleLabel}
      currentQuestion={currentQuestion}
      streamingText={streamingText}
      interimTranscript={interimTranscript}
      turnCount={turnCount}
      micLevel={micLevel}
      thinkingSlow={thinkingSlow}
      reaction={reaction}
      ttsSupported={ttsSupported}
      ttsSpeaking={ttsSpeaking}
      ttsRate={ttsRate}
      ttsMuted={ttsMuted}
      onChangeTtsRate={onChangeTtsRate}
      onToggleTtsMute={onToggleTtsMute}
      onReplayQuestion={onReplayQuestion}
      onSkipSpeech={onSkipSpeech}
    />
  );

  const shouldRender3D = mode === "3d" && webglSupported && failedOnAttempt !== attempt;

  if (!shouldRender3D) {
    return stage2D;
  }

  return (
    <Stage3DErrorBoundary
      key={attempt}
      onError={() => {
        setAttempt((a) => a + 1);
        handleFallback("Tampilan 3D mengalami kendala grafis. Beralih ke tampilan 2D.");
      }}
      fallback={stage2D}
    >
      <LazyAvatarStage3D
        phase={phase}
        scenario={scenario}
        style={style}
        personaName={personaName}
        scenarioLabel={scenarioLabel}
        styleLabel={styleLabel}
        currentQuestion={currentQuestion}
        streamingText={streamingText}
        interimTranscript={interimTranscript}
        turnCount={turnCount}
        micLevel={micLevel}
        thinkingSlow={thinkingSlow}
        reaction={reaction}
        lipSync={lipSync}
        ttsSupported={ttsSupported}
        ttsSpeaking={ttsSpeaking}
        ttsRate={ttsRate}
        ttsMuted={ttsMuted}
        onChangeTtsRate={onChangeTtsRate}
        onToggleTtsMute={onToggleTtsMute}
        onReplayQuestion={onReplayQuestion}
        onSkipSpeech={onSkipSpeech}
        onFallbackTo2D={handleFallback}
      />
    </Stage3DErrorBoundary>
  );
}

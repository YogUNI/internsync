/**
 * Procedural 3D VRM Animator for Practice Room (MAT-14B / E2.2).
 *
 * Pure frame-stepping animation engine producing natural breathing, randomized
 * single/double eye blinking, camera eye-contact with micro-glances, phase-aware
 * listening/speaking body language, `micLevel`-responsive listening nods, and
 * full Batch E1 adaptive reaction mapping — while strictly honoring
 * `prefers-reduced-motion`.
 */

import type { VRM } from "@pixiv/three-vrm";

import type { PracticeStyle } from "@/lib/api/practice";
import type { AdaptiveReaction } from "@/lib/practice/reactions";
import type { PracticePhase } from "@/lib/practice/session-machine";

import { createZeroVisemes, VISEME_KEYS, type VisemeWeights } from "./lipsync";

export type EulerTarget = {
  x: number;
  y: number;
  z: number;
};

export type VrmAnimationInput = {
  deltaSec: number;
  phase: PracticePhase;
  style: PracticeStyle;
  micLevel: number;
  reaction: AdaptiveReaction | null;
  visemes: VisemeWeights;
  speaking: boolean;
  prefersReducedMotion: boolean;
};

export type VrmPoseOutput = {
  bones: {
    chest: EulerTarget;
    spine: EulerTarget;
    neck: EulerTarget;
    head: EulerTarget;
    leftShoulder: EulerTarget;
    rightShoulder: EulerTarget;
  };
  expressions: {
    aa: number;
    ih: number;
    ou: number;
    ee: number;
    oh: number;
    blink: number;
    happy: number;
    relaxed: number;
    surprised: number;
  };
  lookAtOffset: {
    x: number;
    y: number;
  };
  cameraOffset: {
    x: number;
    y: number;
  };
};

export interface ProceduralVrmAnimator {
  step(input: VrmAnimationInput): VrmPoseOutput;
  reset(): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/** Deterministic pseudo-random helper in `[0, 1)` for reproducible natural timing. */
function pseudoRandom01(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function createProceduralVrmAnimator(): ProceduralVrmAnimator {
  let elapsed = 0;
  let nextBlinkAt = 2.9;
  let blinkElapsed = -1;
  let doubleBlinkQueued = false;

  let nextGlanceAt = 4.0;
  let glanceTargetX = 0;
  let glanceTargetY = 0;
  let glanceHoldUntil = 0;

  let smoothHeadX = 0;
  let smoothHeadY = 0;
  let smoothHeadZ = 0;
  let smoothNeckX = 0;
  let smoothNeckY = 0;
  let smoothNeckZ = 0;
  let smoothSpineX = 0;
  let smoothSpineZ = 0;
  let smoothLookX = 0;
  let smoothLookY = 0;

  let smoothHappy = 0.08;
  let smoothRelaxed = 0.08;
  let smoothSurprised = 0;

  const reset = () => {
    elapsed = 0;
    nextBlinkAt = 2.9;
    blinkElapsed = -1;
    doubleBlinkQueued = false;
    nextGlanceAt = 4.0;
    glanceTargetX = 0;
    glanceTargetY = 0;
    glanceHoldUntil = 0;
    smoothHeadX = 0;
    smoothHeadY = 0;
    smoothHeadZ = 0;
    smoothNeckX = 0;
    smoothNeckY = 0;
    smoothNeckZ = 0;
    smoothSpineX = 0;
    smoothSpineZ = 0;
    smoothLookX = 0;
    smoothLookY = 0;
    smoothHappy = 0.08;
    smoothRelaxed = 0.08;
    smoothSurprised = 0;
  };

  const step = (input: VrmAnimationInput): VrmPoseOutput => {
    const dt = clamp(input.deltaSec, 0.001, 0.1);
    const mic = clamp(input.micLevel, 0, 1);
    const visemes = input.visemes ?? createZeroVisemes();

    // Compute speech openness from active visemes for subtle emphasis nodding
    let openness = 0;
    for (const key of VISEME_KEYS) {
      if (visemes[key] > openness) openness = visemes[key];
    }

    // Reduced-motion mode: keep still, respectful posture with static subtle expression
    if (input.prefersReducedMotion) {
      const staticHappy =
        input.phase === "finished"
          ? 0.28
          : input.phase === "waiting_for_user"
            ? 0.18
            : 0.06;
      const staticSurprised =
        input.reaction?.expression === "raised_brow_tilt"
          ? 0.22
          : input.reaction?.expression === "curious_brow"
            ? 0.16
            : 0;
      return {
        bones: {
          chest: { x: 0, y: 0, z: 0 },
          spine: { x: 0, y: 0, z: 0 },
          neck: { x: 0, y: 0, z: 0 },
          head: { x: 0, y: 0, z: 0 },
          leftShoulder: { x: 0, y: 0, z: -0.06 },
          rightShoulder: { x: 0, y: 0, z: 0.06 },
        },
        expressions: {
          aa: input.speaking ? visemes.aa * 0.65 : 0,
          ih: input.speaking ? visemes.ih * 0.65 : 0,
          ou: input.speaking ? visemes.ou * 0.65 : 0,
          ee: input.speaking ? visemes.ee * 0.65 : 0,
          oh: input.speaking ? visemes.oh * 0.65 : 0,
          blink: 0,
          happy: staticHappy,
          relaxed: input.reaction?.expression === "patient_nod" ? 0.2 : 0.08,
          surprised: staticSurprised,
        },
        lookAtOffset: { x: 0, y: 0 },
        cameraOffset: { x: 0, y: 0 },
      };
    }

    elapsed += dt;

    // 1. Gentle chest & shoulder breathing (4.2s sine cycle)
    const breathPhase = elapsed * ((Math.PI * 2) / 4.2);
    const breathWave = Math.sin(breathPhase);
    const chestX = breathWave * 0.018;
    const shoulderLift = breathWave * 0.01;

    // 2. Natural random blinking (2.8–5.5s) with ~22% organic double-blink
    let blinkValue = 0;
    if (elapsed >= nextBlinkAt && blinkElapsed < 0) {
      blinkElapsed = 0;
      const r1 = pseudoRandom01(elapsed + 1.7);
      const r2 = pseudoRandom01(elapsed + 9.3);
      if (doubleBlinkQueued) {
        doubleBlinkQueued = false;
        nextBlinkAt = elapsed + 2.8 + r1 * 2.7;
      } else if (r2 < 0.22) {
        doubleBlinkQueued = true;
        nextBlinkAt = elapsed + 0.34;
      } else {
        nextBlinkAt = elapsed + 2.8 + r1 * 2.7;
      }
    }

    if (blinkElapsed >= 0) {
      blinkElapsed += dt;
      // Fast eyelid close (70ms), natural open (110ms)
      if (blinkElapsed <= 0.07) {
        blinkValue = blinkElapsed / 0.07;
      } else if (blinkElapsed <= 0.18) {
        blinkValue = 1 - (blinkElapsed - 0.07) / 0.11;
      } else {
        blinkElapsed = -1;
        blinkValue = 0;
      }
    }

    // 3. Camera eye-contact with natural micro-glances (avoids robotic stare)
    if (elapsed >= nextGlanceAt) {
      const rX = pseudoRandom01(elapsed * 3.1 + 2.1);
      const rY = pseudoRandom01(elapsed * 5.7 + 4.9);
      if (input.phase === "thinking") {
        // Brief thoughtful look slightly down-left like checking interview notes
        glanceTargetX = -0.14 - rX * 0.08;
        glanceTargetY = -0.07 - rY * 0.05;
      } else if (input.phase === "listening") {
        // Attentive eye contact with tiny natural drift
        glanceTargetX = (rX - 0.5) * 0.12;
        glanceTargetY = (rY - 0.5) * 0.06;
      } else {
        glanceTargetX = (rX - 0.5) * 0.14;
        glanceTargetY = (rY - 0.5) * 0.07;
      }
      glanceHoldUntil = elapsed + 0.9 + rX * 0.8;
      nextGlanceAt = elapsed + 3.4 + rY * 3.6;
    } else if (elapsed > glanceHoldUntil) {
      glanceTargetX = 0;
      glanceTargetY = 0;
    }

    smoothLookX = damp(smoothLookX, glanceTargetX, 4.5, dt);
    smoothLookY = damp(smoothLookY, glanceTargetY, 4.5, dt);

    // 4. Phase-aware body language + style modulation
    let targetHeadX = 0;
    let targetHeadY = Math.sin(elapsed * 0.42) * 0.028;
    let targetHeadZ = 0;
    let targetNeckX = 0;
    const targetNeckY = Math.sin(elapsed * 0.35) * 0.012;
    let targetNeckZ = 0;
    let targetSpineX = 0;
    const targetSpineZ = Math.sin(elapsed * 0.3) * 0.008;

    const styleWarmth =
      input.style === "ramah" ? 0.08 : input.style === "tegas" ? -0.05 : 0;

    let targetHappy = clamp(0.1 + styleWarmth, 0.02, 0.35);
    let targetRelaxed = clamp(0.1 + styleWarmth, 0.04, 0.3);
    let targetSurprised = 0;

    if (input.phase === "asking" || input.speaking) {
      // Expressive speaking emphasis synced subtly with vowel openness
      const cadence = Math.sin(elapsed * 3.2) * 0.022;
      targetHeadX = cadence + openness * 0.036;
      targetHeadY = Math.sin(elapsed * 0.95) * 0.042;
      targetHeadZ = Math.sin(elapsed * 0.72) * 0.024;
      targetNeckX = openness * 0.015;
      targetHappy = clamp(0.12 + styleWarmth, 0.04, 0.32);
    } else if (input.phase === "listening") {
      // 2.6s listening nod cycle (±2° = ±0.035 rad) + gentle forward lean scaled by micLevel
      const nodCycle = Math.sin(elapsed * ((Math.PI * 2) / 2.6));
      const nodAmp = 0.035 + mic * 0.038;
      targetHeadX = nodCycle * nodAmp + mic * 0.02;
      targetNeckX = 0.02 + mic * 0.025;
      targetSpineX = 0.025 + mic * 0.022;
      targetHeadZ = Math.sin(elapsed * 0.6) * 0.02;
      targetHappy = clamp(0.14 + styleWarmth, 0.05, 0.3);
      targetRelaxed = clamp(0.18 + styleWarmth, 0.08, 0.35);
    } else if (input.phase === "thinking") {
      targetHeadZ = 0.085;
      targetHeadY = -0.058;
      targetHeadX = 0.022;
      targetNeckZ = 0.024;
      targetHappy = 0.05;
      targetRelaxed = 0.1;
    } else if (input.phase === "waiting_for_user") {
      targetHeadX = Math.sin(elapsed * 0.8) * 0.012;
      targetHappy = clamp(0.24 + styleWarmth, 0.12, 0.36);
      targetRelaxed = clamp(0.22 + styleWarmth, 0.1, 0.34);
    } else if (input.phase === "finished") {
      targetHeadX = Math.sin(elapsed * 1.9) * 0.032;
      targetHappy = clamp(0.32 + styleWarmth, 0.2, 0.44);
      targetRelaxed = 0.26;
    }

    // 5. Full Batch E1 adaptive reaction overlays (non-judgmental delivery cues)
    if (input.reaction) {
      switch (input.reaction.expression) {
        case "raised_brow_tilt":
          // Tempo > 170 wpm: attentive tilt + lifted brow
          targetHeadZ = -0.095;
          targetHeadX = -0.028;
          targetNeckZ = -0.025;
          targetSurprised = 0.28;
          break;
        case "patient_nod":
          // Silence >= 5s: calm, encouraging slow nod (never interrupts)
          targetHeadX = Math.sin(elapsed * 2.1) * 0.058;
          targetNeckX = 0.02;
          targetRelaxed = Math.max(targetRelaxed, 0.28);
          targetHappy = Math.max(targetHappy, 0.22);
          break;
        case "curious_tilt":
          // Dense technical jargon: curious head tilt
          targetHeadZ = 0.105;
          targetNeckZ = 0.03;
          targetSurprised = 0.18;
          break;
        case "curious_brow":
          // Missing concrete outcome: inquisitive slight lean-in
          targetHeadX = -0.042;
          targetHeadZ = -0.045;
          targetSpineX = Math.max(targetSpineX, 0.032);
          targetSurprised = 0.22;
          break;
      }
    }

    // Smoothly damp joints & expressions
    smoothHeadX = damp(smoothHeadX, targetHeadX, 6.0, dt);
    smoothHeadY = damp(smoothHeadY, targetHeadY, 5.5, dt);
    smoothHeadZ = damp(smoothHeadZ, targetHeadZ, 5.5, dt);
    smoothNeckX = damp(smoothNeckX, targetNeckX, 5.0, dt);
    smoothNeckY = damp(smoothNeckY, targetNeckY, 5.0, dt);
    smoothNeckZ = damp(smoothNeckZ, targetNeckZ, 5.0, dt);
    smoothSpineX = damp(smoothSpineX, targetSpineX, 4.0, dt);
    smoothSpineZ = damp(smoothSpineZ, targetSpineZ, 4.0, dt);

    smoothHappy = damp(smoothHappy, targetHappy, 5.0, dt);
    smoothRelaxed = damp(smoothRelaxed, targetRelaxed, 5.0, dt);
    smoothSurprised = damp(smoothSurprised, targetSurprised, 6.0, dt);

    return {
      bones: {
        chest: { x: chestX, y: 0, z: 0 },
        spine: { x: smoothSpineX, y: 0, z: smoothSpineZ },
        neck: { x: smoothNeckX, y: smoothNeckY, z: smoothNeckZ },
        head: { x: smoothHeadX, y: smoothHeadY, z: smoothHeadZ },
        leftShoulder: { x: 0, y: 0, z: -0.06 - shoulderLift },
        rightShoulder: { x: 0, y: 0, z: 0.06 + shoulderLift },
      },
      expressions: {
        aa: clamp(visemes.aa, 0, 1),
        ih: clamp(visemes.ih, 0, 1),
        ou: clamp(visemes.ou, 0, 1),
        ee: clamp(visemes.ee, 0, 1),
        oh: clamp(visemes.oh, 0, 1),
        blink: clamp(blinkValue, 0, 1),
        happy: clamp(smoothHappy, 0, 1),
        relaxed: clamp(smoothRelaxed, 0, 1),
        surprised: clamp(smoothSurprised, 0, 1),
      },
      lookAtOffset: {
        x: smoothLookX,
        y: smoothLookY,
      },
      cameraOffset: {
        x: Math.sin(elapsed * 0.34) * 0.011,
        y: Math.cos(elapsed * 0.27) * 0.004,
      },
    };
  };

  return { step, reset };
}

function setBoneRotation(vrm: VRM, boneName: Parameters<NonNullable<VRM["humanoid"]>["getNormalizedBoneNode"]>[0], rot: EulerTarget): void {
  const node = vrm.humanoid?.getNormalizedBoneNode(boneName);
  if (!node) return;
  node.rotation.x = rot.x;
  node.rotation.y = rot.y;
  node.rotation.z = rot.z;
}

function setSafeExpression(vrm: VRM, name: string, value: number): void {
  const mgr = vrm.expressionManager;
  if (!mgr) return;
  try {
    mgr.setValue(name, clamp(value, 0, 1));
  } catch {
    // Custom VRM avatars may omit optional expression presets
  }
}

/**
 * Apply a computed `VrmPoseOutput` onto a live `@pixiv/three-vrm` VRM instance.
 */
export function applyVrmPose(vrm: VRM, pose: VrmPoseOutput): void {
  setBoneRotation(vrm, "chest", pose.bones.chest);
  setBoneRotation(vrm, "spine", pose.bones.spine);
  setBoneRotation(vrm, "neck", pose.bones.neck);
  setBoneRotation(vrm, "head", pose.bones.head);
  setBoneRotation(vrm, "leftShoulder", pose.bones.leftShoulder);
  setBoneRotation(vrm, "rightShoulder", pose.bones.rightShoulder);

  setSafeExpression(vrm, "aa", pose.expressions.aa);
  setSafeExpression(vrm, "ih", pose.expressions.ih);
  setSafeExpression(vrm, "ou", pose.expressions.ou);
  setSafeExpression(vrm, "ee", pose.expressions.ee);
  setSafeExpression(vrm, "oh", pose.expressions.oh);
  setSafeExpression(vrm, "blink", pose.expressions.blink);
  setSafeExpression(vrm, "happy", pose.expressions.happy);
  setSafeExpression(vrm, "relaxed", pose.expressions.relaxed);
  setSafeExpression(vrm, "surprised", pose.expressions.surprised);
}

import { describe, expect, it } from "vitest";

import type { AdaptiveReaction } from "@/lib/practice/reactions";

import { createZeroVisemes } from "./lipsync";
import { createProceduralVrmAnimator } from "./vrm-animator";

describe("Procedural VRM Animator (MAT-14B / E2.2)", () => {
  it("generates chest breathing and natural eye blinks over time", () => {
    const animator = createProceduralVrmAnimator();
    let sawChestMotion = false;
    let sawBlink = false;

    for (let i = 0; i < 120; i += 1) {
      const pose = animator.step({
        deltaSec: 0.04,
        phase: "waiting_for_user",
        style: "standar",
        micLevel: 0,
        reaction: null,
        visemes: createZeroVisemes(),
        speaking: false,
        prefersReducedMotion: false,
      });
      if (Math.abs(pose.bones.chest.x) > 0.005) sawChestMotion = true;
      if (pose.expressions.blink > 0.3) sawBlink = true;
    }

    expect(sawChestMotion).toBe(true);
    expect(sawBlink).toBe(true);
  });

  it("leans forward and nods more noticeably with student micLevel during listening", () => {
    const quietAnim = createProceduralVrmAnimator();
    const loudAnim = createProceduralVrmAnimator();

    let quietSpine = 0;
    let loudSpine = 0;
    for (let i = 0; i < 30; i += 1) {
      const q = quietAnim.step({
        deltaSec: 0.05,
        phase: "listening",
        style: "standar",
        micLevel: 0,
        reaction: null,
        visemes: createZeroVisemes(),
        speaking: false,
        prefersReducedMotion: false,
      });
      const l = loudAnim.step({
        deltaSec: 0.05,
        phase: "listening",
        style: "standar",
        micLevel: 0.9,
        reaction: null,
        visemes: createZeroVisemes(),
        speaking: false,
        prefersReducedMotion: false,
      });
      quietSpine = q.bones.spine.x;
      loudSpine = l.bones.spine.x;
    }

    expect(loudSpine).toBeGreaterThan(quietSpine + 0.01);
  });

  it("maps all Batch E1 adaptive reactions to distinct VRM head tilts and expressions", () => {
    const reactions: AdaptiveReaction[] = [
      {
        kind: "fast_tempo",
        expression: "raised_brow_tilt",
        label: "Isyarat tempo",
        cue: "Coba pelan sedikit.",
        interrupt: false,
      },
      {
        kind: "dense_jargon",
        expression: "curious_tilt",
        label: "Isyarat istilah",
        cue: "Jelaskan singkat.",
        interrupt: false,
      },
      {
        kind: "missing_outcome",
        expression: "curious_brow",
        label: "Isyarat hasil",
        cue: "Tambahkan hasil.",
        interrupt: false,
      },
      {
        kind: "long_pause",
        expression: "patient_nod",
        label: "Mengangguk menunggu",
        cue: null,
        interrupt: false,
      },
    ];

    const results = reactions.map((reaction) => {
      const animator = createProceduralVrmAnimator();
      let latest = animator.step({
        deltaSec: 0.05,
        phase: "waiting_for_user",
        style: "standar",
        micLevel: 0,
        reaction,
        visemes: createZeroVisemes(),
        speaking: false,
        prefersReducedMotion: false,
      });
      for (let i = 0; i < 20; i += 1) {
        latest = animator.step({
          deltaSec: 0.05,
          phase: "waiting_for_user",
          style: "standar",
          micLevel: 0,
          reaction,
          visemes: createZeroVisemes(),
          speaking: false,
          prefersReducedMotion: false,
        });
      }
      return latest;
    });

    // fast_tempo tilts negative Z with lifted brow
    expect(results[0].bones.head.z).toBeLessThan(-0.05);
    expect(results[0].expressions.surprised).toBeGreaterThan(0.18);

    // dense_jargon tilts positive Z
    expect(results[1].bones.head.z).toBeGreaterThan(0.06);

    // missing_outcome pitches head slightly attentive + brow
    expect(results[2].bones.head.x).toBeLessThan(-0.02);
    expect(results[2].expressions.surprised).toBeGreaterThan(0.14);

    // long_pause keeps calm relaxed expression without surprise
    expect(results[3].expressions.relaxed).toBeGreaterThan(0.2);
    expect(results[3].expressions.surprised).toBe(0);
  });

  it("freezes vestibular head/body sway when prefersReducedMotion is enabled", () => {
    const animator = createProceduralVrmAnimator();
    const pose = animator.step({
      deltaSec: 0.05,
      phase: "listening",
      style: "ramah",
      micLevel: 0.85,
      reaction: null,
      visemes: { aa: 0.8, ih: 0, ou: 0, ee: 0, oh: 0 },
      speaking: true,
      prefersReducedMotion: true,
    });

    expect(pose.bones.head).toEqual({ x: 0, y: 0, z: 0 });
    expect(pose.bones.chest).toEqual({ x: 0, y: 0, z: 0 });
    expect(pose.cameraOffset).toEqual({ x: 0, y: 0 });
    expect(pose.expressions.blink).toBe(0);
    // Gentle damped lip movement remains safe while speaking
    expect(pose.expressions.aa).toBeCloseTo(0.52, 2);
  });
});

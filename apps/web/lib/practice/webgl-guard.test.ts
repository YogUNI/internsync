// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import {
  createFpsWatchdog,
  DEFAULT_AVATAR_URL,
  loadAvatarModePreference,
  resolveAvatarCandidates,
  saveAvatarModePreference,
} from "./webgl-guard";

afterEach(() => {
  window.localStorage.clear();
});

describe("webgl-guard & FPS watchdog (Batch E2.1)", () => {
  it("resolves scenario-specific VRM candidates with default CC0 penguji.vrm fallback", () => {
    expect(resolveAvatarCandidates("wawancara")).toEqual([
      "/avatars/penguji-hrd.vrm",
      DEFAULT_AVATAR_URL,
    ]);
    expect(resolveAvatarCandidates("sidang")).toEqual([
      "/avatars/penguji-dosen.vrm",
      DEFAULT_AVATAR_URL,
    ]);
    expect(resolveAvatarCandidates("presentasi")).toEqual([
      "/avatars/penguji-pitch.vrm",
      DEFAULT_AVATAR_URL,
    ]);
  });

  it("stays healthy at 30-60 fps and ignores brief tab-switch stalls", () => {
    const dog = createFpsWatchdog({ minFps: 20, sustainMs: 3000 });
    for (let i = 0; i < 40; i += 1) {
      const res = dog.sample(30); // ~33.3 fps
      expect(res.degraded).toBe(false);
    }
    // Single 2500ms tab-background jump must NOT trigger degradation
    const jump = dog.sample(2500);
    expect(jump.degraded).toBe(false);
    expect(jump.lowFpsElapsedMs).toBe(0);
  });

  it("triggers degraded fallback when FPS stays below 20 fps for 3+ seconds continuously", () => {
    const dog = createFpsWatchdog({ minFps: 20, sustainMs: 3000 });
    let last = dog.sample(80); // 12.5 fps
    for (let i = 0; i < 50; i += 1) {
      last = dog.sample(80);
    }
    expect(last.fps).toBeLessThan(20);
    expect(last.degraded).toBe(true);
  });

  it("resets low-fps accumulator when performance recovers before 3 seconds", () => {
    const dog = createFpsWatchdog({ minFps: 20, sustainMs: 3000 });
    for (let i = 0; i < 20; i += 1) {
      dog.sample(80); // ~1.6s of slow frames
    }
    let res = dog.sample(16.6);
    for (let i = 0; i < 25; i += 1) {
      res = dog.sample(16.6); // 60 fps recovery
    }
    expect(res.degraded).toBe(false);
    expect(res.lowFpsElapsedMs).toBe(0);
  });

  it("persists 3d/2d preference cleanly in localStorage", () => {
    expect(loadAvatarModePreference()).toBe("3d");
    saveAvatarModePreference("2d");
    expect(loadAvatarModePreference()).toBe("2d");
    saveAvatarModePreference("3d");
    expect(loadAvatarModePreference()).toBe("3d");
  });
});

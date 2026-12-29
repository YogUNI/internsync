/**
 * Pure WebGL capability probe, sustained FPS watchdog, multi-persona VRM path resolver,
 * and local 3D/2D avatar preference helpers (docs/07 §7, docs/16 Batch E2.1).
 */

import type { PracticeScenario } from "@/lib/api/practice";

export type AvatarRenderMode = "3d" | "2d";

export const DEFAULT_AVATAR_URL = "/avatars/penguji.vrm";
const MODE_STORAGE_KEY = "internsync_practice_avatar_mode_v1";

const SCENARIO_AVATAR_URLS: Record<PracticeScenario, string> = {
  wawancara: "/avatars/penguji-hrd.vrm",
  sidang: "/avatars/penguji-dosen.vrm",
  presentasi: "/avatars/penguji-pitch.vrm",
};

/**
 * Return ordered candidate `.vrm` paths for a given scenario.
 * Custom drop-in persona files (`penguji-hrd.vrm`, etc.) are tried first if enabled,
 * always falling back to the verified CC0 default `/avatars/penguji.vrm`.
 */
export function resolveAvatarCandidates(scenario: PracticeScenario): string[] {
  const specialized = SCENARIO_AVATAR_URLS[scenario];
  if (specialized && specialized !== DEFAULT_AVATAR_URL) {
    return [specialized, DEFAULT_AVATAR_URL];
  }
  return [DEFAULT_AVATAR_URL];
}

/** Detect whether the current browser can create a WebGL2 or WebGL1 context cleanly. */
export function detectWebGlSupport(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const ctx =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true }) ??
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: true }) ??
      canvas.getContext("webgl2") ??
      canvas.getContext("webgl");
    if (!ctx) return false;
    // Release probe context immediately so we do not exhaust browser WebGL slots
    const lose = (ctx as WebGLRenderingContext).getExtension?.("WEBGL_lose_context");
    lose?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export type FpsWatchdogOptions = {
  minFps?: number;
  sustainMs?: number;
  windowSize?: number;
};

export type FpsWatchdogSample = {
  fps: number;
  degraded: boolean;
  lowFpsElapsedMs: number;
};

/**
 * Tracks rolling frame delta times and flags `degraded = true` ONLY when rolling FPS
 * stays below `minFps` (default 20 fps) continuously for `sustainMs` (default 3000 ms).
 */
export function createFpsWatchdog(options: FpsWatchdogOptions = {}) {
  const minFps = options.minFps ?? 20;
  const sustainMs = options.sustainMs ?? 3000;
  const windowSize = Math.max(5, options.windowSize ?? 18);

  const deltas: number[] = [];
  let lowFpsElapsedMs = 0;
  let degraded = false;

  return {
    sample(deltaMs: number): FpsWatchdogSample {
      if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
        return { fps: 60, degraded, lowFpsElapsedMs };
      }
      // Clamp huge tab-background jumps (> 1000 ms) so switching tabs never triggers false fallback
      if (deltaMs > 1000) {
        lowFpsElapsedMs = 0;
        return { fps: 60, degraded, lowFpsElapsedMs };
      }

      deltas.push(deltaMs);
      if (deltas.length > windowSize) {
        deltas.shift();
      }
      const avgDelta = deltas.reduce((sum, d) => sum + d, 0) / deltas.length;
      const fps = avgDelta > 0 ? 1000 / avgDelta : 60;

      if (deltas.length >= 6 && fps < minFps) {
        lowFpsElapsedMs += deltaMs;
        if (lowFpsElapsedMs >= sustainMs) {
          degraded = true;
        }
      } else {
        lowFpsElapsedMs = 0;
      }

      return {
        fps: Math.round(fps * 10) / 10,
        degraded,
        lowFpsElapsedMs: Math.round(lowFpsElapsedMs),
      };
    },
    reset() {
      deltas.length = 0;
      lowFpsElapsedMs = 0;
      degraded = false;
    },
  };
}

export function loadAvatarModePreference(): AvatarRenderMode {
  if (typeof window === "undefined") return "3d";
  try {
    const raw = window.localStorage.getItem(MODE_STORAGE_KEY);
    return raw === "2d" ? "2d" : "3d";
  } catch {
    return "3d";
  }
}

export function saveAvatarModePreference(mode: AvatarRenderMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors in private browsing mode
  }
}

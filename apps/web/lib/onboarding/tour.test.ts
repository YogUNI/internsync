// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import {
  computeSpotlightLayout,
  consumePendingTourStart,
  hasCompletedTour,
  markTourCompleted,
  resetTourCompletion,
  setPendingTourStart,
  TOUR_STEPS,
} from "./tour";

afterEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("Onboarding Spotlight Tour logic & geometry (MAT-26C / G1.3)", () => {
  it("defines at most 4 concise Indonesian steps with zero em-dash", () => {
    expect(TOUR_STEPS.length).toBe(4);
    for (const step of TOUR_STEPS) {
      expect(step.title.length).toBeGreaterThan(4);
      expect(step.body.length).toBeGreaterThan(10);
      expect(step.title).not.toContain("—");
      expect(step.body).not.toContain("—");
      expect(step.selectors.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("persists completion and one-shot pending replay flags cleanly", () => {
    expect(hasCompletedTour()).toBe(false);
    markTourCompleted();
    expect(hasCompletedTour()).toBe(true);
    resetTourCompletion();
    expect(hasCompletedTour()).toBe(false);

    expect(consumePendingTourStart()).toBe(false);
    setPendingTourStart();
    expect(consumePendingTourStart()).toBe(true);
    expect(consumePendingTourStart()).toBe(false);
  });

  it("clamps spotlight popover strictly inside desktop and 390px mobile viewports", () => {
    // Desktop right placement beside sidebar
    const desktop = computeSpotlightLayout(
      { top: 76, left: 12, width: 232, height: 340 },
      { width: 1366, height: 680 },
      230,
      "right",
    );
    expect(desktop.cutout).not.toBeNull();
    expect(desktop.popover.left).toBeGreaterThanOrEqual(250);
    expect(desktop.popover.left + desktop.popover.width).toBeLessThanOrEqual(1366 - 12);
    expect(desktop.popover.top).toBeGreaterThanOrEqual(12);
    expect(desktop.popover.top + 230).toBeLessThanOrEqual(680 - 12);

    // Mobile 390px bottom-right launcher target (top-left placement)
    const mobile = computeSpotlightLayout(
      { top: 700, left: 318, width: 56, height: 56 },
      { width: 390, height: 844 },
      240,
      "top-left",
    );
    expect(mobile.popover.left).toBeGreaterThanOrEqual(12);
    expect(mobile.popover.left + mobile.popover.width).toBeLessThanOrEqual(390 - 12);
    expect(mobile.popover.top).toBeGreaterThanOrEqual(12);
    expect(mobile.popover.top + 240).toBeLessThanOrEqual(844 - 12);

    // Fallback when target element is absent
    const fallback = computeSpotlightLayout(
      null,
      { width: 390, height: 844 },
      230,
      "center",
    );
    expect(fallback.cutout).toBeNull();
    expect(fallback.popover.left).toBeGreaterThanOrEqual(12);
    expect(fallback.popover.left + fallback.popover.width).toBeLessThanOrEqual(390 - 12);
  });
});

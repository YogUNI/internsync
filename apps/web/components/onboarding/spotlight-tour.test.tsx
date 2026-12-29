// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  dispatchTourStart,
  hasCompletedTour,
  markTourCompleted,
  TOUR_STEPS,
} from "@/lib/onboarding/tour";

import { SpotlightTour } from "./spotlight-tour";

vi.mock("next/navigation", () => ({
  usePathname: () => "/beranda",
}));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.useRealTimers();
});

describe("SpotlightTour interactive onboarding (MAT-26C / G1.3)", () => {
  it("opens on manual replay, advances through all 4 steps, supports Kembali & keyboard, and marks done", async () => {
    markTourCompleted();

    render(<SpotlightTour signedIn disableAutoStart />);
    expect(screen.queryByTestId("spotlight-tour-dialog")).toBeNull();

    act(() => {
      dispatchTourStart();
    });

    expect(await screen.findByTestId("spotlight-tour-dialog")).toBeInTheDocument();
    expect(screen.getByTestId("spotlight-step-counter")).toHaveTextContent(
      `1 dari ${TOUR_STEPS.length}`,
    );
    expect(screen.getByTestId("spotlight-skip-btn")).toBeInTheDocument();

    // Advance via Lanjut
    fireEvent.click(screen.getByTestId("spotlight-next-btn"));
    expect(screen.getByTestId("spotlight-step-counter")).toHaveTextContent("2 dari 4");

    // Step back via Kembali
    fireEvent.click(screen.getByTestId("spotlight-prev-btn"));
    expect(screen.getByTestId("spotlight-step-counter")).toHaveTextContent("1 dari 4");

    // Keyboard ArrowRight to final step
    fireEvent.keyDown(document, { key: "ArrowRight" });
    fireEvent.keyDown(document, { key: "ArrowRight" });
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(screen.getByTestId("spotlight-step-counter")).toHaveTextContent("4 dari 4");
    expect(screen.getByTestId("spotlight-next-btn")).toHaveTextContent("Mulai sekarang");

    // Finish tour
    fireEvent.click(screen.getByTestId("spotlight-next-btn"));
    await waitFor(() => {
      expect(screen.queryByTestId("spotlight-tour-dialog")).toBeNull();
    });
    expect(hasCompletedTour()).toBe(true);
  });

  it("closes immediately on Escape or Lewati and persists completion so it never loops", async () => {
    render(<SpotlightTour signedIn disableAutoStart />);

    act(() => {
      dispatchTourStart();
    });
    expect(await screen.findByTestId("spotlight-tour-dialog")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("spotlight-tour-dialog")).toBeNull();
    });
    expect(hasCompletedTour()).toBe(true);
  });

  it("auto-starts once for brand-new signed-in students on /beranda", async () => {
    vi.useFakeTimers();

    render(<SpotlightTour signedIn />);
    expect(screen.queryByTestId("spotlight-tour-dialog")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(700);
    });

    expect(screen.getByTestId("spotlight-tour-dialog")).toBeInTheDocument();
    expect(screen.getByTestId("spotlight-step-counter")).toHaveTextContent("1 dari 4");

    fireEvent.click(screen.getByTestId("spotlight-skip-btn"));
    expect(hasCompletedTour()).toBe(true);
  });
});

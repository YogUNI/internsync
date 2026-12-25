// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  SAMPLE_HIGHLIGHTS,
  SAMPLE_POSTING_TEXT,
} from "@/lib/copy/landing";

import {
  DissectionPreview,
  EligibilitySimulator,
  RoutePreview,
} from "./landing-showcase";

afterEach(cleanup);

describe("Landing interactive showcase components", () => {
  it("computes valid character offsets for every sample highlight", () => {
    expect(SAMPLE_HIGHLIGHTS.length).toBe(4);
    for (const h of SAMPLE_HIGHLIGHTS) {
      expect(h.start).toBeGreaterThanOrEqual(0);
      expect(h.end).toBeGreaterThan(h.start);
      expect(h.end).toBeLessThanOrEqual(SAMPLE_POSTING_TEXT.length);
    }
  });

  it("links requirement cards to evidence highlights in DissectionPreview", () => {
    render(<DissectionPreview />);

    const deadlineCard = screen.getByTestId("preview-field-deadline");
    fireEvent.click(deadlineCard);

    expect(deadlineCard).toHaveAttribute("data-active", "true");
    const mark = document.querySelector('mark[data-highlight-id="deadline"]');
    expect(mark).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("preview-field-benefits")).toHaveTextContent(
      "Kami tidak pernah menebak.",
    );
  });

  it("switches deterministic eligibility results between the two sample profiles", () => {
    render(<EligibilitySimulator />);

    expect(screen.getByTestId("eligibility-banner")).toHaveAttribute(
      "data-tone",
      "ok",
    );
    expect(screen.getByText("Kamu memenuhi syarat")).toBeInTheDocument();

    const profileB = screen.getByRole("button", {
      name: /Profil contoh B/i,
    });
    fireEvent.click(profileB);

    expect(profileB).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("eligibility-banner")).toHaveAttribute(
      "data-tone",
      "danger",
    );
    expect(screen.getByText("Belum memenuhi syarat")).toBeInTheDocument();
  });

  it("updates live task progress when sample tasks are checked in RoutePreview", () => {
    render(<RoutePreview />);

    expect(screen.getByTestId("route-progress-label")).toHaveTextContent(
      "1 dari 3 selesai",
    );

    const checkbox = screen.getByRole("checkbox", {
      name: /Susun 3 contoh tulisan untuk portofolio/i,
    });
    fireEvent.click(checkbox);

    expect(checkbox).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("route-progress-label")).toHaveTextContent(
      "2 dari 3 selesai",
    );
  });
});

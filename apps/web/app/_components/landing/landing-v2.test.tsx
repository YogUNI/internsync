// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  if (typeof globalThis.IntersectionObserver === "undefined") {
    globalThis.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
      root = null;
      rootMargin = "";
      thresholds = [];
    } as unknown as typeof IntersectionObserver;
  }
});

import {
  EXTRACTION_FIELDS_17,
  FAQ_ITEMS,
  INITIAL_LAB_STATE,
  evaluateLabProfile,
} from "@/lib/copy/landing";

import { BeforeAfterSlider } from "./before-after-slider";
import { EligibilityLab } from "./eligibility-lab";
import { FaqSection } from "./faq-section";
import { FieldMarqueeStrip } from "./field-marquee";
import { HeroDissectionStage } from "./hero-dissection-stage";
import { PrivacyFlowSection } from "./privacy-flow";
import { StoryScrollSection } from "./story-scroll";

afterEach(cleanup);

describe("Landing Page v2 sections", () => {
  it("lists all 17 real fields from extraction.schema.json", () => {
    expect(EXTRACTION_FIELDS_17).toHaveLength(17);
    render(<FieldMarqueeStrip />);
    expect(screen.getAllByText("Minimal semester").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getAllByText("Kontak").length).toBeGreaterThanOrEqual(1);
  });

  it("renders HeroDissectionStage and replays on button click", () => {
    render(<HeroDissectionStage />);
    expect(
      screen.getByRole("heading", { level: 1 }),
    ).toHaveTextContent("Tempel lowongan, kami bacakan syaratnya.");
    fireEvent.click(screen.getByRole("button", { name: /Putar ulang/i }));
    expect(screen.getByTestId("hero-dissection-stage")).toBeInTheDocument();
  });

  it("updates BeforeAfterSlider via quick-snap buttons and range slider", () => {
    render(<BeforeAfterSlider />);
    fireEvent.click(screen.getByRole("button", { name: "Hasil bedah" }));
    expect(screen.getByTestId("before-after-value")).toHaveTextContent(
      "14% sebelum",
    );

    const slider = screen.getByTestId("before-after-range");
    fireEvent.change(slider, { target: { value: "80" } });
    expect(screen.getByTestId("before-after-value")).toHaveTextContent(
      "80% sebelum",
    );
  });

  it("switches active real screenshot stage in StoryScrollSection", () => {
    render(<StoryScrollSection />);
    expect(screen.getByTestId("story-active-caption")).toHaveTextContent(
      "Lembar Bedah",
    );

    fireEvent.click(screen.getByTestId("story-stage-papan"));
    expect(screen.getByTestId("story-active-caption")).toHaveTextContent(
      "Papan Lamaran",
    );
  });

  it("evaluates EligibilityLab deterministically on stepper, checkbox, and skill clicks", () => {
    const initial = evaluateLabProfile(INITIAL_LAB_STATE);
    expect(initial.overallTone).toBe("ok");
    expect(initial.passedCount).toBe(4);

    render(<EligibilityLab />);
    expect(screen.getByTestId("eligibility-banner")).toHaveAttribute(
      "data-tone",
      "ok",
    );
    expect(screen.getByTestId("lab-mascot")).toHaveAttribute("data-mood", "ok");

    // Lower semester from 6 -> 4 (fails min_semester >= 5) and switches mascot mood
    const dec = screen.getByRole("button", { name: "Kurangi semester" });
    fireEvent.click(dec);
    fireEvent.click(dec);
    expect(screen.getByTestId("lab-semester-value")).toHaveTextContent("4");
    expect(screen.getByTestId("eligibility-banner")).toHaveAttribute(
      "data-tone",
      "danger",
    );
    expect(screen.getByTestId("lab-mascot")).toHaveAttribute(
      "data-mood",
      "danger",
    );
    expect(screen.getByTestId("lab-passed-count")).toHaveTextContent(
      "3 dari 4 syarat terpenuhi",
    );

    // Uncheck Portofolio -> 2 of 4 passed
    fireEvent.click(screen.getByRole("checkbox", { name: "Portofolio" }));
    expect(screen.getByTestId("lab-passed-count")).toHaveTextContent(
      "2 dari 4 syarat terpenuhi",
    );

    // Enable Rilis media -> all 3 skills matched (100%)
    fireEvent.click(screen.getByRole("button", { name: /Rilis media/i }));
    expect(screen.getByTestId("metric-bar")).toHaveAttribute(
      "aria-valuenow",
      "100",
    );
  });

  it("toggles active privacy lane in PrivacyFlowSection", () => {
    render(<PrivacyFlowSection />);
    expect(screen.getByTestId("privacy-flow-diagram")).toHaveAttribute(
      "data-view",
      "ai",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Apa yang tetap di akunmu?" }),
    );
    expect(screen.getByTestId("privacy-flow-diagram")).toHaveAttribute(
      "data-view",
      "local",
    );
  });

  it("renders all 5 authentic FAQ items and expands clicked question", () => {
    render(<FaqSection />);
    expect(FAQ_ITEMS).toHaveLength(5);
    const trigger = screen.getByRole("button", {
      name: /poster lowongan dari Instagram/i,
    });
    fireEvent.click(trigger);
    expect(
      screen.getByText(/golden set terlebih dulu/i),
    ).toBeInTheDocument();
  });
});

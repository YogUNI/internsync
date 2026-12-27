// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { FAQ_ITEMS } from "@/lib/copy/landing";

import { FaqSection } from "./faq-section";
import { HeroDissectionStage } from "./hero-dissection-stage";
import { StoryScrollSection } from "./story-scroll";

afterEach(cleanup);

describe("Landing Page cinematic office sections", () => {
  it("renders centered cinematic office hero with headline and two working CTAs", () => {
    render(<HeroDissectionStage />);
    expect(screen.getByTestId("hero-dissection-stage")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Siapkan magangmu dengan syarat yang jelas.",
    );
    expect(
      screen.getByRole("link", { name: "Coba bedah lowongan" }),
    ).toHaveAttribute("href", "#tempel-lowongan");
    expect(
      screen.getByRole("link", { name: "Lihat cara kerja" }),
    ).toHaveAttribute("href", "#cara-kerja");
  });

  it("switches active real screenshot stage via segmented pill tabs", () => {
    render(<StoryScrollSection />);
    expect(screen.getByTestId("story-active-caption")).toHaveTextContent(
      "Lembar Bedah",
    );

    fireEvent.click(screen.getByTestId("story-stage-papan"));
    expect(screen.getByTestId("story-active-caption")).toHaveTextContent(
      "Papan Lamaran",
    );
  });

  it("renders all 5 authentic FAQ items and expands clicked question", () => {
    render(<FaqSection />);
    expect(FAQ_ITEMS).toHaveLength(5);
    const trigger = screen.getByRole("button", {
      name: /poster lowongan dari Instagram/i,
    });
    fireEvent.click(trigger);
    expect(screen.getByText(/tab Unggah poster/i)).toBeInTheDocument();
  });
});

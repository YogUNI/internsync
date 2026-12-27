// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { FAQ_ITEMS } from "@/lib/copy/landing";

import { AboutEditorialSection } from "./about-editorial-section";
import { ClosingCtaCard } from "./closing-cta-card";
import { FaqSection } from "./faq-section";
import { HeroDissectionStage } from "./hero-dissection-stage";
import { LandingNavbar } from "./landing-navbar";
import { StoryScrollSection } from "./story-scroll";

beforeAll(() => {
  if (typeof globalThis.IntersectionObserver === "undefined") {
    class MockIntersectionObserver implements IntersectionObserver {
      readonly root: Element | Document | null = null;
      readonly rootMargin = "";
      readonly thresholds: readonly number[] = [];
      disconnect() {}
      observe() {}
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
      unobserve() {}
    }
    globalThis.IntersectionObserver = MockIntersectionObserver;
  }
});

afterEach(cleanup);

describe("Landing Page cinematic office & motion sections", () => {
  it("renders floating frosted navbar with all 5 navigation links", () => {
    render(<LandingNavbar />);
    const nav = screen.getByTestId("landing-navbar");
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tentang" })).toHaveAttribute(
      "href",
      "#tentang",
    );
    expect(screen.getByRole("link", { name: "Cara kerja" })).toHaveAttribute(
      "href",
      "#cara-kerja",
    );
    expect(screen.getByRole("link", { name: "Coba bedah" })).toHaveAttribute(
      "href",
      "#coba-bedah",
    );
    expect(screen.getByRole("link", { name: "Tanya jawab" })).toHaveAttribute(
      "href",
      "#pertanyaan",
    );
    expect(screen.getByRole("link", { name: "Privasi" })).toHaveAttribute(
      "href",
      "/privasi",
    );
  });

  it("renders centered cinematic office hero with Sora contrast headline and two CTAs", () => {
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

  it("renders interactive 01/02/03 editorial pillars in Tentang section", () => {
    render(<AboutEditorialSection />);
    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByText("02")).toBeInTheDocument();
    expect(screen.getByText("03")).toBeInTheDocument();
    expect(
      screen.getByText("Syarat jelas beserta kutipannya"),
    ).toBeInTheDocument();
  });

  it("switches active real screenshot stage via sliding pill tabs", () => {
    render(<StoryScrollSection />);
    expect(screen.getByTestId("story-active-caption")).toHaveTextContent(
      "Lembar Bedah",
    );

    fireEvent.click(screen.getByTestId("story-stage-papan"));
    expect(screen.getByTestId("story-active-caption")).toHaveTextContent(
      "Papan Lamaran",
    );
  });

  it("renders all 5 authentic FAQ items and smoothly toggles clicked question", () => {
    render(<FaqSection />);
    expect(FAQ_ITEMS).toHaveLength(5);
    const trigger = screen.getByRole("button", {
      name: /poster lowongan dari Instagram/i,
    });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/tab Unggah poster/i)).toBeInTheDocument();
  });

  it("renders closing CTA card with working anchor and login links", () => {
    render(<ClosingCtaCard />);
    expect(
      screen.getByRole("link", { name: "Coba bedah lowongan" }),
    ).toHaveAttribute("href", "#tempel-lowongan");
    expect(
      screen.getByRole("link", { name: "Masuk ke akun" }),
    ).toHaveAttribute("href", "/masuk");
  });
});

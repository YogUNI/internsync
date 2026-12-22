// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { privacyCopy } from "@/lib/copy/privacy";

import PrivasiPage from "./page";

afterEach(() => {
  cleanup();
});

describe("PrivasiPage", () => {
  it("renders the title, every section heading and the contact block", () => {
    render(<PrivasiPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: privacyCopy.title }),
    ).toBeInTheDocument();

    for (const section of privacyCopy.sections) {
      expect(
        screen.getByRole("heading", { level: 2, name: section.title }),
      ).toBeInTheDocument();
    }

    expect(
      screen.getByRole("heading", { level: 2, name: privacyCopy.contact.title }),
    ).toBeInTheDocument();

    const contact = screen.getByRole("link", {
      name: new RegExp(privacyCopy.contact.linkLabel, "i"),
    });
    expect(contact).toHaveAttribute("href", privacyCopy.contact.linkHref);
  });

  it("links to the in-page table of contents", () => {
    render(<PrivasiPage />);
    const nav = screen.getByRole("navigation", { name: "Isi halaman" });
    expect(nav.querySelectorAll("a")).toHaveLength(
      privacyCopy.sections.length + 1,
    );
  });
});
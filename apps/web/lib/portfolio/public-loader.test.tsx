// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PublicPortfolioToolbar } from "@/app/p/[slug]/_components/public-portfolio-toolbar";
import { ToastProvider } from "@/components/ui/toast";
import {
  buildPortfolioFromProfile,
  buildPortfolioPdfTitle,
  sanitizePublicPortfolio,
  triggerPortfolioVectorPdfPrint,
} from "@/lib/portfolio";
import {
  buildPortfolioMetadata,
  loadPublishedPortfolioBySlug,
} from "@/lib/portfolio/public-loader";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Public Portfolio Metadata & Loader (G3.3 / MAT-28C)", () => {
  it("builds clean OpenGraph & Twitter metadata for published portfolios", () => {
    const draft = buildPortfolioFromProfile({
      profile: {
        display_name: "Nadia Putri",
        program_name: "Desain Komunikasi Visual",
        gpa: 3.92,
      },
    });
    const pub = sanitizePublicPortfolio(draft);
    const meta = buildPortfolioMetadata(pub);

    expect(meta.title).toBe("Nadia Putri | Portofolio INTERNSYNC");
    expect(String(meta.description)).not.toContain("3,92");
    expect(String(meta.description)).not.toContain("3.92");
    expect(meta.openGraph?.title).toBe("Nadia Putri | Portofolio INTERNSYNC");
    expect(meta.openGraph?.siteName).toBe("INTERNSYNC");
    expect(meta.robots).toEqual({ index: true, follow: true });
  });

  it("returns noindex metadata when portfolio is null (draft or not found)", () => {
    const meta = buildPortfolioMetadata(null);
    expect(meta.title).toBe("Portofolio tidak ditemukan | INTERNSYNC");
    expect(meta.robots).toEqual({ index: false, follow: false });
  });

  it("rejects reserved or malformed slugs before querying Supabase", async () => {
    expect(await loadPublishedPortfolioBySlug("beranda")).toBeNull();
    expect(await loadPublishedPortfolioBySlug("ab")).toBeNull();
    expect(await loadPublishedPortfolioBySlug("BAD--SLUG")).toBeNull();
  });
});

describe("Vector PDF Print Helper & Public Toolbar (G3.3 / MAT-28C)", () => {
  it("builds safe filename title and restores document.title after printing", () => {
    document.title = "INTERNSYNC";
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    expect(
      buildPortfolioPdfTitle({ slug: "nadia-putri", display_name: "Nadia Putri" }),
    ).toBe("portofolio-nadia-putri-internsync");

    const ok = triggerPortfolioVectorPdfPrint({
      slug: "nadia-putri",
      display_name: "Nadia Putri",
    });
    expect(ok).toBe(true);
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(document.title).toBe("portofolio-nadia-putri-internsync");

    window.dispatchEvent(new Event("afterprint"));
    expect(document.title).toBe("INTERNSYNC");
  });

  it("renders PublicPortfolioToolbar actions (Unduh PDF, Unduh PPTX, Salin tautan, Buat milikmu)", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const draft = buildPortfolioFromProfile({
      profile: { display_name: "Nadia Putri", program_name: "DKV" },
    });
    const pub = sanitizePublicPortfolio(draft);

    render(
      <ToastProvider>
        <PublicPortfolioToolbar portfolio={pub} />
      </ToastProvider>,
    );

    expect(screen.getByText("/p/nadia-putri")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Buat milikmu/i })).toHaveAttribute(
      "href",
      "/portofolio",
    );
    expect(screen.getByRole("button", { name: /Unduh PPTX/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Unduh PDF/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });
});

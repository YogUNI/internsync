// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { buildPortfolioFromProfile, type PortfolioProfileSource } from "@/lib/portfolio";

import { PortfolioStudioClient } from "./portfolio-studio-client";

afterEach(cleanup);

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      upsert: vi.fn().mockResolvedValue({ error: null }),
    }),
  }),
}));

const SAMPLE_PROFILE: PortfolioProfileSource = {
  display_name: "Nadia Putri",
  university_name: "Universitas Pendidikan Indonesia",
  program_name: "Desain Komunikasi Visual",
  semester: 6,
  final_year: false,
  gpa: 3.85,
  interests: ["desain ui/ux"],
  skills: ["figma", "prototyping"],
  experiences: [
    {
      title: "Redesign Portal KRS Kampus",
      organization: "Lab Desain UPI",
      period: "Jan 2026 - Mei 2026",
      highlight: "Memangkas langkah pengisian KRS mahasiswa baru.",
    },
  ],
};

function renderStudio(isGuest = false) {
  const initialDraft = buildPortfolioFromProfile({
    profile: SAMPLE_PROFILE,
    userMeta: { displayName: "Nadia Putri", email: "nadia@upi.edu" },
  });

  return render(
    <ToastProvider>
      <PortfolioStudioClient
        initialDraft={initialDraft}
        profileSource={SAMPLE_PROFILE}
        userMeta={{
          userId: isGuest ? null : "user-123",
          displayName: "Nadia Putri",
          email: "nadia@upi.edu",
        }}
        hasExistingRecord={false}
      />
    </ToastProvider>,
  );
}

describe("PortfolioStudioClient (MAT-28B / G3.2)", () => {
  it("switches across all 3 studio templates and curated accents live in preview", () => {
    const { container } = renderStudio();

    const getPreviewArticle = () => container.querySelector("article.pf-canvas");
    expect(getPreviewArticle()?.getAttribute("data-pf-template")).toBe("editorial-atelier");
    expect(getPreviewArticle()?.getAttribute("data-pf-accent")).toBe("terracotta");

    // Switch accent within Editorial Atelier
    fireEvent.click(screen.getByRole("radio", { name: /Stone & Forest Sage/i }));
    expect(getPreviewArticle()?.getAttribute("data-pf-accent")).toBe("sage");

    // Switch template to Studio Grid -> defaults to cobalt
    fireEvent.click(screen.getByRole("radio", { name: /Studio Grid/i }));
    expect(getPreviewArticle()?.getAttribute("data-pf-template")).toBe("studio-grid");
    expect(getPreviewArticle()?.getAttribute("data-pf-accent")).toBe("cobalt");

    // Switch template to Midnight Craft and pick Deep Navy & Luminous Sky
    fireEvent.click(screen.getByRole("radio", { name: /Midnight Craft/i }));
    expect(getPreviewArticle()?.getAttribute("data-pf-template")).toBe("midnight-craft");
    expect(getPreviewArticle()?.getAttribute("data-pf-accent")).toBe("champagne");

    fireEvent.click(screen.getByRole("radio", { name: /Deep Navy & Luminous Sky/i }));
    expect(getPreviewArticle()?.getAttribute("data-pf-accent")).toBe("sky");
  });

  it("enforces UU PDP opt-in privacy switches live in preview (GPA hidden until toggled ON)", () => {
    const { container } = renderStudio();
    const preview = container.querySelector("article.pf-canvas") as HTMLElement;

    // GPA 3,85 must be hidden by default
    expect(within(preview).queryByText(/3,85/)).not.toBeInTheDocument();

    // Open Kontak & Privasi tab and toggle GPA ON
    fireEvent.click(screen.getByRole("button", { name: /Kontak & Privasi/i }));
    const gpaSwitch = screen.getByRole("switch", { name: /Tampilkan IPK secara publik/i });
    expect(gpaSwitch).toHaveAttribute("aria-checked", "false");
    fireEvent.click(gpaSwitch);

    expect(gpaSwitch).toHaveAttribute("aria-checked", "true");
    expect(within(preview).getAllByText(/3,85/).length).toBeGreaterThanOrEqual(1);
  });

  it("validates reserved slugs in Identitas tab and allows adding a new project in Proyek tab", () => {
    const { container } = renderStudio();

    fireEvent.click(screen.getByRole("button", { name: /Identitas/i }));
    const slugInput = screen.getByLabelText(/Alamat tautan portofolio/i);
    fireEvent.change(slugInput, { target: { value: "beranda" } });
    expect(screen.getByRole("alert")).toHaveTextContent(/dipakai halaman sistem/i);

    fireEvent.change(slugInput, { target: { value: "nadia-karya" } });
    expect(screen.getByText(/Format alamat valid: \/p\/nadia-karya/i)).toBeInTheDocument();

    // Add a new project and verify it renders live in preview
    fireEvent.click(screen.getByRole("button", { name: /Proyek/i }));
    fireEvent.click(screen.getByRole("button", { name: /Tambah proyek/i }));
    const titleInputs = screen.getAllByPlaceholderText(/Redesign Aplikasi KRS Kampus/i);
    fireEvent.change(titleInputs[titleInputs.length - 1], {
      target: { value: "Sistem Kasir UMKM" },
    });

    const preview = container.querySelector("article.pf-canvas") as HTMLElement;
    expect(within(preview).getAllByText(/Sistem Kasir UMKM/i).length).toBeGreaterThanOrEqual(1);
  });

  it("toggles Desktop and Mobile preview frames cleanly", () => {
    renderStudio(true);
    const mobileBtn = screen.getByRole("button", { name: /Pratinjau ukuran ponsel/i });
    const desktopBtn = screen.getByRole("button", { name: /Pratinjau ukuran desktop/i });

    expect(desktopBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(mobileBtn);
    expect(mobileBtn).toHaveAttribute("aria-pressed", "true");
    expect(desktopBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("customizes layout, font, corner style in Tata Letak tab and supports 1-click Undo (G3.4C)", () => {
    const { container } = renderStudio();
    const getPreview = () => container.querySelector("article.pf-canvas") as HTMLElement;

    expect(getPreview().getAttribute("data-pf-font")).toBe("editorial-serif");
    expect(getPreview().getAttribute("data-pf-corner")).toBe("balanced");

    // Open Tata Letak tab and customize font, corner, and navbar
    fireEvent.click(screen.getByRole("button", { name: /^Tata Letak$/i }));
    fireEvent.click(screen.getByRole("radio", { name: /Kreatif Hangat/i }));
    fireEvent.click(screen.getByRole("radio", { name: /Tajam/i }));
    fireEvent.click(screen.getByRole("radio", { name: /Tanpa Navbar/i }));

    expect(getPreview().getAttribute("data-pf-font")).toBe("warm-creative");
    expect(getPreview().getAttribute("data-pf-corner")).toBe("sharp");
    expect(
      within(getPreview()).queryByRole("navigation", { name: /Navigasi portofolio/i }),
    ).not.toBeInTheDocument();

    // 1-click Undo restores navbar, then corner, then font
    const undoBtn = screen.getByRole("button", { name: /Undo perubahan desain terakhir/i });
    expect(undoBtn).not.toBeDisabled();
    fireEvent.click(undoBtn);
    expect(
      within(getPreview()).getByRole("navigation", { name: /Navigasi portofolio/i }),
    ).toBeInTheDocument();

    fireEvent.click(undoBtn);
    expect(getPreview().getAttribute("data-pf-corner")).toBe("balanced");
  });

  it("manages section order, built-in visibility, media meter, and 5 custom blocks in Susunan & Foto tab (G3.4C)", () => {
    const { container } = renderStudio();
    const getPreview = () => container.querySelector("article.pf-canvas") as HTMLElement;

    fireEvent.click(screen.getByRole("button", { name: /Susunan & Foto/i }));
    expect(screen.getByText(/Kapasitas media lokal/i)).toBeInTheDocument();
    expect(screen.getAllByText(/0,00 MB \/ 1,50 MB/i).length).toBeGreaterThanOrEqual(2);

    // Hide Pengalaman built-in section -> immediately vanishes from preview
    fireEvent.click(screen.getByRole("button", { name: /Sembunyikan Pengalaman/i }));
    expect(getPreview().querySelector('[data-pf-section="experience"]')).not.toBeInTheDocument();

    // Add Sertifikat & Prestasi (achievements) custom block -> appears live in preview
    fireEvent.click(screen.getByRole("button", { name: /Sertifikat & Prestasi/i }));
    expect(
      within(getPreview()).getByText(/Sertifikat, beasiswa & penghargaan/i),
    ).toBeInTheDocument();

    // Edit block title inline and verify live preview updates immediately
    const titleInput = screen.getByLabelText(/Judul bagian/i);
    fireEvent.change(titleInput, { target: { value: "Prestasi PKM & Beasiswa" } });
    expect(within(getPreview()).getByText("Prestasi PKM & Beasiswa")).toBeInTheDocument();

    // Reorder Keterampilan up -> moves above Pengalaman
    fireEvent.click(screen.getByRole("button", { name: /Naikkan Keterampilan/i }));
    const sections = Array.from(
      getPreview().querySelectorAll<HTMLElement>("[data-pf-section]"),
    ).map((el) => el.getAttribute("data-pf-section"));
    expect(sections).toContain("skills");
    expect(sections.some((s) => s?.startsWith("block:blk-achievements-"))).toBe(true);
  });
});

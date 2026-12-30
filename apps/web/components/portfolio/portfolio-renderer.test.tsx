// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  applyPortfolioDesignPatch,
  buildPortfolioFromProfile,
  PORTFOLIO_CORNER_STYLES,
  PORTFOLIO_EXPERIENCE_STYLES,
  PORTFOLIO_FONT_PAIRS,
  PORTFOLIO_FOOTER_STYLES,
  PORTFOLIO_HERO_STYLES,
  PORTFOLIO_NAVBAR_STYLES,
  PORTFOLIO_PROJECTS_STYLES,
  PORTFOLIO_SKILLS_STYLES,
  PORTFOLIO_TEMPLATE_IDS,
  sanitizePublicPortfolio,
  type PortfolioCustomBlock,
} from "@/lib/portfolio";

import { PortfolioRenderer } from "./portfolio-renderer";

afterEach(cleanup);

const SAMPLE_TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

function buildRichDraft() {
  const draft = buildPortfolioFromProfile({
    profile: {
      display_name: "Nadia Putri",
      university_name: "Universitas Pendidikan Indonesia",
      program_name: "Desain Komunikasi Visual",
      semester: 6,
      final_year: false,
      gpa: 3.88,
      interests: ["desain ui/ux"],
      skills: ["Figma", "Prototyping", "Desain Editorial", "Riset Pengguna"],
      experiences: [
        {
          title: "Desainer Produk Magang",
          organization: "Studio Kreatif Bandung",
          period: "Jan 2026 - Jun 2026",
          highlight: "Merancang sistem komponen UI untuk 3 aplikasi mitra UMKM.",
        },
        {
          title: "Ketua Divisi Publikasi",
          organization: "HIMA DKV",
          period: "2025 - 2026",
          highlight: "Memimpin tim 8 orang untuk pameran desain tahunan.",
        },
      ],
    },
  });

  draft.projects = [
    {
      id: "p1",
      title: "Redesign Portal KRS Kampus",
      role: "UI/UX Designer",
      period: "2026",
      summary: "Menyederhanakan alur pengisian KRS dari 7 langkah menjadi 3 langkah.",
      impact: "Waktu pengisian turun 42%",
      tags: ["Figma", "UX Research"],
      links: [{ label: "Figma", url: "https://figma.com/file/krs-demo" }],
      cover_data_url: SAMPLE_TINY_PNG,
    },
    {
      id: "p2",
      title: "Identitas Visual Festival Kopi",
      role: "Brand Designer",
      period: "2025",
      summary: "Merancang poster, buku panduan, dan sistem papan arah acara.",
      impact: "Dihadiri 1.200 pengunjung",
      tags: ["Branding", "Editorial"],
      links: [{ label: "Behance", url: "https://behance.net/nadia-demo" }],
      cover_data_url: null,
    },
  ];
  draft.public_contacts.linkedin = "https://linkedin.com/in/nadia-putri";

  const blocks: PortfolioCustomBlock[] = [
    {
      id: "blk-galeri-1",
      kind: "photo-grid",
      eyebrow: "Galeri",
      title: "Dokumentasi Pameran",
      body: "Potret proses kerja langsung di ruang pamer.",
      align: "left",
      images: [
        { id: "i1", data_url: SAMPLE_TINY_PNG, caption: "Sesi uji prototipe", alt: "Uji prototipe" },
        { id: "i2", data_url: SAMPLE_TINY_PNG, caption: "Presentasi hasil riset", alt: "Presentasi riset" },
      ],
      achievements: [],
    },
    {
      id: "blk-cerita-1",
      kind: "photo-split",
      eyebrow: "Di balik layar",
      title: "Cara kerjaku menyelesaikan masalah",
      body: "Selalu mulai dari wawancara singkat dengan pengguna nyata sebelum menggambar wireframe.",
      align: "right",
      images: [
        { id: "i3", data_url: SAMPLE_TINY_PNG, caption: "Sketsa awal", alt: "Sketsa kertas" },
      ],
      achievements: [],
    },
    {
      id: "blk-banner-1",
      kind: "spotlight-banner",
      eyebrow: "Sorotan utama",
      title: "Pameran Karya Mahasiswa 2026",
      body: "Menampilkan 12 proyek sosial dan inovasi layanan publik kampus.",
      align: "left",
      images: [
        { id: "i4", data_url: SAMPLE_TINY_PNG, caption: "Aula Utama", alt: "Banner pameran" },
      ],
      achievements: [],
    },
    {
      id: "blk-kutipan-1",
      kind: "quote-manifesto",
      eyebrow: "Prinsip",
      title: "Desain yang baik membuat orang langsung paham tanpa membaca manual.",
      body: "Komitmenku di setiap kolaborasi tim magang.",
      align: "left",
      images: [],
      achievements: [],
    },
    {
      id: "blk-prestasi-1",
      kind: "achievements",
      eyebrow: "Prestasi",
      title: "Sertifikat & Penghargaan",
      body: "",
      align: "left",
      images: [],
      achievements: [
        {
          id: "ach-1",
          title: "Juara 1 PKM-KI Nasional",
          issuer: "Belmawa Kemendikbudristek",
          year: "2026",
          credential_url: "https://simbelmawa.kemdikbud.go.id/bukti",
          image_data_url: SAMPLE_TINY_PNG,
        },
      ],
    },
  ];

  draft.custom_blocks = blocks;
  draft.layout_config.section_order = [
    "projects",
    "block:blk-galeri-1",
    "experience",
    "block:blk-cerita-1",
    "block:blk-banner-1",
    "skills",
    "block:blk-kutipan-1",
    "block:blk-prestasi-1",
  ];
  return draft;
}

describe("Unified Modular PortfolioRenderer (G3.4B / MAT-28E2)", () => {
  it("applies data-pf-template, data-pf-accent, data-pf-font, data-pf-corner and renders all 5 custom block kinds with lazy images", () => {
    const draft = applyPortfolioDesignPatch(buildRichDraft(), {
      template_id: "midnight-craft",
      accent_theme: "sky",
      font_pair: "warm-creative",
      corner_style: "soft",
    }).draft;

    const { container } = render(<PortfolioRenderer portfolio={sanitizePublicPortfolio(draft)} />);
    const root = container.querySelector("article.pf-canvas") as HTMLElement;

    expect(root.getAttribute("data-pf-template")).toBe("midnight-craft");
    expect(root.getAttribute("data-pf-accent")).toBe("sky");
    expect(root.getAttribute("data-pf-font")).toBe("warm-creative");
    expect(root.getAttribute("data-pf-corner")).toBe("soft");

    // Auto-scroll section anchors exist for built-ins, hero, footer, and all 5 custom blocks
    expect(container.querySelector('[data-pf-section="hero"]')).toBeInTheDocument();
    expect(container.querySelector('[data-pf-section="projects"]')).toBeInTheDocument();
    expect(container.querySelector('[data-pf-section="experience"]')).toBeInTheDocument();
    expect(container.querySelector('[data-pf-section="skills"]')).toBeInTheDocument();
    expect(container.querySelector('[data-pf-section="footer"]')).toBeInTheDocument();
    expect(container.querySelector('[data-pf-section="block:blk-galeri-1"]')).toBeInTheDocument();
    expect(container.querySelector('[data-pf-section="block:blk-cerita-1"]')).toBeInTheDocument();
    expect(container.querySelector('[data-pf-section="block:blk-banner-1"]')).toBeInTheDocument();
    expect(container.querySelector('[data-pf-section="block:blk-kutipan-1"]')).toBeInTheDocument();
    expect(container.querySelector('[data-pf-section="block:blk-prestasi-1"]')).toBeInTheDocument();

    // Verify achievements content & verified external link
    expect(screen.getByText("Juara 1 PKM-KI Nasional")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Lihat bukti sertifikat/i })).toHaveAttribute(
      "href",
      "https://simbelmawa.kemdikbud.go.id/bukti",
    );

    // Every below-the-fold project & custom block image has loading="lazy" and decoding="async"
    const allImgs = Array.from(container.querySelectorAll("img"));
    expect(allImgs.length).toBeGreaterThanOrEqual(6);
    for (const img of allImgs) {
      expect(img).toHaveAttribute("loading", "lazy");
      expect(img).toHaveAttribute("decoding", "async");
    }
  });

  it("omits hidden sections and removes dead links from the navbar automatically", () => {
    const draft = applyPortfolioDesignPatch(buildRichDraft(), {
      hidden_sections: ["experience", "skills"],
      navbar_style: "minimal",
      show_marquee: false,
    }).draft;

    const { container } = render(<PortfolioRenderer portfolio={sanitizePublicPortfolio(draft)} />);

    expect(container.querySelector('[data-pf-section="experience"]')).not.toBeInTheDocument();
    expect(container.querySelector('[data-pf-section="skills"]')).not.toBeInTheDocument();
    expect(container.querySelector(".pf-marquee-track")).not.toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: /Navigasi portofolio/i });
    expect(nav.querySelector('a[href="#pf-projects"]')).toBeInTheDocument();
    expect(nav.querySelector('a[href="#pf-experience"]')).not.toBeInTheDocument();
    expect(nav.querySelector('a[href="#pf-skills"]')).not.toBeInTheDocument();
    expect(nav.querySelector('a[href="#pf-contact"]')).toBeInTheDocument();
  });

  it("respects custom section_order in DOM sequence and hides navbar cleanly when navbar_style='hidden'", () => {
    const draft = applyPortfolioDesignPatch(buildRichDraft(), {
      navbar_style: "hidden",
      section_order: ["skills", "block:blk-prestasi-1", "projects", "experience"],
    }).draft;

    const { container } = render(<PortfolioRenderer portfolio={sanitizePublicPortfolio(draft)} />);
    expect(screen.queryByRole("navigation", { name: /Navigasi portofolio/i })).not.toBeInTheDocument();

    const orderedSections = Array.from(
      container.querySelectorAll<HTMLElement>("[data-pf-section]"),
    ).map((el) => el.getAttribute("data-pf-section"));

    expect(orderedSections[0]).toBe("hero");
    expect(orderedSections[1]).toBe("skills");
    expect(orderedSections[2]).toBe("block:blk-prestasi-1");
    expect(orderedSections[3]).toBe("projects");
    expect(orderedSections[4]).toBe("experience");
    expect(orderedSections[orderedSections.length - 1]).toBe("footer");
  });

  it("renders every single modular variant cleanly without runtime errors across all 3 templates", () => {
    const base = buildRichDraft();
    const maxLen = Math.max(
      PORTFOLIO_TEMPLATE_IDS.length,
      PORTFOLIO_NAVBAR_STYLES.length,
      PORTFOLIO_HERO_STYLES.length,
      PORTFOLIO_FONT_PAIRS.length,
      PORTFOLIO_CORNER_STYLES.length,
      PORTFOLIO_PROJECTS_STYLES.length,
      PORTFOLIO_EXPERIENCE_STYLES.length,
      PORTFOLIO_SKILLS_STYLES.length,
      PORTFOLIO_FOOTER_STYLES.length,
    );

    for (let i = 0; i < maxLen; i += 1) {
      const patched = applyPortfolioDesignPatch(base, {
        template_id: PORTFOLIO_TEMPLATE_IDS[i % PORTFOLIO_TEMPLATE_IDS.length],
        navbar_style: PORTFOLIO_NAVBAR_STYLES[i % PORTFOLIO_NAVBAR_STYLES.length],
        hero_style: PORTFOLIO_HERO_STYLES[i % PORTFOLIO_HERO_STYLES.length],
        font_pair: PORTFOLIO_FONT_PAIRS[i % PORTFOLIO_FONT_PAIRS.length],
        corner_style: PORTFOLIO_CORNER_STYLES[i % PORTFOLIO_CORNER_STYLES.length],
        projects_style: PORTFOLIO_PROJECTS_STYLES[i % PORTFOLIO_PROJECTS_STYLES.length],
        experience_style: PORTFOLIO_EXPERIENCE_STYLES[i % PORTFOLIO_EXPERIENCE_STYLES.length],
        skills_style: PORTFOLIO_SKILLS_STYLES[i % PORTFOLIO_SKILLS_STYLES.length],
        footer_style: PORTFOLIO_FOOTER_STYLES[i % PORTFOLIO_FOOTER_STYLES.length],
      }).draft;

      const { unmount } = render(
        <PortfolioRenderer portfolio={sanitizePublicPortfolio(patched)} compact={i % 2 === 1} />,
      );
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Nadia/i);
      unmount();
    }
  });
});

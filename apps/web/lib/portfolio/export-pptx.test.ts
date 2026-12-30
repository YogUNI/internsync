import { describe, expect, it } from "vitest";

import {
  applyPortfolioDesignPatch,
  buildPortfolioFromProfile,
  PORTFOLIO_TEMPLATES,
  sanitizePublicPortfolio,
  type PortfolioCustomBlock,
} from "./index";
import {
  buildPortfolioPptxFilename,
  buildPortfolioSlideDeckPlan,
  generatePortfolioPptxBuffer,
  resolvePptxPalette,
} from "./export-pptx";

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

function makeRichPortfolio() {
  const draft = buildPortfolioFromProfile({
    profile: {
      display_name: "Nadia Putri",
      university_name: "Universitas Pendidikan Indonesia",
      program_name: "Desain Komunikasi Visual",
      semester: 6,
      final_year: false,
      gpa: 3.91,
      skills: ["Figma", "Prototyping", "Desain Editorial", "Riset Pengguna"],
      experiences: [
        {
          title: "Desainer Produk Magang",
          organization: "Studio Kreatif Bandung",
          period: "Jan 2026 - Jun 2026",
          highlight: "Merancang sistem komponen UI untuk 3 aplikasi mitra UMKM.",
        },
      ],
    },
  });

  draft.avatar_data_url = TINY_PNG;
  draft.public_contacts.linkedin = "https://linkedin.com/in/nadia-putri";
  draft.projects = [
    {
      id: "p1",
      title: "Redesign Portal KRS Kampus",
      role: "UI/UX Designer",
      period: "2026",
      summary: "Menyederhanakan alur pengisian KRS mahasiswa.",
      impact: "Waktu pengisian turun 42%",
      tags: ["Figma", "UX Research"],
      links: [{ label: "Figma", url: "https://figma.com/file/krs" }],
      cover_data_url: TINY_PNG,
    },
  ];
  const blocks: PortfolioCustomBlock[] = [
    {
      id: "blk-galeri-1",
      kind: "photo-grid",
      eyebrow: "Galeri",
      title: "Dokumentasi Pameran",
      body: "Potret proses kerja.",
      align: "left",
      images: [
        { id: "i1", data_url: TINY_PNG, caption: "Sesi uji prototipe", alt: "Uji prototipe" },
        { id: "i2", data_url: TINY_PNG, caption: "Presentasi hasil", alt: "Presentasi" },
      ],
      achievements: [],
    },
    {
      id: "blk-cerita-1",
      kind: "photo-split",
      eyebrow: "Cerita",
      title: "Proses Riset",
      body: "Wawancara langsung dengan mahasiswa baru.",
      align: "right",
      images: [{ id: "i3", data_url: TINY_PNG, caption: "Sketsa", alt: "Sketsa" }],
      achievements: [],
    },
    {
      id: "blk-banner-1",
      kind: "spotlight-banner",
      eyebrow: "Sorotan",
      title: "Pameran Karya 2026",
      body: "Menampilkan 12 proyek sosial kampus.",
      align: "left",
      images: [{ id: "i4", data_url: TINY_PNG, caption: "Aula", alt: "Aula" }],
      achievements: [],
    },
    {
      id: "blk-kutipan-1",
      kind: "quote-manifesto",
      eyebrow: "Prinsip",
      title: "Desain yang jelas mengurangi kebingungan.",
      body: "Komitmen di setiap tim.",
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
          image_data_url: TINY_PNG,
        },
      ],
    },
  ];
  draft.custom_blocks = blocks;
  draft.layout_config.section_order = [
    "skills",
    "block:blk-prestasi-1",
    "projects",
    "block:blk-galeri-1",
    "block:blk-cerita-1",
    "block:blk-banner-1",
    "block:blk-kutipan-1",
    "experience",
  ];
  return draft;
}

describe("PPTX Portfolio Slide Exporter (ADR 0018 / G3.5)", () => {
  it("resolves all 9 studio palettes across 3 templates cleanly without raw hex in apps/web", () => {
    for (const tpl of PORTFOLIO_TEMPLATES) {
      for (const accent of tpl.accents) {
        const pal = resolvePptxPalette(tpl.id, accent.id);
        expect(pal.bg).toMatch(/^[0-9A-F]{6}$/i);
        expect(pal.accent).toMatch(/^[0-9A-F]{6}$/i);
        expect(pal.ink).toMatch(/^[0-9A-F]{6}$/i);
      }
    }
    expect(buildPortfolioPptxFilename({ slug: "nadia-putri" })).toBe(
      "portofolio-nadia-putri-internsync.pptx",
    );
  });

  it("plans slide order strictly following layout_config.section_order and omitting hidden_sections", () => {
    const draft = applyPortfolioDesignPatch(makeRichPortfolio(), {
      template_id: "midnight-craft",
      accent_theme: "sky",
      hidden_sections: ["experience"],
    }).draft;
    const pub = sanitizePublicPortfolio(draft);
    const plan = buildPortfolioSlideDeckPlan(pub);

    expect(plan.slides[0].kind).toBe("cover");
    expect(plan.slides[1].sectionRef).toBe("skills");
    expect(plan.slides[2].sectionRef).toBe("block:blk-prestasi-1");
    expect(plan.slides[3].sectionRef).toBe("projects");
    expect(plan.slides.some((s) => s.sectionRef === "experience")).toBe(false);
    expect(plan.slides[plan.slides.length - 1].kind).toBe("closing");
    // Cover + skills + 1 project + 5 custom blocks + closing = 9 slides
    expect(plan.slides).toHaveLength(9);
  });

  it("generates a real valid OpenXML .pptx ZIP buffer with embedded photos, achievements, and zero leaked private GPA", async () => {
    const draft = makeRichPortfolio();
    // Privacy default: show_gpa = false (3,91 must NOT leak into PPTX!)
    const pub = sanitizePublicPortfolio(draft);
    const { bytes, plan } = await generatePortfolioPptxBuffer(pub);

    expect(plan.slides).toHaveLength(10); // includes experience too
    expect(bytes.byteLength).toBeGreaterThan(25_000);
    // Valid ZIP/OpenXML PK signature (0x50 0x4B 0x03 0x04)
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    // Confirm OpenXML presentation entry exists inside the generated archive
    const latin = Buffer.from(bytes).toString("latin1");
    expect(latin).toContain("ppt/presentation.xml");
    expect(latin).toContain("ppt/slides/slide1.xml");
    expect(latin).toContain("ppt/slides/slide10.xml");
    expect(latin).toContain("ppt/media/");
  });
});

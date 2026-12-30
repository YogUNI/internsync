import { describe, expect, it } from "vitest";

import {
  addCustomBlock,
  applyPortfolioDesignPatch,
  buildPortfolioFromProfile,
  createStarterCustomBlock,
  estimateDataUrlBytes,
  estimatePortfolioMediaBytes,
  formatMediaSizeMb,
  getDefaultLayoutConfig,
  MAX_CUSTOM_BLOCKS,
  MAX_PORTFOLIO_TOTAL_MEDIA_BYTES,
  MAX_TOTAL_BLOCK_IMAGES,
  parseCustomBlocks,
  parsePortfolioRow,
  PORTFOLIO_BLOCK_KINDS,
  removeCustomBlock,
  reorderPortfolioSection,
  resolveLayoutConfig,
  sanitizePublicPortfolio,
  toggleBuiltinSectionVisibility,
  type PortfolioCustomBlock,
} from "./index";

function makeBase64Image(decodedByteCount: number, mime: "image/webp" | "image/jpeg" | "image/png" = "image/webp"): string {
  // Base64 encodes 3 raw bytes into 4 ASCII chars.
  const tripletCount = Math.ceil(decodedByteCount / 3);
  const payload = "A".repeat(tripletCount * 4);
  return `data:${mime};base64,${payload}`;
}

describe("modular portfolio layout defaults & backward-compatibility (G3.4A)", () => {
  it("maps empty or legacy '{}' layout_config cleanly to each template's studio defaults", () => {
    const editorial = resolveLayoutConfig("editorial-atelier", {}, []);
    expect(editorial).toEqual({
      navbar_style: "minimal",
      hero_style: "split-arch",
      font_pair: "editorial-serif",
      corner_style: "balanced",
      projects_style: "gallery-alternating",
      experience_style: "ledger",
      skills_style: "pills",
      footer_style: "inverted-curve",
      show_marquee: true,
      section_order: ["projects", "experience", "skills"],
      hidden_sections: [],
    });

    const swiss = resolveLayoutConfig("studio-grid", undefined, []);
    expect(swiss.hero_style).toBe("swiss-card");
    expect(swiss.corner_style).toBe("sharp");
    expect(swiss.skills_style).toBe("matrix-grid");
    expect(swiss.footer_style).toBe("card-cta");

    const midnight = resolveLayoutConfig("midnight-craft", { navbar_style: "unknown-value" }, []);
    expect(midnight.navbar_style).toBe("floating-pill");
    expect(midnight.hero_style).toBe("cutout-showcase");
    expect(midnight.corner_style).toBe("soft");
    expect(midnight.experience_style).toBe("timeline");
  });

  it("prunes dangling custom block refs and preserves every built-in & active block in section_order", () => {
    const block = createStarterCustomBlock("photo-grid");
    const resolved = resolveLayoutConfig(
      "editorial-atelier",
      {
        section_order: ["skills", "block:deleted-old", "skills", "projects"],
        hidden_sections: ["experience", "invalid-section", "experience"],
      },
      [block],
    );

    expect(resolved.section_order).toEqual(["skills", "projects", "experience", `block:${block.id}`]);
    expect(resolved.hidden_sections).toEqual(["experience"]);
  });
});

describe("custom blocks (5 kinds) sanitization & caps (G3.4A)", () => {
  it("creates starter blocks for all 5 kinds including non-IT achievements", () => {
    const ids: string[] = [];
    for (const kind of PORTFOLIO_BLOCK_KINDS) {
      const blk = createStarterCustomBlock(kind, ids);
      ids.push(blk.id);
      expect(blk.id).toMatch(/^blk-[a-z0-9-]+$/);
      expect(blk.kind).toBe(kind);
      if (kind === "achievements") {
        expect(blk.achievements?.length).toBeGreaterThanOrEqual(1);
      }
    }
    expect(new Set(ids).size).toBe(5);
  });

  it("strips SVG/XSS image URLs and javascript: credential URLs across blocks & achievements", () => {
    const safeImg = makeBase64Image(3000, "image/webp");
    const parsed = parseCustomBlocks([
      {
        id: "blk-galeri-1",
        kind: "photo-grid",
        title: "Dokumentasi",
        images: [
          { id: "i1", data_url: safeImg, caption: "Aman", alt: "Foto 1" },
          { id: "i2", data_url: "data:image/svg+xml;base64,PHN2Zz4=", caption: "XSS", alt: "Evil" },
          { id: "i3", data_url: safeImg, caption: "Aman 2", alt: "Foto 2" },
          { id: "i4", data_url: safeImg, caption: "Aman 3", alt: "Foto 3" },
          { id: "i5", data_url: safeImg, caption: "Overflow 4th", alt: "Foto 4" },
        ],
      },
      {
        id: "blk-prestasi-1",
        kind: "achievements",
        title: "Prestasi",
        achievements: [
          {
            id: "a1",
            title: "Juara 1 Debat Hukum Nasional",
            issuer: "FH UI",
            year: "2026",
            credential_url: "https://sertifikat.kampus.ac.id/123",
            image_data_url: safeImg,
          },
          {
            id: "a2",
            title: "Beasiswa Unggulan",
            issuer: "Kemendikbud",
            year: "2025",
            credential_url: "javascript:alert(1)",
            image_data_url: "data:image/svg+xml;base64,PHN2Zz4=",
          },
        ],
      },
    ]);

    expect(parsed).toHaveLength(2);
    // Max 3 valid images in photo-grid; SVG dropped, 4th capped
    expect(parsed[0].images).toHaveLength(3);
    expect(parsed[0].images.map((img) => img.id)).toEqual(["i1", "i3", "i4"]);

    // Achievements sanitize credential URLs and certificate photos
    expect(parsed[1].achievements).toHaveLength(2);
    expect(parsed[1].achievements?.[0].credential_url).toBe("https://sertifikat.kampus.ac.id/123");
    expect(parsed[1].achievements?.[0].image_data_url).toBe(safeImg);
    expect(parsed[1].achievements?.[1].credential_url).toBe("");
    expect(parsed[1].achievements?.[1].image_data_url).toBeNull();
  });

  it("enforces MAX_CUSTOM_BLOCKS (6) and MAX_TOTAL_BLOCK_IMAGES (12) globally", () => {
    const safeImg = makeBase64Image(1500, "image/webp");
    const rawBlocks = Array.from({ length: 8 }, (_, idx) => ({
      id: `blk-grid-${idx + 1}`,
      kind: "photo-grid",
      title: `Galeri ${idx + 1}`,
      images: [
        { id: `img-${idx}-1`, data_url: safeImg, caption: "", alt: "a" },
        { id: `img-${idx}-2`, data_url: safeImg, caption: "", alt: "b" },
        { id: `img-${idx}-3`, data_url: safeImg, caption: "", alt: "c" },
      ],
    }));

    const parsed = parseCustomBlocks(rawBlocks);
    expect(parsed).toHaveLength(MAX_CUSTOM_BLOCKS);
    const totalImages = parsed.reduce((sum, blk) => sum + blk.images.length, 0);
    expect(totalImages).toBe(MAX_TOTAL_BLOCK_IMAGES);
  });
});

describe("anti-overwrite applyPortfolioDesignPatch & section mutators (G3.4A)", () => {
  it("applies template defaults first when reset_layout_to_template=true, then preserves explicit overrides on top", () => {
    const base = buildPortfolioFromProfile({
      profile: { display_name: "Nadia Putri", program_name: "Akuntansi" },
    });
    base.is_published = true;

    const { draft: next, appliedSummary } = applyPortfolioDesignPatch(base, {
      template_id: "midnight-craft",
      reset_layout_to_template: true,
      font_pair: "editorial-serif",
      corner_style: "sharp",
      experience_style: "cards",
      skills_style: "minimal-list",
    });

    // Template switched to Midnight Craft & its defaults applied for unspecified slots
    expect(next.template_id).toBe("midnight-craft");
    expect(next.accent_theme).toBe("champagne");
    expect(next.layout_config.navbar_style).toBe("floating-pill");
    expect(next.layout_config.hero_style).toBe("cutout-showcase");

    // Explicit overrides in the same patch MUST NOT be overwritten by template defaults
    expect(next.layout_config.font_pair).toBe("editorial-serif");
    expect(next.layout_config.corner_style).toBe("sharp");
    expect(next.layout_config.experience_style).toBe("cards");
    expect(next.layout_config.skills_style).toBe("minimal-list");

    // Publish status & privacy untouched; input draft not mutated
    expect(next.is_published).toBe(true);
    expect(base.template_id).toBe("editorial-atelier");
    expect(appliedSummary.length).toBeGreaterThanOrEqual(4);
  });

  it("keeps existing custom layout slots when switching template without reset_layout_to_template", () => {
    const base = buildPortfolioFromProfile({
      profile: { display_name: "Raka Pratama" },
    });
    const customized = applyPortfolioDesignPatch(base, {
      navbar_style: "centered",
      font_pair: "warm-creative",
      footer_style: "minimal-line",
    }).draft;

    const switched = applyPortfolioDesignPatch(customized, {
      template_id: "studio-grid",
      accent_theme: "teal",
    }).draft;

    expect(switched.template_id).toBe("studio-grid");
    expect(switched.accent_theme).toBe("teal");
    expect(switched.layout_config.navbar_style).toBe("centered");
    expect(switched.layout_config.font_pair).toBe("warm-creative");
    expect(switched.layout_config.footer_style).toBe("minimal-line");
  });

  it("handles add/remove custom blocks, section reorder, move_section_to_top, and hide/show cleanly", () => {
    const base = buildPortfolioFromProfile({
      profile: { display_name: "Siti Rahma" },
    });

    const block = createStarterCustomBlock("achievements");
    let state = addCustomBlock(base, block, "top");
    expect(state.custom_blocks).toHaveLength(1);
    expect(state.layout_config.section_order[0]).toBe(`block:${block.id}`);

    // Reorder down then back up
    state = reorderPortfolioSection(state, `block:${block.id}`, "down");
    expect(state.layout_config.section_order[1]).toBe(`block:${block.id}`);
    state = reorderPortfolioSection(state, `block:${block.id}`, "up");
    expect(state.layout_config.section_order[0]).toBe(`block:${block.id}`);

    // Hide & show experience via mutator & patch
    state = toggleBuiltinSectionVisibility(state, "experience", false);
    expect(state.layout_config.hidden_sections).toEqual(["experience"]);
    state = applyPortfolioDesignPatch(state, {
      show_section: "experience",
      move_section_to_top: "skills",
      add_block_kind: "quote-manifesto",
      add_block_position: "bottom",
    }).draft;

    expect(state.layout_config.hidden_sections).toEqual([]);
    expect(state.layout_config.section_order[0]).toBe("skills");
    expect(state.custom_blocks).toHaveLength(2);

    // Removing first block cleans both custom_blocks and section_order
    state = removeCustomBlock(state, block.id);
    expect(state.custom_blocks).toHaveLength(1);
    expect(state.layout_config.section_order).not.toContain(`block:${block.id}`);
  });
});

describe("4G media budget estimator & parsePortfolioRow round-trip (G3.4A)", () => {
  it("computes accurate decoded bytes and enforces the 1.5 MB total portfolio media cap", () => {
    expect(estimateDataUrlBytes(null)).toBe(0);
    expect(estimateDataUrlBytes("not-a-data-url")).toBe(0);
    expect(estimateDataUrlBytes("data:image/webp;base64,AAAA")).toBe(3);
    expect(estimateDataUrlBytes("data:image/webp;base64,AAA=")).toBe(2);
    expect(estimateDataUrlBytes("data:image/webp;base64,AA==")).toBe(1);

    const img300kb = makeBase64Image(300_000, "image/webp");
    const draft = buildPortfolioFromProfile({
      profile: { display_name: "Dimas" },
    });
    draft.avatar_data_url = makeBase64Image(60_000, "image/webp");
    draft.projects = [
      {
        id: "p1",
        title: "Proyek 1",
        role: "Lead",
        period: "2026",
        summary: "Ringkasan",
        impact: "",
        tags: [],
        links: [],
        cover_data_url: img300kb,
      },
      {
        id: "p2",
        title: "Proyek 2",
        role: "Lead",
        period: "2026",
        summary: "Ringkasan",
        impact: "",
        tags: [],
        links: [],
        cover_data_url: img300kb,
      },
    ];
    const gallery: PortfolioCustomBlock = {
      id: "blk-foto-1",
      kind: "photo-grid",
      eyebrow: "Galeri",
      title: "Foto",
      body: "",
      align: "left",
      images: [
        { id: "g1", data_url: img300kb, caption: "", alt: "g1" },
        { id: "g2", data_url: img300kb, caption: "", alt: "g2" },
        { id: "g3", data_url: img300kb, caption: "", alt: "g3" },
      ],
      achievements: [],
    };
    draft.custom_blocks = [gallery];

    const summary = estimatePortfolioMediaBytes(draft);
    expect(summary.breakdown.avatarBytes).toBe(60_000);
    expect(summary.breakdown.projectCoverBytes).toBe(600_000);
    expect(summary.breakdown.customBlockBytes).toBe(900_000);
    expect(summary.totalBytes).toBe(1_560_000);
    expect(summary.maxBytes).toBe(MAX_PORTFOLIO_TOTAL_MEDIA_BYTES);
    expect(summary.exceeded).toBe(true);
    expect(summary.totalImageCount).toBe(6);
    expect(summary.blockImageCount).toBe(3);
    expect(formatMediaSizeMb(420_000)).toBe("0,42 MB");
    expect(formatMediaSizeMb(1_500_000)).toBe("1,50 MB");
  });

  it("round-trips layout_config & custom_blocks through parsePortfolioRow and sanitizePublicPortfolio", () => {
    const safeImg = makeBase64Image(2400, "image/png");
    const parsed = parsePortfolioRow({
      slug: "nadia-karya",
      template_id: "editorial-atelier",
      accent_theme: "sage",
      is_published: true,
      display_name: "Nadia Putri",
      layout_config: {
        ...getDefaultLayoutConfig("editorial-atelier"),
        font_pair: "warm-creative",
        corner_style: "soft",
        experience_style: "timeline",
        section_order: ["block:blk-sertif-1", "projects", "experience", "skills"],
      },
      custom_blocks: [
        {
          id: "blk-sertif-1",
          kind: "achievements",
          eyebrow: "Prestasi",
          title: "Sertifikat Pilihan",
          achievements: [
            {
              id: "ach-1",
              title: "Juara 1 PKM-KI",
              issuer: "Belmawa",
              year: "2026",
              credential_url: "belmawa.kemdikbud.go.id/bukti",
              image_data_url: safeImg,
            },
          ],
        },
      ],
    });

    const pub = sanitizePublicPortfolio(parsed);
    expect(pub.layout_config.font_pair).toBe("warm-creative");
    expect(pub.layout_config.corner_style).toBe("soft");
    expect(pub.layout_config.experience_style).toBe("timeline");
    expect(pub.layout_config.section_order[0]).toBe("block:blk-sertif-1");
    expect(pub.custom_blocks).toHaveLength(1);
    expect(pub.custom_blocks[0].achievements?.[0].credential_url).toBe(
      "https://belmawa.kemdikbud.go.id/bukti",
    );
  });
});

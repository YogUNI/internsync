import { describe, expect, it } from "vitest";

import { parseUtteranceLocally } from "@/lib/assistant/local-engine";

import {
  applyPortfolioDesignPatch,
  buildPortfolioFromProfile,
  getDefaultLayoutConfig,
  parsePortfolioDesignIntent,
  PORTFOLIO_STYLE_PRESETS,
  type PortfolioDesignSnapshot,
} from "./index";

describe("Intent #16 customize_portfolio routing & non-regression (G3.4D)", () => {
  it("classifies casual Indonesian portfolio design requests locally with high confidence", () => {
    const prompts = [
      "ubah porto jadi gelap elegan tapi fontnya tetap serif",
      "navbarnya bikin melayang terus pengalamannya bikin gaya timeline",
      "tambahin bagian sertifikat lomba di portofolioku",
      "sudut kartunya bikin tajam dong sama footernya simpel aja",
      "pindahin skill ke paling atas di portofolio",
      "bikin portoku lebih keren dong, kasih pilihan gaya",
      "aku anak akuntansi bingung pilih desain portofolio",
    ];

    for (const prompt of prompts) {
      const parsed = parseUtteranceLocally(prompt);
      expect(parsed.intent, `Expected customize_portfolio for: ${prompt}`).toBe(
        "customize_portfolio",
      );
      expect(parsed.confidence).toBeGreaterThanOrEqual(0.72);
      expect(parsed.needsClarification).toBe(false);
    }
  });

  it("does not hijack existing profile update or add_experience intents", () => {
    expect(parseUtteranceLocally("gw smt 6 ipk 3,75 skill nambah react sm sql").intent).toBe(
      "update_profile",
    );
    expect(
      parseUtteranceLocally("tambahin pengalaman magang frontend di PT Nusantara 2025").intent,
    ).toBe("add_experience");
    expect(parseUtteranceLocally("buka halaman portofolio").intent).toBe("navigate");
    expect(parseUtteranceLocally("buka halaman portofolio").slots.route).toBe("/portofolio");
  });
});

describe("parsePortfolioDesignIntent — anti-overwrite, multi-attribute & 3 Preset Cards (G3.4D)", () => {
  it("handles multi-attribute dark theme + explicit serif override without clobbering font", () => {
    const snapshot: PortfolioDesignSnapshot = {
      template_id: "editorial-atelier",
      accent_theme: "terracotta",
      layout_config: getDefaultLayoutConfig("editorial-atelier"),
      project_count: 2,
      block_count: 0,
      updated_at: Date.now(),
    };

    const parsed = parsePortfolioDesignIntent(
      "ubah porto jadi gelap elegan tapi fontnya tetap serif",
      "",
      snapshot,
    );
    expect(parsed.mode).toBe("patch");
    if (parsed.mode !== "patch") return;

    expect(parsed.patch.template_id).toBe("midnight-craft");
    expect(parsed.patch.accent_theme).toBe("champagne");
    expect(parsed.patch.reset_layout_to_template).toBe(true);
    expect(parsed.patch.font_pair).toBe("editorial-serif");
    expect(parsed.reply).toContain("Editorial Atelier");

    // Apply via anti-overwrite engine and verify final state keeps serif on dark theme
    const base = buildPortfolioFromProfile({ profile: { display_name: "Nadia" } });
    const { draft: next } = applyPortfolioDesignPatch(base, parsed.patch);
    expect(next.template_id).toBe("midnight-craft");
    expect(next.accent_theme).toBe("champagne");
    expect(next.layout_config.navbar_style).toBe("floating-pill");
    expect(next.layout_config.font_pair).toBe("editorial-serif");
  });

  it("parses navbar, experience, corner, footer, reorder, hide, and 5th block achievements", () => {
    const r1 = parsePortfolioDesignIntent(
      "navbarnya bikin melayang terus pengalamannya bikin gaya timeline sama sudut tajam",
    );
    expect(r1.mode).toBe("patch");
    if (r1.mode === "patch") {
      expect(r1.patch.navbar_style).toBe("floating-pill");
      expect(r1.patch.experience_style).toBe("timeline");
      expect(r1.patch.corner_style).toBe("sharp");
    }

    const r2 = parsePortfolioDesignIntent(
      "tambahin bagian sertifikat lomba di atas dan pindahin skill ke paling atas",
    );
    expect(r2.mode).toBe("patch");
    if (r2.mode === "patch") {
      expect(r2.patch.add_block_kind).toBe("achievements");
      expect(r2.patch.add_block_position).toBe("top");
      expect(r2.patch.move_section_to_top).toBe("skills");
    }

    const r3 = parsePortfolioDesignIntent(
      "sembunyiin pengalaman di porto dan footernya simpel aja",
    );
    expect(r3.mode).toBe("patch");
    if (r3.mode === "patch") {
      expect(r3.patch.hide_section).toBe("experience");
      expect(r3.patch.footer_style).toBe("minimal-line");
    }
  });

  it("returns 3 clickable Style Preset Cards with tailored recommendation when prompt is ambiguous", () => {
    const akuntansi = parsePortfolioDesignIntent("aku anak akuntansi bingung pilih desain portofolio");
    expect(akuntansi.mode).toBe("presets");
    if (akuntansi.mode === "presets") {
      expect(akuntansi.presets).toHaveLength(PORTFOLIO_STYLE_PRESETS.length);
      expect(akuntansi.presets).toHaveLength(3);
      expect(akuntansi.recommendedPresetId).toBe("swiss-rapi-hr");
    }

    const dkv = parsePortfolioDesignIntent("aku anak dkv minta saran gaya portofolio dong");
    expect(dkv.mode).toBe("presets");
    if (dkv.mode === "presets") {
      expect(dkv.recommendedPresetId).toBe("editorial-hangat");
    }

    const generic = parsePortfolioDesignIntent("bikin portoku lebih keren dong, kasih pilihan gaya");
    expect(generic.mode).toBe("presets");
    if (generic.mode === "presets") {
      expect(generic.presets).toHaveLength(3);
    }
  });
});

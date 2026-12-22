import { describe, expect, it } from "vitest";

import { POLICY_VERSION } from "@/lib/consents";
import { PRIVACY_VERSION, privacyCopy } from "./privacy";

describe("privacyCopy", () => {
  it("covers every checklist topic from docs/10 6.2", () => {
    const ids = privacyCopy.sections.map((section) => section.id);
    expect(ids).toEqual([
      "data",
      "tujuan",
      "tidak-disimpan",
      "pihak-ketiga",
      "retensi",
      "hak",
    ]);
  });

  it("agrees with the consent policy version", () => {
    expect(PRIVACY_VERSION).toBe(POLICY_VERSION);
    expect(privacyCopy.updated).toContain(PRIVACY_VERSION);
  });

  it("names the third parties and the AI data boundary", () => {
    const text = JSON.stringify(privacyCopy);
    for (const term of ["Supabase", "Penyedia AI", "Penyedia email", "Hosting"]) {
      expect(text).toContain(term);
    }
    expect(text).toContain("tidak pernah dikirim ke penyedia AI");
    expect(text).toContain("Rekaman suara");
  });

  it("always has a term and a detail", () => {
    for (const section of privacyCopy.sections) {
      expect(section.items.length).toBeGreaterThan(0);
      for (const item of section.items) {
        expect(item.term.trim().length).toBeGreaterThan(2);
        expect(item.detail.trim().length).toBeGreaterThan(20);
      }
    }
  });

  it("points contact to a real https page", () => {
    expect(privacyCopy.contact.linkHref.startsWith("https://")).toBe(true);
    expect(privacyCopy.contact.body.length).toBeGreaterThan(20);
  });
});
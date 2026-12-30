import { describe, expect, it } from "vitest";

import type { ParsedCvProfile } from "@/lib/profile/cv-parser";

import {
  buildPortfolioFromProfile,
  DEFAULT_PRIVACY_FLAGS,
  parsePortfolioRow,
  PORTFOLIO_TEMPLATES,
  resolvePortfolioAccent,
  resolvePortfolioTemplate,
  safeCoverDataUrl,
  safePortfolioUrl,
  sanitizePublicPortfolio,
  slugifyPortfolioHandle,
  validatePortfolioSlug,
} from "./index";

describe("portfolio studio themes catalog", () => {
  it("defines 3 distinct studio templates with 3 curated accents each", () => {
    expect(PORTFOLIO_TEMPLATES).toHaveLength(3);
    const ids = PORTFOLIO_TEMPLATES.map((t) => t.id);
    expect(ids).toEqual(["editorial-atelier", "studio-grid", "midnight-craft"]);

    for (const template of PORTFOLIO_TEMPLATES) {
      expect(template.accents).toHaveLength(3);
      expect(template.accents.some((a) => a.id === template.defaultAccent)).toBe(true);
      expect(template.bestFor.length).toBeGreaterThanOrEqual(4);
    }
  });

  it("falls back safely for unknown template or mismatched accent", () => {
    expect(resolvePortfolioTemplate("unknown-theme").id).toBe("editorial-atelier");
    expect(resolvePortfolioAccent("studio-grid", "default")).toBe("cobalt");
    expect(resolvePortfolioAccent("studio-grid", "terracotta")).toBe("cobalt");
    expect(resolvePortfolioAccent("midnight-craft", "sky")).toBe("sky");
  });
});

describe("portfolio slug & URL validation", () => {
  it("normalizes student names into clean URL slugs and avoids reserved paths", () => {
    expect(slugifyPortfolioHandle("Gusti Yoga Pratama")).toBe("gusti-yoga-pratama");
    expect(slugifyPortfolioHandle("Ránya Putri_2026!")).toBe("ranya-putri-2026");
    expect(slugifyPortfolioHandle("beranda")).toBe("beranda-porto");
    expect(slugifyPortfolioHandle("Li")).toMatch(/^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$/);
  });

  it("rejects reserved, too-short, uppercase-breaking, and double-hyphen slugs", () => {
    expect(validatePortfolioSlug("nadia-putri")).toEqual({ valid: true, slug: "nadia-putri" });
    expect(validatePortfolioSlug("beranda").valid).toBe(false);
    expect(validatePortfolioSlug("portofolio").valid).toBe(false);
    expect(validatePortfolioSlug("admin").valid).toBe(false);
    expect(validatePortfolioSlug("abc").valid).toBe(false);
    expect(validatePortfolioSlug("nadia--putri").valid).toBe(false);
    expect(validatePortfolioSlug("-nadia").valid).toBe(false);
  });

  it("sanitizes external URLs and blocks javascript/data XSS payloads", () => {
    expect(safePortfolioUrl("https://github.com/nadia")).toBe("https://github.com/nadia");
    expect(safePortfolioUrl("linkedin.com/in/nadia-putri")).toBe(
      "https://linkedin.com/in/nadia-putri",
    );
    expect(safePortfolioUrl("javascript:alert(1)")).toBeNull();
    expect(safePortfolioUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safePortfolioUrl("not a url")).toBeNull();
  });

  it("accepts only safe image data URLs within size budget", () => {
    const validPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";
    expect(safeCoverDataUrl(validPng)).toBe(validPng);
    expect(safeCoverDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
    expect(safeCoverDataUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("buildPortfolioFromProfile & UU PDP sanitizePublicPortfolio", () => {
  const sampleCv: ParsedCvProfile = {
    programName: "Desain Komunikasi Visual",
    semester: "6",
    finalYear: false,
    gpa: "3,82",
    skills: ["figma", "desain grafis", "prototyping"],
    interests: ["desain ui/ux"],
    documents: ["cv", "portofolio"],
    experiences: [
      {
        title: "Redesign Aplikasi Kampus",
        organization: "Lab Desain UPI",
        period: "Jan 2026 - Mei 2026",
        highlight: "Menyederhanakan alur KRS mahasiswa dengan prototipe Figma.",
      },
    ],
    matchedCount: 6,
  };

  it("auto-fills cleanly from profile + local CV while keeping opt-in privacy defaults OFF", () => {
    const draft = buildPortfolioFromProfile({
      profile: {
        display_name: "Nadia Putri",
        university_name: "Universitas Pendidikan Indonesia",
        program_name: "Desain Komunikasi Visual",
        semester: 6,
        final_year: false,
        gpa: 3.82,
        interests: ["desain ui/ux"],
        skills: ["figma", "user research"],
        experiences: [
          {
            title: "Staf Kreatif Himpunan",
            organization: "HIMA DKV",
            period: "2025 - 2026",
            highlight: "Merancang identitas visual seminar nasional 400 peserta.",
          },
        ],
      },
      parsedCv: sampleCv,
      userMeta: { email: "nadia.putri@kampus.ac.id" },
    });

    expect(draft.slug).toBe("nadia-putri");
    expect(draft.is_published).toBe(false);
    expect(draft.privacy_flags).toEqual(DEFAULT_PRIVACY_FLAGS);
    expect(draft.privacy_flags.show_gpa).toBe(false);
    expect(draft.privacy_flags.show_email).toBe(false);
    expect(draft.public_contacts.email).toBe("");
    expect(draft.skills).toEqual(["figma", "user research", "desain grafis", "prototyping"]);
    expect(draft.experiences).toHaveLength(2);
    expect(draft.projects.length).toBeGreaterThanOrEqual(1);
    expect(draft.projects[0].title).toBe("Redesign Aplikasi Kampus");
    expect(draft.headline).toContain("Desain Komunikasi Visual");
    expect(draft.bio).toContain("semester 6");
  });

  it("preserves existing slug, publish state, template, and manual projects in merge mode", () => {
    const existing = buildPortfolioFromProfile({
      profile: { display_name: "Nadia Putri", program_name: "DKV" },
    });
    existing.slug = "nadia-custom";
    existing.template_id = "midnight-craft";
    existing.accent_theme = "sky";
    existing.is_published = true;
    existing.projects = [
      {
        id: "manual-1",
        title: "Proyek Manual",
        role: "Lead Designer",
        period: "2026",
        summary: "Karya asli yang tidak boleh tertimpa.",
        impact: "+40% konversi",
        tags: ["Figma"],
        links: [{ label: "Figma", url: "https://figma.com/file/demo" }],
        cover_data_url: null,
      },
    ];

    const merged = buildPortfolioFromProfile({
      profile: { display_name: "Nadia Baru", skills: ["framer"] },
      parsedCv: sampleCv,
      existing,
      mode: "merge",
    });

    expect(merged.slug).toBe("nadia-custom");
    expect(merged.template_id).toBe("midnight-craft");
    expect(merged.accent_theme).toBe("sky");
    expect(merged.is_published).toBe(true);
    expect(merged.projects).toHaveLength(1);
    expect(merged.projects[0].title).toBe("Proyek Manual");
    expect(merged.skills).toContain("framer");
    expect(merged.skills).toContain("figma");
  });

  it("strictly strips private GPA, email, university, semester, and unsafe URLs on public view", () => {
    const draft = buildPortfolioFromProfile({
      profile: {
        display_name: "Raka Pratama",
        university_name: "ITB",
        program_name: "Teknik Informatika",
        semester: 7,
        final_year: true,
        gpa: 3.91,
        skills: ["typescript", "react"],
      },
    });
    draft.public_contacts = {
      email: "raka@pribadi.id",
      linkedin: "linkedin.com/in/raka-pratama",
      github: "javascript:alert(1)",
      behance: "",
      website: "https://raka.dev",
      instagram: "",
    };
    draft.projects = [
      {
        id: "p1",
        title: "Sistem Antrean Klinik",
        role: "Fullstack",
        period: "2026",
        summary: "Mengurangi waktu tunggu pasien.",
        impact: "Waktu tunggu turun 35%",
        tags: ["TypeScript"],
        links: [
          { label: "GitHub", url: "https://github.com/raka/klinik" },
          { label: "Evil", url: "javascript:void(0)" },
        ],
        cover_data_url: "data:image/svg+xml;base64,PHN2Zz4=",
      },
    ];

    // Default privacy_flags: show_gpa=false, show_email=false, show_university=true, show_semester=true
    const hidden = sanitizePublicPortfolio(draft);
    expect(hidden.education.gpa).toBeNull();
    expect(hidden.contacts.email).toBeNull();
    expect(hidden.education.university_name).toBe("ITB");
    expect(hidden.education.semester).toBe(7);
    expect(hidden.contacts.linkedin).toBe("https://linkedin.com/in/raka-pratama");
    expect(hidden.contacts.github).toBeNull();
    expect(hidden.contacts.website).toBe("https://raka.dev/");
    expect(hidden.projects[0].links).toEqual([
      { label: "GitHub", url: "https://github.com/raka/klinik" },
    ]);
    expect(hidden.projects[0].cover_data_url).toBeNull();

    // Opt-in toggle ON reveals GPA & email; toggling university & semester OFF hides them
    const revealed = sanitizePublicPortfolio({
      ...draft,
      privacy_flags: {
        show_gpa: true,
        show_email: true,
        show_university: false,
        show_semester: false,
      },
    });
    expect(revealed.education.gpa).toBe(3.91);
    expect(revealed.contacts.email).toBe("raka@pribadi.id");
    expect(revealed.education.university_name).toBeNull();
    expect(revealed.education.semester).toBeNull();
    expect(revealed.education.final_year).toBe(false);
  });

  it("parses raw database rows defensively via parsePortfolioRow", () => {
    const parsed = parsePortfolioRow({
      slug: "raka-dev",
      template_id: "studio-grid",
      accent_theme: "vermilion",
      is_published: true,
      display_name: "Raka",
      headline: "Frontend Intern",
      bio: "Membangun antarmuka cepat.",
      education: { program_name: "Teknik Informatika", semester: 6, gpa: 3.75 },
      skills: ["react", "typescript"],
      privacy_flags: { show_gpa: false, show_email: false },
    });

    expect(parsed.slug).toBe("raka-dev");
    expect(parsed.template_id).toBe("studio-grid");
    expect(parsed.accent_theme).toBe("vermilion");
    expect(parsed.is_published).toBe(true);
    expect(parsed.privacy_flags.show_university).toBe(true);
    expect(parsed.privacy_flags.show_gpa).toBe(false);
  });
});

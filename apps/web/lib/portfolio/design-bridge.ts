/**
 * 100% Browser-Local Chatbot Portfolio Co-Designer Parser, Curated Style Presets,
 * Non-PII Live Design Snapshot, and Real-Time Bridge (`docs/17` §5 / G3.4D).
 *
 * Security & Privacy Invariants:
 * - Zero PII (no name, email, GPA, bio, CV, or project text) ever stored in snapshots
 *   or sent outside the browser.
 * - Zero raw HTML/CSS generated: every command maps deterministically to a Zod-validated
 *   `PortfolioDesignPatch` or 3 curated 1-click `PortfolioStylePreset` cards.
 * - Never auto-publishes or silently overwrites `/p/[slug]`: marks `/portofolio` dirty
 *   and pairs every change with 1-click Undo.
 */

import {
  FONT_PAIR_OPTIONS,
  PortfolioDesignPatchSchema,
  type PortfolioBlockKind,
  type PortfolioDesignPatch,
  type PortfolioLayoutConfig,
} from "./layout";
import {
  resolvePortfolioTemplate,
  type PortfolioAccentId,
  type PortfolioTemplateId,
} from "./themes";

export type PortfolioDesignSnapshot = {
  template_id: PortfolioTemplateId;
  accent_theme: PortfolioAccentId;
  layout_config: PortfolioLayoutConfig;
  project_count: number;
  block_count: number;
  updated_at: number;
};

export type PortfolioStylePreset = {
  id: string;
  label: string;
  tagline: string;
  bestFor: string;
  patch: PortfolioDesignPatch;
};

export const PORTFOLIO_STYLE_PRESETS: readonly PortfolioStylePreset[] = [
  {
    id: "editorial-hangat",
    label: "Editorial Hangat",
    tagline: "Serif klasik, bingkai lengkung organik & aksen terracotta elegan",
    bestFor: "DKV, Komunikasi, Humas, Pemasaran, Penulis",
    patch: {
      template_id: "editorial-atelier",
      accent_theme: "terracotta",
      reset_layout_to_template: true,
      navbar_style: "minimal",
      hero_style: "split-arch",
      font_pair: "editorial-serif",
      corner_style: "balanced",
      projects_style: "gallery-alternating",
      experience_style: "ledger",
      skills_style: "pills",
      footer_style: "inverted-curve",
      show_marquee: true,
    },
  },
  {
    id: "swiss-rapi-hr",
    label: "Swiss Rapi HR",
    tagline: "Grid arsitektural tajam, cepat dipindai perekrut dalam 10 detik",
    bestFor: "IT, Data, Akuntansi, Keuangan, Hukum, Manajemen",
    patch: {
      template_id: "studio-grid",
      accent_theme: "cobalt",
      reset_layout_to_template: true,
      navbar_style: "minimal",
      hero_style: "swiss-card",
      font_pair: "modern-geometric",
      corner_style: "sharp",
      projects_style: "compact-list",
      experience_style: "ledger",
      skills_style: "matrix-grid",
      footer_style: "card-cta",
      show_marquee: false,
    },
  },
  {
    id: "gelap-kreatif",
    label: "Gelap Kreatif",
    tagline: "Kanvas obsidian matte, navbar melayang & kartu sudut cekung",
    bestFor: "Frontend, UI/UX, Multimedia, 3D, Fotografi",
    patch: {
      template_id: "midnight-craft",
      accent_theme: "champagne",
      reset_layout_to_template: true,
      navbar_style: "floating-pill",
      hero_style: "cutout-showcase",
      font_pair: "warm-creative",
      corner_style: "soft",
      projects_style: "cutout-cards",
      experience_style: "timeline",
      skills_style: "pills",
      footer_style: "inverted-curve",
      show_marquee: true,
    },
  },
];

export type PortfolioDesignIntentResult =
  | {
      mode: "patch";
      patch: PortfolioDesignPatch;
      focusSection: string;
      changes: string[];
      reply: string;
    }
  | {
      mode: "presets";
      presets: PortfolioStylePreset[];
      recommendedPresetId?: string;
      reply: string;
    };

const EVENT_PATCH = "internsync:portfolio-design-patch";
const EVENT_UNDO = "internsync:portfolio-design-undo";
const STORAGE_SNAPSHOT = "internsync:portfolio-design-snapshot:v1";
const STORAGE_PENDING_PATCH = "internsync:portfolio-pending-patch:v1";

export type PendingPortfolioPatchEnvelope = {
  id: string;
  patch: PortfolioDesignPatch;
  focusSection?: string;
  summary?: string;
  createdAt: number;
};

let memorySnapshot: PortfolioDesignSnapshot | null = null;
const consumedPatchIds = new Set<string>();

export function publishPortfolioDesignSnapshot(snapshot: PortfolioDesignSnapshot): void {
  memorySnapshot = snapshot;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_SNAPSHOT, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
}

export function clearPortfolioDesignSnapshot(): void {
  memorySnapshot = null;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(STORAGE_SNAPSHOT);
  } catch {
    // Ignore storage errors
  }
}

export function readPortfolioDesignSnapshot(): PortfolioDesignSnapshot | null {
  if (memorySnapshot) return memorySnapshot;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_SNAPSHOT);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PortfolioDesignSnapshot;
    if (parsed && typeof parsed.template_id === "string" && parsed.layout_config) {
      memorySnapshot = parsed;
      return parsed;
    }
  } catch {
    // Ignore malformed cache
  }
  return null;
}

export function dispatchPortfolioDesignPatch(
  patch: PortfolioDesignPatch,
  options?: { focusSection?: string; summary?: string; queueForNavigation?: boolean },
): string {
  const id = `pfp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const envelope: PendingPortfolioPatchEnvelope = {
    id,
    patch,
    focusSection: options?.focusSection,
    summary: options?.summary,
    createdAt: Date.now(),
  };

  if (typeof window !== "undefined") {
    if (options?.queueForNavigation) {
      try {
        window.sessionStorage.setItem(STORAGE_PENDING_PATCH, JSON.stringify(envelope));
      } catch {
        // Ignore storage errors
      }
    }
    window.dispatchEvent(new CustomEvent<PendingPortfolioPatchEnvelope>(EVENT_PATCH, { detail: envelope }));
  }

  return id;
}

export function consumePendingPortfolioDesignPatch(): PendingPortfolioPatchEnvelope | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_PENDING_PATCH);
    if (!raw) return null;
    window.sessionStorage.removeItem(STORAGE_PENDING_PATCH);
    const parsed = JSON.parse(raw) as PendingPortfolioPatchEnvelope;
    if (!parsed?.id || consumedPatchIds.has(parsed.id)) return null;
    const checked = PortfolioDesignPatchSchema.safeParse(parsed.patch);
    if (!checked.success) return null;
    consumedPatchIds.add(parsed.id);
    return { ...parsed, patch: checked.data };
  } catch {
    return null;
  }
}

export function dispatchPortfolioDesignUndo(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT_UNDO));
}

export function subscribePortfolioDesignBridge(handlers: {
  onPatch: (envelope: PendingPortfolioPatchEnvelope) => void;
  onUndo: () => void;
}): () => void {
  if (typeof window === "undefined") return () => {};

  const handlePatch = (event: Event) => {
    const detail = (event as CustomEvent<PendingPortfolioPatchEnvelope>).detail;
    if (!detail?.id || consumedPatchIds.has(detail.id)) return;
    const checked = PortfolioDesignPatchSchema.safeParse(detail.patch);
    if (!checked.success) return;
    consumedPatchIds.add(detail.id);
    handlers.onPatch({ ...detail, patch: checked.data });
  };

  const handleUndo = () => {
    handlers.onUndo();
  };

  window.addEventListener(EVENT_PATCH, handlePatch);
  window.addEventListener(EVENT_UNDO, handleUndo);
  return () => {
    window.removeEventListener(EVENT_PATCH, handlePatch);
    window.removeEventListener(EVENT_UNDO, handleUndo);
  };
}

function fontLabel(id: string | undefined): string {
  return FONT_PAIR_OPTIONS.find((item) => item.id === id)?.label ?? id ?? "bawaan";
}

/**
 * Deterministic Indonesian casual design parser for Chatbot Portfolio Co-Designer.
 * Translates natural student prompts into either a concrete `PortfolioDesignPatch`
 * (respecting anti-overwrite priority) or 3 clickable Preset Cards when ambiguous.
 */
export function parsePortfolioDesignIntent(
  rawText: string,
  normalizedText = "",
  snapshot: PortfolioDesignSnapshot | null = null,
): PortfolioDesignIntentResult {
  const text = `${rawText} ${normalizedText}`.toLowerCase();
  const patch: PortfolioDesignPatch = {};
  const changes: string[] = [];
  let focusSection = "hero";

  // 1. Detect explicit template / dark-light theme / palette mood
  const wantsPreserveLayout =
    /\b(tanpa\s+(?:ubah|ganti)\s+(?:tata\s+letak|layout|susunan)|tetap\s+layout|jangan\s+ubah\s+layout)\b/i.test(
      text,
    );

  if (/\b(midnight\s*craft|gelap|dark\s*mode|obsidian|tema\s+malam|hitam\s+elegan)\b/i.test(text)) {
    patch.template_id = "midnight-craft";
    if (!wantsPreserveLayout) patch.reset_layout_to_template = true;
    changes.push("Tema Midnight Craft (gelap)");
    if (/\b(biru|sky|navy|langit)\b/i.test(text)) {
      patch.accent_theme = "sky";
      changes.push("Palet Deep Navy & Sky");
    } else if (/\b(hijau|mint|emerald)\b/i.test(text)) {
      patch.accent_theme = "emerald";
      changes.push("Palet Carbon & Crisp Mint");
    } else if (/\b(emas|gold|champagne|sampanye|elegan)\b/i.test(text)) {
      patch.accent_theme = "champagne";
      changes.push("Palet Obsidian & Champagne");
    }
  } else if (
    /\b(studio\s*grid|swiss|formal|korporat|ala\s+hr|gaya\s+hr|rapi\s+hr|bersih\s+biru)\b/i.test(
      text,
    )
  ) {
    patch.template_id = "studio-grid";
    if (!wantsPreserveLayout) patch.reset_layout_to_template = true;
    changes.push("Tema Studio Grid (Swiss)");
    if (/\b(merah|vermilion|oranye)\b/i.test(text)) {
      patch.accent_theme = "vermilion";
      changes.push("Palet Swiss Paper & Vermilion");
    } else if (/\b(toska|teal|petrol|hijau)\b/i.test(text)) {
      patch.accent_theme = "teal";
      changes.push("Palet Nordic Ice & Petrol");
    } else if (/\b(biru|cobalt|kobalt)\b/i.test(text)) {
      patch.accent_theme = "cobalt";
      changes.push("Palet Daylight & Cobalt");
    }
  } else if (
    /\b(editorial\s*atelier|editorial|hangat|majalah|kinfolk|krem|ivory|terracotta|terang\s+hangat)\b/i.test(
      text,
    )
  ) {
    patch.template_id = "editorial-atelier";
    if (!wantsPreserveLayout) patch.reset_layout_to_template = true;
    changes.push("Tema Editorial Atelier");
    if (/\b(hijau|sage|hutan|forest)\b/i.test(text)) {
      patch.accent_theme = "sage";
      changes.push("Palet Stone & Forest Sage");
    } else if (/\b(merah|crimson|marun)\b/i.test(text)) {
      patch.accent_theme = "crimson";
      changes.push("Palet Parchment & Crimson");
    } else if (/\b(terracotta|tanah\s+liat|oranye|krem)\b/i.test(text)) {
      patch.accent_theme = "terracotta";
      changes.push("Palet Ivory & Terracotta");
    }
  } else if (/\b(palet|warna|aksen)\b/i.test(text)) {
    const curTemplate = snapshot?.template_id ?? "editorial-atelier";
    if (curTemplate === "midnight-craft") {
      if (/\b(biru|sky|navy)\b/i.test(text)) {
        patch.accent_theme = "sky";
        changes.push("Palet Deep Navy & Sky");
      } else if (/\b(hijau|mint|emerald)\b/i.test(text)) {
        patch.accent_theme = "emerald";
        changes.push("Palet Carbon & Crisp Mint");
      } else if (/\b(emas|champagne|gold)\b/i.test(text)) {
        patch.accent_theme = "champagne";
        changes.push("Palet Obsidian & Champagne");
      }
    } else if (curTemplate === "studio-grid") {
      if (/\b(merah|vermilion)\b/i.test(text)) {
        patch.accent_theme = "vermilion";
        changes.push("Palet Swiss Paper & Vermilion");
      } else if (/\b(toska|teal|petrol|hijau)\b/i.test(text)) {
        patch.accent_theme = "teal";
        changes.push("Palet Nordic Ice & Petrol");
      } else if (/\b(biru|cobalt)\b/i.test(text)) {
        patch.accent_theme = "cobalt";
        changes.push("Palet Daylight & Cobalt");
      }
    } else {
      if (/\b(hijau|sage)\b/i.test(text)) {
        patch.accent_theme = "sage";
        changes.push("Palet Stone & Forest Sage");
      } else if (/\b(merah|crimson)\b/i.test(text)) {
        patch.accent_theme = "crimson";
        changes.push("Palet Parchment & Crimson");
      } else if (/\b(terracotta|oranye|krem)\b/i.test(text)) {
        patch.accent_theme = "terracotta";
        changes.push("Palet Ivory & Terracotta");
      }
    }
  }

  // 2. Navbar style (4 variants)
  if (/\b(navbar(?:nya)?|navigasi(?:nya)?|menu\s+atas|header\s+atas)\b/i.test(text)) {
    if (/\b(hapus|tanpa|hilangkan|hilangin|sembunyikan|sembunyiin|matikan|matii?n|hidden)\b/i.test(text)) {
      patch.navbar_style = "hidden";
      changes.push("Navbar disembunyikan");
    } else if (/\b(melayang|floating|kapsul|pill|mengambang)\b/i.test(text)) {
      patch.navbar_style = "floating-pill";
      changes.push("Navbar Kapsul Melayang");
    } else if (/\b(tengah|simetris|center|centered)\b/i.test(text)) {
      patch.navbar_style = "centered";
      changes.push("Navbar Simetris Tengah");
    } else if (/\b(minimal|minimalis|simpel|bersih|satu\s+baris)\b/i.test(text)) {
      patch.navbar_style = "minimal";
      changes.push("Navbar Minimalis");
    }
  }

  // 3. Hero style (4 variants)
  if (/\b(hero(?:nya)?|bagian\s+atas|pembuka(?:nya)?|header\s+utama)\b/i.test(text)) {
    if (/\b(tengah|rata\s+tengah|simetris|centered|spotlight)\b/i.test(text)) {
      patch.hero_style = "centered-spotlight";
      changes.push("Hero Sorotan Tengah");
    } else if (/\b(swiss|kartu|spec|kotak)\b/i.test(text)) {
      patch.hero_style = "swiss-card";
      changes.push("Hero Kartu Swiss");
    } else if (/\b(cutout|potongan|cekung)\b/i.test(text)) {
      patch.hero_style = "cutout-showcase";
      changes.push("Hero Potongan Cekung");
    } else if (/\b(lengkung|arch|split|kiri\s+kanan)\b/i.test(text)) {
      patch.hero_style = "split-arch";
      changes.push("Hero Split Lengkung");
    }
  }

  // 4. Font pairing (4 variants)
  if (/\b(font(?:nya)?|huruf(?:nya)?|tipografi(?:nya)?|tulisan(?:nya)?)\b/i.test(text) || /\b(editorial\s+serif|warm\s+creative|tech\s+mono|fraunces|instrument\s+serif)\b/i.test(text)) {
    if (/\b(kreatif|hangat|fraunces|jakarta|humanis)\b/i.test(text)) {
      patch.font_pair = "warm-creative";
      changes.push("Font Kreatif Hangat (Fraunces + Plus Jakarta Sans)");
    } else if (/\b(serif|klasik|majalah|instrument)\b/i.test(text)) {
      patch.font_pair = "editorial-serif";
      changes.push("Font Editorial Serif (Instrument Serif)");
    } else if (/\b(mono|teknis|coding|developer|kode)\b/i.test(text)) {
      patch.font_pair = "tech-mono";
      changes.push("Font Teknis Mono (Sora + IBM Plex Mono)");
    } else if (/\b(geometris|modern|sans|sora|bersih|rapi)\b/i.test(text)) {
      patch.font_pair = "modern-geometric";
      changes.push("Font Modern Geometris (Sora + Public Sans)");
    }
  }

  // 5. Corner style (3 variants)
  if (/\b(sudut(?:nya)?|corner(?:nya)?|radius(?:nya)?|pinggiran(?:nya)?|lekukan(?:nya)?)\b/i.test(text)) {
    if (/\b(tajam|kotak|kaku|sharp|lancip)\b/i.test(text)) {
      patch.corner_style = "sharp";
      changes.push("Sudut Tajam (4-6px)");
    } else if (/\b(lembut|bulat|melengkung|soft|rounded|tumpul)\b/i.test(text)) {
      patch.corner_style = "soft";
      changes.push("Sudut Lembut (22-26px)");
    } else if (/\b(seimbang|sedang|balanced|normal)\b/i.test(text)) {
      patch.corner_style = "balanced";
      changes.push("Sudut Seimbang");
    }
  }

  // 6. Projects style (4 variants)
  if (/\b(proyek(?:nya)?|project(?:nya)?|karya(?:nya)?)\b/i.test(text)) {
    if (/\b(browser|mockup)\b/i.test(text)) {
      patch.projects_style = "browser-grid";
      changes.push("Proyek gaya Mockup Browser");
      focusSection = "projects";
    } else if (/\b(cutout|cekung)\b/i.test(text)) {
      patch.projects_style = "cutout-cards";
      changes.push("Proyek gaya Kartu Cutout");
      focusSection = "projects";
    } else if (/\b(ringkas|daftar|list|padat|simpel|cv)\b/i.test(text)) {
      patch.projects_style = "compact-list";
      changes.push("Proyek gaya Indeks Ringkas");
      focusSection = "projects";
    } else if (/\b(galeri|bergantian|besar|editorial)\b/i.test(text)) {
      patch.projects_style = "gallery-alternating";
      changes.push("Proyek gaya Galeri Bergantian");
      focusSection = "projects";
    }
  }

  // 7. Experience style (3 variants)
  if (/\b(pengalaman(?:nya)?|experience(?:nya)?)\b/i.test(text)) {
    if (/\b(timeline|linimasa|garis\s+waktu|kronologis)\b/i.test(text)) {
      patch.experience_style = "timeline";
      changes.push("Pengalaman gaya Linimasa Vertikal");
      focusSection = "experience";
    } else if (/\b(kartu|card|kotak)\b/i.test(text)) {
      patch.experience_style = "cards";
      changes.push("Pengalaman gaya Kartu Ringkas");
      focusSection = "experience";
    } else if (/\b(ledger|daftar|baris|editorial)\b/i.test(text)) {
      patch.experience_style = "ledger";
      changes.push("Pengalaman gaya Daftar Editorial");
      focusSection = "experience";
    }
  }

  // 8. Skills style (3 variants)
  if (/\b(skill(?:nya)?|keterampilan(?:nya)?|keahlian(?:nya)?)\b/i.test(text)) {
    if (/\b(matriks|matrix|grid|kotak)\b/i.test(text)) {
      patch.skills_style = "matrix-grid";
      changes.push("Keterampilan gaya Matriks 1px");
      focusSection = "skills";
    } else if (/\b(daftar|list|minimal|mono)\b/i.test(text)) {
      patch.skills_style = "minimal-list";
      changes.push("Keterampilan gaya Daftar Mono");
      focusSection = "skills";
    } else if (/\b(pil|pill|lencana|badge|kapsul)\b/i.test(text)) {
      patch.skills_style = "pills";
      changes.push("Keterampilan gaya Pil Rapi");
      focusSection = "skills";
    }
  }

  // 9. Footer style (3 variants)
  if (/\b(footer(?:nya)?|bagian\s+bawah|penutup(?:nya)?)\b/i.test(text)) {
    if (/\b(simpel|minimal|minimalis|ringkas|garis|tipis|satu\s+baris)\b/i.test(text)) {
      patch.footer_style = "minimal-line";
      changes.push("Footer Garis Ringkas");
      focusSection = "footer";
    } else if (/\b(kartu|card|kotak|cta)\b/i.test(text)) {
      patch.footer_style = "card-cta";
      changes.push("Footer Kartu Kontak");
      focusSection = "footer";
    } else if (/\b(kurva|melengkung|kontras|besar)\b/i.test(text)) {
      patch.footer_style = "inverted-curve";
      changes.push("Footer Kurva Kontras");
      focusSection = "footer";
    }
  }

  // 10. Marquee ribbon toggle
  if (/\b(marquee|pita\s+berjalan|teks\s+berjalan|ticker)\b/i.test(text)) {
    if (/\b(matikan|matii?n|hapus|sembunyikan|sembunyiin|hilangkan|hilangin|off|tanpa)\b/i.test(text)) {
      patch.show_marquee = false;
      changes.push("Pita berjalan disembunyikan");
    } else if (/\b(nyalakan|nyalain|aktifkan|tampilkan|munculkan|on)\b/i.test(text)) {
      patch.show_marquee = true;
      changes.push("Pita berjalan diaktifkan");
    }
  }

  // 11. Built-in section visibility (hide / show)
  const hideMatch = /\b(sembunyikan|sembunyiin|hilangkan|hilangin|tutup|hide)\s+(?:bagian\s+|section\s+)?(proyek|project|karya|pengalaman|experience|keterampilan|keahlian|skill)\b/i.exec(
    text,
  );
  if (hideMatch) {
    const target = hideMatch[2];
    if (/proyek|project|karya/i.test(target)) {
      patch.hide_section = "projects";
      changes.push("Section Proyek disembunyikan");
    } else if (/pengalaman|experience/i.test(target)) {
      patch.hide_section = "experience";
      changes.push("Section Pengalaman disembunyikan");
    } else {
      patch.hide_section = "skills";
      changes.push("Section Keterampilan disembunyikan");
    }
  }

  const showMatch = /\b(tampilkan|tampilin|munculkan|munculin|buka\s+lagi|show)\s+(?:bagian\s+|section\s+)?(proyek|project|karya|pengalaman|experience|keterampilan|keahlian|skill)\b/i.exec(
    text,
  );
  if (showMatch) {
    const target = showMatch[2];
    if (/proyek|project|karya/i.test(target)) {
      patch.show_section = "projects";
      changes.push("Section Proyek ditampilkan");
      focusSection = "projects";
    } else if (/pengalaman|experience/i.test(target)) {
      patch.show_section = "experience";
      changes.push("Section Pengalaman ditampilkan");
      focusSection = "experience";
    } else {
      patch.show_section = "skills";
      changes.push("Section Keterampilan ditampilkan");
      focusSection = "skills";
    }
  }

  // 12. Section move to top
  const moveTopMatch =
    /\b(pindahkan|pindahin|naikkan|naikin|taruh|geser)\s+(?:bagian\s+|section\s+)?(proyek|project|karya|pengalaman|experience|keterampilan|keahlian|skill)\b.*\b(ke\s+atas|paling\s+atas|atas|duluan|pertama)\b/i.exec(
      text,
    );
  if (moveTopMatch) {
    const target = moveTopMatch[2];
    if (/proyek|project|karya/i.test(target)) {
      patch.move_section_to_top = "projects";
      changes.push("Proyek dipindah ke paling atas");
      focusSection = "projects";
    } else if (/pengalaman|experience/i.test(target)) {
      patch.move_section_to_top = "experience";
      changes.push("Pengalaman dipindah ke paling atas");
      focusSection = "experience";
    } else {
      patch.move_section_to_top = "skills";
      changes.push("Keterampilan dipindah ke paling atas");
      focusSection = "skills";
    }
  }

  // 13. Add custom block (5 kinds)
  if (/\b(tambah|tambahin|tambahkan|buat|buatin|bikin|bikinin|pasang|selipkan|sisipkan)\b/i.test(text)) {
    let blockKind: PortfolioBlockKind | null = null;
    if (/\b(sertifikat|prestasi|penghargaan|beasiswa|lomba|juara|achievement)\b/i.test(text)) {
      blockKind = "achievements";
      changes.push("Blok Sertifikat & Prestasi ditambahkan");
    } else if (/\b(kutipan|quote|prinsip|manifesto|moto)\b/i.test(text)) {
      blockKind = "quote-manifesto";
      changes.push("Blok Kutipan / Prinsip ditambahkan");
    } else if (/\b(banner|sorotan|spanduk)\b/i.test(text)) {
      blockKind = "spotlight-banner";
      changes.push("Blok Banner Sorotan ditambahkan");
    } else if (/\b(cerita\s+(?:&|dan|ber)?foto|foto\s+(?:di\s+)?(?:kiri|kanan|samping)|split\s+foto)\b/i.test(text)) {
      blockKind = "photo-split";
      changes.push("Blok Cerita & Foto ditambahkan");
    } else if (/\b(galeri|blok\s+foto|bagian\s+foto|section\s+foto|album\s+foto)\b/i.test(text)) {
      blockKind = "photo-grid";
      changes.push("Blok Galeri Foto ditambahkan");
    }

    if (blockKind) {
      patch.add_block_kind = blockKind;
      patch.add_block_position = /\b(di\s+atas|paling\s+atas|atas)\b/i.test(text)
        ? "top"
        : "bottom";
    }
  }

  // If no concrete design slot matched, return 3 curated 1-click Style Preset Cards (Ambiguous/Curation mode)
  if (changes.length === 0) {
    let recommendedPresetId: string | undefined;
    let hint =
      "Biar nggak asal nebak, aku siapkan 3 gaya studio kurasi yang bisa langsung kamu coba dengan 1 klik (semuanya bisa di-Undo):";

    if (/\b(akuntansi|keuangan|hukum|manajemen|bisnis|hr|teknik|data|software|it|informatika)\b/i.test(text)) {
      recommendedPresetId = "swiss-rapi-hr";
      hint =
        "Untuk bidang profesional & terstruktur, **Swiss Rapi HR** paling cepat dipindai perekrut. Kamu juga bisa langsung coba 2 gaya lain di bawah dengan 1 klik:";
    } else if (/\b(dkv|desain|komunikasi|humas|pr|marketing|pemasaran|penulis|seni)\b/i.test(text)) {
      recommendedPresetId = "editorial-hangat";
      hint =
        "Untuk bidang visual, komunikasi, & bercerita, **Editorial Hangat** bikin karyamu terasa seperti publikasi studio. Klik salah satu preset di bawah buat langsung lihat pratinjaunya:";
    } else if (/\b(kreatif|frontend|ui|ux|3d|game|fotografi|video|motion|multimedia)\b/i.test(text)) {
      recommendedPresetId = "gelap-kreatif";
      hint =
        "Untuk profil kreatif & produk digital, **Gelap Kreatif** bikin tangkapan layar proyekmu langsung mencuri perhatian. Pilih salah satu preset di bawah ya:";
    }

    return {
      mode: "presets",
      presets: [...PORTFOLIO_STYLE_PRESETS],
      recommendedPresetId,
      reply: hint,
    };
  }

  // Build contextual Indonesian reply referencing live non-PII design snapshot
  const contextNote = snapshot
    ? `Saat ini kamu memakai **${resolvePortfolioTemplate(snapshot.template_id).name}** (${fontLabel(snapshot.layout_config.font_pair)}). `
    : "";

  const reply =
    `${contextNote}Siap, gaya portofoliomu langsung aku sesuaikan secara lokal: ${changes.join(", ")}.\n\n` +
    "Pratinjau di Studio langsung berubah ya. Halaman publik `/p/[slug]` tidak ikut berubah sampai kamu menekan **Simpan portofolio**, dan kamu bisa klik **Urungkan** kapan saja kalau mau kembali.";

  return {
    mode: "patch",
    patch,
    focusSection,
    changes,
    reply,
  };
}

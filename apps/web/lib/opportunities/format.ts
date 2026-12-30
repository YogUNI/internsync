/** Formatting, badge tokens, and 1-click Bedah prefill helpers for Eksplor Magang (G2.3). */

import type { MatchBreakdown, OpportunityItem } from "@/lib/api/opportunities";

export const DOMAIN_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "all", label: "Semua bidang" },
  { value: "teknologi", label: "Teknologi" },
  { value: "data", label: "Data & AI" },
  { value: "desain", label: "Desain" },
  { value: "pemasaran", label: "Pemasaran & PR" },
  { value: "keuangan", label: "Keuangan & Pajak" },
  { value: "sdm", label: "SDM & Psikologi" },
  { value: "bisnis", label: "Bisnis & Produk" },
  { value: "hukum", label: "Hukum" },
  { value: "teknik", label: "Teknik" },
];

export const WORK_MODE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "all", label: "Semua mode" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "Onsite" },
];

export const SOURCE_TYPE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "all", label: "Semua sumber" },
  { value: "curated", label: "Katalog resmi" },
  { value: "community_optin", label: "Komunitas" },
  { value: "google_cse", label: "Pencarian langsung" },
];

export function domainLabel(domain: string): string {
  return (
    DOMAIN_OPTIONS.find((opt) => opt.value === domain)?.label ?? "Lintas bidang"
  );
}

export function workModeLabel(mode: string): string {
  if (mode === "remote") return "Remote";
  if (mode === "hybrid") return "Hybrid";
  if (mode === "onsite") return "Onsite";
  return "Fleksibel";
}

export function sourceTypeLabel(sourceType: string): string {
  if (sourceType === "community_optin") return "Komunitas";
  if (sourceType === "google_cse") return "Pencarian langsung";
  return "Katalog resmi";
}

export function matchBadgeMeta(match: MatchBreakdown): {
  label: string;
  className: string;
} {
  if (match.label === "sangat_cocok") {
    return {
      label: `${match.score}% · Sangat cocok`,
      className: "border border-ok/30 bg-ok-bg text-ok",
    };
  }
  if (match.label === "cocok") {
    return {
      label: `${match.score}% · Cocok`,
      className: "border border-action/25 bg-cloud text-action",
    };
  }
  if (match.label === "perlu_siapkan") {
    return {
      label: `${match.score}% · Perlu siapkan`,
      className: "border border-warn/30 bg-warn-bg text-warn",
    };
  }
  return {
    label: `${match.score}% · Jelajahi`,
    className: "border border-line bg-cloud/60 text-ink-muted",
  };
}

export function safeOpportunityUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function buildOpportunityPostingText(item: OpportunityItem): string {
  const lines: string[] = [
    `Posisi: ${item.title}`,
    `Perusahaan: ${item.company}`,
    `Lokasi: ${item.location} (${workModeLabel(item.work_mode)})`,
    `Bidang: ${domainLabel(item.domain)}`,
  ];
  if (typeof item.min_semester === "number") {
    lines.push(`Minimal semester: semester ${item.min_semester}`);
  }
  if (typeof item.min_gpa === "number") {
    lines.push(`IPK minimal: ${item.min_gpa.toFixed(2).replace(".", ",")}`);
  }
  if (typeof item.duration_months === "number") {
    lines.push(`Durasi magang: ${item.duration_months} bulan`);
  }
  if (item.majors && item.majors.length > 0) {
    lines.push(`Jurusan yang diterima: ${item.majors.join(", ")}`);
  }
  if (item.skills && item.skills.length > 0) {
    lines.push(`Keterampilan utama: ${item.skills.join(", ")}`);
  }
  if (item.required_documents && item.required_documents.length > 0) {
    lines.push(`Dokumen wajib: ${item.required_documents.join(", ")}`);
  }
  if (item.deadline) {
    lines.push(`Batas akhir pendaftaran: ${item.deadline}`);
  }
  if (item.description && item.description.trim()) {
    lines.push("", "Ringkasan lowongan:", item.description.trim());
  }
  const safeUrl = safeOpportunityUrl(item.source_url);
  if (safeUrl) {
    lines.push("", `Tautan pendaftaran resmi (${item.source_platform}): ${safeUrl}`);
  }
  return lines.join("\n");
}

const PREFILL_KEY = "internsync:bedah-prefill:v1";
const PREFILL_TTL_MS = 5 * 60 * 1000;

export type BedahPrefill = {
  text: string;
  title: string;
  company: string;
  sourceUrl?: string | null;
  createdAt: number;
};

export function saveBedahPrefill(item: OpportunityItem): void {
  if (typeof window === "undefined") return;
  try {
    const payload: BedahPrefill = {
      text: buildOpportunityPostingText(item),
      title: item.title,
      company: item.company,
      sourceUrl: safeOpportunityUrl(item.source_url),
      createdAt: Date.now(),
    };
    window.sessionStorage.setItem(PREFILL_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors in restricted browsing contexts.
  }
}

export function readBedahPrefill(): BedahPrefill | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PREFILL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BedahPrefill>;
    if (
      typeof parsed.text !== "string" ||
      !parsed.text.trim() ||
      typeof parsed.createdAt !== "number" ||
      Date.now() - parsed.createdAt > PREFILL_TTL_MS
    ) {
      window.sessionStorage.removeItem(PREFILL_KEY);
      return null;
    }
    return {
      text: parsed.text,
      title: typeof parsed.title === "string" ? parsed.title : "Lowongan magang",
      company: typeof parsed.company === "string" ? parsed.company : "",
      sourceUrl: typeof parsed.sourceUrl === "string" ? parsed.sourceUrl : null,
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
}

export function clearBedahPrefill(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PREFILL_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

export function consumeBedahPrefill(): BedahPrefill | null {
  const prefill = readBedahPrefill();
  if (prefill) clearBedahPrefill();
  return prefill;
}

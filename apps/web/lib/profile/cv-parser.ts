/**
 * 100% client-side deterministic CV parser (ADR 0014, Golden Rule #3).
 *
 * Parses plain text extracted locally from a student's PDF CV into profile
 * suggestions (programName, semester, finalYear, gpa, skills, interests,
 * documents, experiences). Intentionally ignores sensitive personal identity
 * fields (full name, phone, email, home address, NIK/NIM, photo).
 */

import skillsData from "@/lib/data/skills.json";

import {
  normalizeExperiences,
  normalizeSkills,
  type ProfileExperience,
} from "./schema";

export type ParsedCvProfile = {
  programName: string | null;
  semester: string | null;
  finalYear: boolean;
  gpa: string | null;
  skills: string[];
  interests: string[];
  documents: string[];
  experiences: ProfileExperience[];
  matchedCount: number;
};

type MajorEntry = {
  canonical: string;
  aliases: string[];
};

const KNOWN_MAJORS: MajorEntry[] = [
  { canonical: "Ilmu Komunikasi", aliases: ["ilmu komunikasi", "communication science", "communications", "komunikasi"] },
  { canonical: "Public Relations", aliases: ["public relations", "hubungan masyarakat", "humas"] },
  { canonical: "Jurnalistik", aliases: ["jurnalistik", "journalism"] },
  { canonical: "Teknik Informatika", aliases: ["teknik informatika", "informatika", "computer science", "ilmu komputer", "informatics"] },
  { canonical: "Sistem Informasi", aliases: ["sistem informasi", "information systems", "manajemen informatika"] },
  { canonical: "Rekayasa Perangkat Lunak", aliases: ["rekayasa perangkat lunak", "software engineering"] },
  { canonical: "Sains Data", aliases: ["sains data", "data science", "teknologi sains data"] },
  { canonical: "Manajemen", aliases: ["manajemen bisnis", "manajemen", "management", "business management"] },
  { canonical: "Bisnis Digital", aliases: ["bisnis digital", "digital business"] },
  { canonical: "Akuntansi", aliases: ["akuntansi", "accounting"] },
  { canonical: "Ilmu Ekonomi", aliases: ["ilmu ekonomi", "ekonomi pembangunan", "economics"] },
  { canonical: "Administrasi Bisnis", aliases: ["administrasi bisnis", "administrasi niaga", "business administration"] },
  { canonical: "Administrasi Publik", aliases: ["administrasi publik", "administrasi negara", "public administration"] },
  { canonical: "Desain Komunikasi Visual", aliases: ["desain komunikasi visual", "dkv", "visual communication design"] },
  { canonical: "Desain Produk", aliases: ["desain produk", "product design", "desain grafis", "graphic design"] },
  { canonical: "Psikologi", aliases: ["psikologi", "psychology"] },
  { canonical: "Ilmu Hukum", aliases: ["ilmu hukum", "hukum", "law"] },
  { canonical: "Hubungan Internasional", aliases: ["hubungan internasional", "international relations"] },
  { canonical: "Ilmu Politik", aliases: ["ilmu politik", "political science"] },
  { canonical: "Sosiologi", aliases: ["sosiologi", "sociology"] },
  { canonical: "Statistika", aliases: ["statistika", "statistics"] },
  { canonical: "Matematika", aliases: ["matematika", "mathematics"] },
  { canonical: "Teknik Industri", aliases: ["teknik industri", "industrial engineering"] },
  { canonical: "Teknik Elektro", aliases: ["teknik elektro", "electrical engineering"] },
  { canonical: "Teknik Sipil", aliases: ["teknik sipil", "civil engineering"] },
  { canonical: "Teknik Mesin", aliases: ["teknik mesin", "mechanical engineering"] },
  { canonical: "Arsitektur", aliases: ["arsitektur", "architecture"] },
  { canonical: "Sastra Inggris", aliases: ["sastra inggris", "english literature", "pendidikan bahasa inggris"] },
  { canonical: "Farmasi", aliases: ["farmasi", "pharmacy"] },
  { canonical: "Kesehatan Masyarakat", aliases: ["kesehatan masyarakat", "public health"] },
  { canonical: "Pariwisata", aliases: ["pariwisata", "tourism", "hospitality"] },
  { canonical: "Agribisnis", aliases: ["agribisnis", "agribusiness"] },
];

const CATEGORY_TO_INTEREST: Record<string, string> = {
  komunikasi: "komunikasi",
  pr: "public relations",
  pemasaran: "pemasaran digital",
  desain: "desain grafis",
  data: "analisis data",
  tek: "teknologi & produk",
  bisnis: "bisnis & operasional",
  keuangan: "keuangan & akuntansi",
  hr: "human resources",
};

const INTEREST_KEYWORDS: { label: string; pattern: RegExp }[] = [
  { label: "public relations", pattern: /\b(public\s+relations?|humas|corporate\s+comm)\b/i },
  { label: "pemasaran digital", pattern: /\b(digital\s+marketing|social\s+media|seo|sem|content\s+marketing|brand)\b/i },
  { label: "pengembangan web", pattern: /\b(web\s+dev|frontend|front-end|backend|back-end|fullstack|full-stack|next\.?js|react)\b/i },
  { label: "desain ui/ux", pattern: /\b(ui\/?ux|product\s+design|figma|user\s+research)\b/i },
  { label: "analisis data", pattern: /\b(data\s+analy|business\s+intelligence|data\s+science|tableau|power\s+bi|sql)\b/i },
  { label: "desain grafis", pattern: /\b(graphic\s+design|desain\s+grafis|illustrator|photoshop|canva)\b/i },
  { label: "human resources", pattern: /\b(human\s+resources?|recruitment|talent\s+acquisition|people\s+ops)\b/i },
  { label: "keuangan", pattern: /\b(finance|accounting|akuntansi|audit|financial\s+modeling)\b/i },
  { label: "manajemen proyek", pattern: /\b(project\s+management|product\s+management|scrum|agile)\b/i },
];

const SECTION_HEADER_EXPERIENCE =
  /^(?:pengalaman(?:\s+(?:kerja|organisasi|kepanitiaan|magang|proyek))?|riwayat\s+pengalaman|organisasi(?:\s+(?:&|dan)\s+kepanitiaan)?|kepanitiaan|proyek(?:\s+unggulan)?|(?:work|internship|organizational?|project|leadership|volunteer)\s+experiences?|experiences?|projects?|organizations?)\s*:?$/i;

const SECTION_HEADER_OTHER =
  /^(?:pendidikan|education|keahlian|keterampilan|skills?|technical\s+skills?|hard\s+skills?|soft\s+skills?|sertifikasi|certifications?|licenses?|prestasi|penghargaan|achievements?|awards?|bahasa|languages?|kontak|contact|tentang\s+saya|profil|summary|about\s+me|minat|interests?|referensi|references?)\s*:?$/i;

const PERIOD_RE =
  /(?:(?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)[a-z]*\.?\s+)?(?:20\d{2})\s*(?:[-–—]|s\.?\/?d\.?|sampai|hingga|to)\s*(?:(?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)[a-z]*\.?\s+)?(?:20\d{2}|sekarang|present|now|saat\s+ini)/i;

const PII_LINE_RE =
  /(@[a-z0-9.-]+\.[a-z]{2,})|(\+62|08\d{2}[-\s]?\d{3,4})|(linkedin\.com\/in)|(github\.com\/)/i;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWordMatch(haystack: string, term: string): boolean {
  const escaped = escapeRegex(term.trim().toLowerCase());
  if (!escaped) return false;
  const pattern = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i");
  return pattern.test(haystack);
}

function extractProgramName(text: string): string | null {
  const lower = text.toLowerCase();
  for (const major of KNOWN_MAJORS) {
    for (const alias of major.aliases) {
      if (hasWordMatch(lower, alias)) {
        return major.canonical;
      }
    }
  }

  // Fallback pattern: "S1 Teknik Geologi" / "Bachelor of Computer Engineering" / "Program Studi ..."
  const explicit =
    /(?:program\s+studi|prodi|jurusan|s1|d3|d4|sarjana|bachelor\s+of(?:\s+science\s+in|\s+arts\s+in)?)\s*[:–-]?\s*([A-Za-z][A-Za-z\s&]{2,42})/i.exec(
      text,
    );
  if (explicit) {
    const candidate = explicit[1]
      .split(/\r?\n|,|\||•|–|-|\(/)[0]
      .replace(/\s+/g, " ")
      .trim();
    if (candidate.length >= 3 && candidate.length <= 45) {
      return candidate;
    }
  }
  return null;
}

function extractGpa(text: string): string | null {
  const match =
    /(?:ipk|gpa|cgpa|indeks\s+prestasi(?:\s+kumulatif)?)\s*[:=]?\s*([0-4][.,]\d{1,2})(?:\s*\/\s*4(?:[.,]0{1,2})?)?/i.exec(
      text,
    );
  if (!match) return null;
  const numeric = Number(match[1].replace(",", "."));
  if (Number.isNaN(numeric) || numeric <= 0 || numeric > 4) return null;
  return numeric.toFixed(2).replace(".", ",");
}

function extractSemester(text: string): { semester: string | null; finalYear: boolean } {
  const finalYear =
    /\b(?:tingkat\s+akhir|semester\s+akhir|mahasiswa\s+akhir|final[\s-]year|fresh\s+graduate)\b/i.test(
      text,
    );
  const semMatch = /\b(?:semester|smt\.?)\s*[:=]?\s*(1[0-4]|[1-9])\b/i.exec(text);
  const semester = semMatch ? semMatch[1] : null;
  return { semester, finalYear };
}

function extractSkillsAndInterests(text: string): {
  skills: string[];
  interests: string[];
} {
  const lower = text.toLowerCase();
  const matchedSkills: string[] = [];
  const categoryCounts = new Map<string, number>();

  for (const item of skillsData.skills) {
    const terms = [item.key, ...item.aliases];
    const hit = terms.some((term) => hasWordMatch(lower, term));
    if (hit) {
      matchedSkills.push(item.key);
      categoryCounts.set(item.category, (categoryCounts.get(item.category) ?? 0) + 1);
    }
  }

  const interests: string[] = [];
  for (const { label, pattern } of INTEREST_KEYWORDS) {
    if (pattern.test(text)) {
      interests.push(label);
    }
  }

  const topCategories = Array.from(categoryCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  for (const [cat] of topCategories) {
    const mapped = CATEGORY_TO_INTEREST[cat];
    if (mapped) interests.push(mapped);
  }

  return {
    skills: normalizeSkills(matchedSkills, 20),
    interests: normalizeSkills(interests, 6),
  };
}

function extractDocuments(text: string): string[] {
  const docs = new Set<string>(["cv"]);
  if (/\b(?:portofolio|portfolio|behance\.net|dribbble\.com|github\.com)\b/i.test(text)) {
    docs.add("portofolio");
  }
  if (/\b(?:sertifikat|sertifikasi|certificate|certification)\b/i.test(text)) {
    docs.add("sertifikat");
  }
  if (/\b(?:transkrip|transcript)\b/i.test(text)) {
    docs.add("transkrip");
  }
  return Array.from(docs);
}

function splitRoleAndOrg(headerLine: string): { title: string; organization: string } {
  const clean = headerLine
    .replace(PERIOD_RE, "")
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/^[-•*▪●–—]\s*/, "")
    .replace(/[|•,–-]\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();

  // Patterns: "Role — Org", "Role | Org", "Role at Org", "Role di Org"
  const sepMatch = /^(.+?)\s+(?:—|–|-|\||@|at|di)\s+(.+)$/i.exec(clean);
  if (sepMatch) {
    return {
      title: sepMatch[1].trim(),
      organization: sepMatch[2].trim(),
    };
  }
  const commaMatch = /^([^,]{3,60}),\s*(.{2,60})$/.exec(clean);
  if (commaMatch) {
    return {
      title: commaMatch[1].trim(),
      organization: commaMatch[2].trim(),
    };
  }
  return { title: clean, organization: "" };
}

function extractExperiences(text: string): ProfileExperience[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const items: ProfileExperience[] = [];
  let inExpSection = false;
  let current: ProfileExperience | null = null;

  const pushCurrent = () => {
    if (current && (current.title || current.organization)) {
      items.push(current);
    }
    current = null;
  };

  for (const line of lines) {
    if (SECTION_HEADER_EXPERIENCE.test(line)) {
      pushCurrent();
      inExpSection = true;
      continue;
    }
    if (SECTION_HEADER_OTHER.test(line)) {
      pushCurrent();
      inExpSection = false;
      continue;
    }
    if (!inExpSection) continue;
    if (PII_LINE_RE.test(line)) continue;

    const isBullet = /^[-•*▪●]\s+/.test(line);
    const periodMatch = PERIOD_RE.exec(line);

    if (periodMatch && !isBullet) {
      pushCurrent();
      const period = periodMatch[0].trim();
      const { title, organization } = splitRoleAndOrg(line);
      current = { title, organization, period, highlight: "" };
      continue;
    }

    if (isBullet) {
      const bulletText = line.replace(/^[-•*▪●]\s+/, "").trim();
      if (current && !current.highlight) {
        current.highlight = bulletText;
      } else if (current && current.highlight.length < 140) {
        current.highlight = `${current.highlight}; ${bulletText}`;
      }
      continue;
    }

    // Non-bullet line without period inside experience section
    if (!current) {
      const { title, organization } = splitRoleAndOrg(line);
      if (title.length >= 3 && title.length <= 100) {
        current = { title, organization, period: "", highlight: "" };
      }
    } else if (!current.organization && line.length <= 80 && !/[.!?]$/.test(line)) {
      current.organization = line;
    } else if (!current.highlight) {
      current.highlight = line;
    }
  }
  pushCurrent();

  return normalizeExperiences(items, 6);
}

/**
 * Deterministically parse plain text from a student's CV into profile suggestions.
 * Pure function — no network calls, no LLM, no PII output.
 */
export function parseCvText(rawText: string): ParsedCvProfile {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  const programName = extractProgramName(normalized);
  const { semester, finalYear } = extractSemester(normalized);
  const gpa = extractGpa(normalized);
  const { skills, interests } = extractSkillsAndInterests(normalized);
  const documents = extractDocuments(normalized);
  const experiences = extractExperiences(normalized);

  const matchedCount =
    (programName ? 1 : 0) +
    (semester || finalYear ? 1 : 0) +
    (gpa ? 1 : 0) +
    (skills.length > 0 ? 1 : 0) +
    (interests.length > 0 ? 1 : 0) +
    (experiences.length > 0 ? 1 : 0);

  return {
    programName,
    semester,
    finalYear,
    gpa,
    skills,
    interests,
    documents,
    experiences,
    matchedCount,
  };
}

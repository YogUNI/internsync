/**
 * 100% client-side deterministic CV parser v2 (ADR 0014, Golden Rule #3).
 *
 * Improvements over v1:
 * - True section segmentation (education, experience, projects, skills, certifications, summary)
 * - Education-first, longest-match-first major detection (48+ Indonesian majors) so skills like
 *   "komunikasi" or "manajemen waktu" never hijack Program Studi
 * - Rich 120+ skill dictionary + direct tokenization of the CV's own Skills/Tech Stack section
 * - Smart semester inference from Education entry year ("2023 - Sekarang") with transparent flag
 * - Multi-layout experience & project extraction (inline dates, next-line dates, tabular pipes)
 * - Strict PII exclusion (never outputs email, phone, address, NIM/NIK)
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
  semesterEstimated?: boolean;
  semesterNote?: string | null;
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
  /** Single-word ambiguous aliases only trusted inside Education or after a degree prefix. */
  educationOnlyAliases?: string[];
};

const KNOWN_MAJORS: MajorEntry[] = [
  // Teknologi & Komputer
  {
    canonical: "Sistem dan Teknologi Informasi",
    aliases: ["sistem dan teknologi informasi", "information systems and technology"],
  },
  {
    canonical: "Teknik Informatika",
    aliases: [
      "teknik informatika",
      "computer science",
      "ilmu komputer",
      "informatics engineering",
      "informatics",
      "informatika",
    ],
  },
  {
    canonical: "Sistem Informasi",
    aliases: ["sistem informasi", "information systems", "manajemen informatika"],
  },
  {
    canonical: "Teknologi Informasi",
    aliases: ["teknologi informasi", "information technology"],
  },
  {
    canonical: "Rekayasa Perangkat Lunak",
    aliases: ["rekayasa perangkat lunak", "software engineering"],
  },
  {
    canonical: "Teknik Komputer",
    aliases: ["teknik komputer", "sistem komputer", "computer engineering"],
  },
  {
    canonical: "Sains Data",
    aliases: ["sains data", "teknologi sains data", "data science", "rekayasa data"],
  },
  {
    canonical: "Keamanan Siber",
    aliases: ["keamanan siber", "cyber security", "cybersecurity", "rekayasa keamanan siber"],
  },
  // Komunikasi, Media & Desain
  {
    canonical: "Desain Komunikasi Visual",
    aliases: ["desain komunikasi visual", "visual communication design", "dkv"],
  },
  {
    canonical: "Ilmu Komunikasi",
    aliases: ["ilmu komunikasi", "communication science", "communication studies"],
    educationOnlyAliases: ["komunikasi", "communications"],
  },
  {
    canonical: "Public Relations",
    aliases: ["public relations", "hubungan masyarakat", "humas"],
  },
  {
    canonical: "Jurnalistik",
    aliases: ["jurnalistik", "journalism"],
  },
  {
    canonical: "Penyiaran",
    aliases: ["penyiaran", "broadcasting", "film dan televisi", "televisi dan film"],
  },
  {
    canonical: "Desain Produk",
    aliases: ["desain produk", "product design", "desain industri"],
  },
  {
    canonical: "Desain Grafis",
    aliases: ["desain grafis", "graphic design"],
  },
  {
    canonical: "Desain Interior",
    aliases: ["desain interior", "interior design"],
  },
  // Ekonomi, Bisnis & Manajemen
  {
    canonical: "Bisnis Digital",
    aliases: ["bisnis digital", "digital business"],
  },
  {
    canonical: "Manajemen Pemasaran",
    aliases: ["manajemen pemasaran", "marketing management"],
  },
  {
    canonical: "Manajemen",
    aliases: ["manajemen bisnis", "business management"],
    educationOnlyAliases: ["manajemen", "management"],
  },
  {
    canonical: "Kewirausahaan",
    aliases: ["kewirausahaan", "entrepreneurship"],
  },
  {
    canonical: "Akuntansi",
    aliases: ["ilmu akuntansi", "accounting"],
    educationOnlyAliases: ["akuntansi"],
  },
  {
    canonical: "Perpajakan",
    aliases: ["perpajakan", "administrasi perpajakan", "taxation"],
  },
  {
    canonical: "Ilmu Ekonomi",
    aliases: ["ilmu ekonomi", "ekonomi pembangunan", "ekonomi syariah", "economics"],
  },
  {
    canonical: "Perbankan Syariah",
    aliases: ["perbankan syariah", "keuangan dan perbankan"],
  },
  {
    canonical: "Administrasi Bisnis",
    aliases: ["administrasi bisnis", "administrasi niaga", "business administration"],
  },
  {
    canonical: "Administrasi Publik",
    aliases: ["administrasi publik", "administrasi negara", "public administration"],
  },
  // Sosial, Hukum & Humaniora
  {
    canonical: "Psikologi",
    aliases: ["ilmu psikologi", "psychology"],
    educationOnlyAliases: ["psikologi"],
  },
  {
    canonical: "Ilmu Hukum",
    aliases: ["ilmu hukum", "hukum bisnis", "law"],
    educationOnlyAliases: ["hukum"],
  },
  {
    canonical: "Hubungan Internasional",
    aliases: ["hubungan internasional", "international relations"],
  },
  {
    canonical: "Ilmu Politik",
    aliases: ["ilmu politik", "political science"],
  },
  {
    canonical: "Ilmu Pemerintahan",
    aliases: ["ilmu pemerintahan"],
  },
  {
    canonical: "Sosiologi",
    aliases: ["sosiologi", "sociology"],
  },
  {
    canonical: "Sastra Inggris",
    aliases: ["sastra inggris", "english literature", "pendidikan bahasa inggris", "bahasa inggris"],
  },
  {
    canonical: "Sastra Indonesia",
    aliases: ["sastra indonesia", "pendidikan bahasa indonesia"],
  },
  {
    canonical: "Sastra Jepang",
    aliases: ["sastra jepang", "bahasa jepang"],
  },
  // MIPA & Teknik
  {
    canonical: "Statistika",
    aliases: ["statistika", "statistics"],
  },
  {
    canonical: "Matematika",
    aliases: ["matematika", "mathematics", "aktuaria", "ilmu aktuaria"],
  },
  {
    canonical: "Teknik Industri",
    aliases: ["teknik industri", "industrial engineering"],
  },
  {
    canonical: "Teknik Elektro",
    aliases: ["teknik elektro", "electrical engineering"],
  },
  {
    canonical: "Teknik Sipil",
    aliases: ["teknik sipil", "civil engineering"],
  },
  {
    canonical: "Teknik Mesin",
    aliases: ["teknik mesin", "mechanical engineering"],
  },
  {
    canonical: "Teknik Kimia",
    aliases: ["teknik kimia", "chemical engineering"],
  },
  {
    canonical: "Teknik Lingkungan",
    aliases: ["teknik lingkungan", "environmental engineering"],
  },
  {
    canonical: "Arsitektur",
    aliases: ["arsitektur", "architecture"],
  },
  {
    canonical: "Perencanaan Wilayah dan Kota",
    aliases: ["perencanaan wilayah dan kota", "urban and regional planning", "planologi"],
  },
  {
    canonical: "Teknologi Pangan",
    aliases: ["teknologi pangan", "ilmu dan teknologi pangan", "food technology"],
  },
  // Kesehatan, Pertanian & Pariwisata
  {
    canonical: "Farmasi",
    aliases: ["farmasi", "pharmacy"],
  },
  {
    canonical: "Kesehatan Masyarakat",
    aliases: ["kesehatan masyarakat", "public health"],
  },
  {
    canonical: "Ilmu Gizi",
    aliases: ["ilmu gizi", "nutrition"],
  },
  {
    canonical: "Keperawatan",
    aliases: ["ilmu keperawatan", "keperawatan", "nursing"],
  },
  {
    canonical: "Pariwisata",
    aliases: ["pariwisata", "usaha perjalanan wisata", "perhotelan", "hospitality", "tourism"],
  },
  {
    canonical: "Agribisnis",
    aliases: ["agribisnis", "agribusiness"],
  },
  {
    canonical: "Agroteknologi",
    aliases: ["agroteknologi", "agronomi"],
  },
];

type SkillDictEntry = {
  key: string;
  aliases: string[];
  category: string;
};

/** Comprehensive 110+ canonical skill dictionary complementing schema/skills_taxonomy.yaml. */
const EXTENDED_SKILLS: SkillDictEntry[] = [
  // Web, Mobile & Backend Engineering
  { key: "react", aliases: ["reactjs", "react.js", "react native"], category: "tek" },
  { key: "next.js", aliases: ["nextjs", "next js"], category: "tek" },
  { key: "typescript", aliases: ["ts"], category: "tek" },
  { key: "html", aliases: ["html5"], category: "tek" },
  { key: "css", aliases: ["css3", "scss", "sass"], category: "tek" },
  { key: "tailwind css", aliases: ["tailwindcss", "tailwind"], category: "tek" },
  { key: "bootstrap", aliases: ["bootstrap 5"], category: "tek" },
  { key: "vue.js", aliases: ["vuejs", "vue"], category: "tek" },
  { key: "angular", aliases: ["angularjs"], category: "tek" },
  { key: "node.js", aliases: ["nodejs", "node js"], category: "tek" },
  { key: "express.js", aliases: ["expressjs", "express js"], category: "tek" },
  { key: "fastapi", aliases: ["fast api"], category: "tek" },
  { key: "django", aliases: ["django rest framework"], category: "tek" },
  { key: "flask", aliases: [], category: "tek" },
  { key: "php", aliases: [], category: "tek" },
  { key: "laravel", aliases: [], category: "tek" },
  { key: "codeigniter", aliases: [], category: "tek" },
  { key: "java", aliases: ["spring boot", "springboot"], category: "tek" },
  { key: "golang", aliases: ["go lang"], category: "tek" },
  { key: "c++", aliases: ["cpp"], category: "tek" },
  { key: "c#", aliases: ["csharp", ".net", "asp.net"], category: "tek" },
  { key: "flutter", aliases: ["dart"], category: "tek" },
  { key: "kotlin", aliases: ["android studio", "jetpack compose"], category: "tek" },
  { key: "swift", aliases: ["swiftui", "ios development"], category: "tek" },
  { key: "postgresql", aliases: ["postgres"], category: "data" },
  { key: "mysql", aliases: ["mariadb"], category: "data" },
  { key: "mongodb", aliases: ["mongo"], category: "data" },
  { key: "redis", aliases: [], category: "tek" },
  { key: "supabase", aliases: [], category: "tek" },
  { key: "firebase", aliases: ["firestore"], category: "tek" },
  { key: "prisma", aliases: ["prisma orm"], category: "tek" },
  { key: "rest api", aliases: ["restful api", "restful", "api integration"], category: "tek" },
  { key: "graphql", aliases: [], category: "tek" },
  { key: "git", aliases: ["github", "gitlab"], category: "tek" },
  { key: "docker", aliases: ["docker compose", "containerization"], category: "tek" },
  { key: "linux", aliases: ["ubuntu", "bash"], category: "tek" },
  { key: "aws", aliases: ["amazon web services"], category: "tek" },
  { key: "gcp", aliases: ["google cloud", "google cloud platform"], category: "tek" },
  { key: "vercel", aliases: [], category: "tek" },
  { key: "ci/cd", aliases: ["github actions"], category: "tek" },
  { key: "testing", aliases: ["unit testing", "vitest", "jest", "playwright", "cypress", "qa", "quality assurance"], category: "tek" },
  { key: "wordpress", aliases: ["elementor"], category: "tek" },

  // Data, AI & Analytics
  { key: "machine learning", aliases: ["ml", "pemelajaran mesin"], category: "data" },
  { key: "deep learning", aliases: ["neural network"], category: "data" },
  { key: "tensorflow", aliases: ["keras"], category: "data" },
  { key: "pytorch", aliases: [], category: "data" },
  { key: "scikit-learn", aliases: ["sklearn"], category: "data" },
  { key: "pandas", aliases: ["numpy"], category: "data" },
  { key: "tableau", aliases: [], category: "data" },
  { key: "power bi", aliases: ["microsoft power bi", "powerbi"], category: "data" },
  { key: "looker studio", aliases: ["google data studio"], category: "data" },
  { key: "spss", aliases: ["ibm spss"], category: "data" },
  { key: "data visualization", aliases: ["visualisasi data"], category: "data" },
  { key: "nlp", aliases: ["natural language processing"], category: "data" },
  { key: "computer vision", aliases: ["opencv", "yolo"], category: "data" },

  // UI/UX, Graphic Design & Multimedia
  { key: "ui/ux design", aliases: ["ui/ux", "ui ux", "user interface", "user experience", "ux design", "ui design"], category: "desain" },
  { key: "wireframing", aliases: ["wireframe"], category: "desain" },
  { key: "prototyping", aliases: ["prototype"], category: "desain" },
  { key: "user research", aliases: ["ux research", "usability testing"], category: "desain" },
  { key: "adobe illustrator", aliases: ["illustrator"], category: "desain" },
  { key: "adobe premiere pro", aliases: ["premiere pro", "adobe premiere"], category: "desain" },
  { key: "after effects", aliases: ["adobe after effects"], category: "desain" },
  { key: "capcut", aliases: [], category: "desain" },
  { key: "blender", aliases: ["blender 3d"], category: "desain" },
  { key: "coreldraw", aliases: ["corel draw"], category: "desain" },
  { key: "adobe indesign", aliases: ["indesign"], category: "desain" },
  { key: "adobe lightroom", aliases: ["lightroom"], category: "desain" },
  { key: "video editing", aliases: ["editing video", "penyuntingan video"], category: "desain" },
  { key: "fotografi", aliases: ["photography"], category: "desain" },
  { key: "desain grafis", aliases: ["graphic design"], category: "desain" },

  // Marketing, PR & Communication
  { key: "digital marketing", aliases: ["pemasaran digital"], category: "pemasaran" },
  { key: "sem", aliases: ["google ads", "search engine marketing"], category: "pemasaran" },
  { key: "google analytics", aliases: ["ga4"], category: "pemasaran" },
  { key: "meta ads", aliases: ["facebook ads", "instagram ads"], category: "pemasaran" },
  { key: "tiktok ads", aliases: ["tiktok marketing"], category: "pemasaran" },
  { key: "content creation", aliases: ["pembuatan konten", "content creator", "konten kreatif"], category: "pemasaran" },
  { key: "brand strategy", aliases: ["branding", "brand management"], category: "pemasaran" },
  { key: "public relations", aliases: ["humas", "hubungan masyarakat", "press release", "rilis media"], category: "pr" },
  { key: "storytelling", aliases: [], category: "komunikasi" },

  // Business, Product, Finance, HR & Productivity
  { key: "microsoft office", aliases: ["ms office"], category: "bisnis" },
  { key: "google workspace", aliases: ["google docs", "google sheets", "google slides"], category: "bisnis" },
  { key: "notion", aliases: [], category: "bisnis" },
  { key: "trello", aliases: [], category: "bisnis" },
  { key: "jira", aliases: ["confluence"], category: "bisnis" },
  { key: "product management", aliases: ["manajemen produk"], category: "bisnis" },
  { key: "scrum", aliases: ["agile"], category: "bisnis" },
  { key: "business analysis", aliases: ["analisis bisnis", "business analyst"], category: "bisnis" },
  { key: "market research", aliases: ["riset pasar"], category: "bisnis" },
  { key: "accounting", aliases: ["akuntansi", "jurnal akuntansi", "laporan keuangan"], category: "keuangan" },
  { key: "financial modeling", aliases: ["analisis keuangan", "financial analysis"], category: "keuangan" },
  { key: "accurate", aliases: ["accurate online", "myob", "zahir"], category: "keuangan" },
  { key: "sap", aliases: ["erp"], category: "keuangan" },
  { key: "perpajakan", aliases: ["taxation", "brevet pajak", "e-faktur"], category: "keuangan" },
  { key: "recruitment", aliases: ["rekrutmen", "talent acquisition", "screening cv"], category: "hr" },
  { key: "hr administration", aliases: ["administrasi hr", "human resources", "people operations"], category: "hr" },
  { key: "negosiasi", aliases: ["negotiation"], category: "bisnis" },
  { key: "administrasi", aliases: ["office administration", "administrasi perkantoran"], category: "bisnis" },

  // Engineering & CAD
  { key: "autocad", aliases: ["auto cad"], category: "teknik" },
  { key: "solidworks", aliases: [], category: "teknik" },
  { key: "sketchup", aliases: [], category: "teknik" },
  { key: "revit", aliases: [], category: "teknik" },
  { key: "matlab", aliases: [], category: "teknik" },
  { key: "gis", aliases: ["arcgis", "qgis"], category: "teknik" },

  // Soft Skills & Languages
  { key: "kepemimpinan", aliases: ["leadership"], category: "soft" },
  { key: "problem solving", aliases: ["pemecahan masalah", "analytical thinking", "critical thinking"], category: "soft" },
  { key: "manajemen waktu", aliases: ["time management"], category: "soft" },
  { key: "bahasa jepang", aliases: ["jlpt"], category: "bahasa" },
  { key: "bahasa mandarin", aliases: ["hsk"], category: "bahasa" },
];

const ALL_SKILL_ENTRIES: SkillDictEntry[] = (() => {
  const byKey = new Map<string, SkillDictEntry>();
  for (const item of skillsData.skills) {
    byKey.set(item.key.toLowerCase(), {
      key: item.key.toLowerCase(),
      aliases: item.aliases.map((a) => a.toLowerCase()),
      category: item.category,
    });
  }
  for (const item of EXTENDED_SKILLS) {
    const k = item.key.toLowerCase();
    const existing = byKey.get(k);
    if (existing) {
      existing.aliases = Array.from(
        new Set([...existing.aliases, ...item.aliases.map((a) => a.toLowerCase())]),
      );
    } else {
      byKey.set(k, {
        key: k,
        aliases: item.aliases.map((a) => a.toLowerCase()),
        category: item.category,
      });
    }
  }
  return Array.from(byKey.values());
})();

const ALIAS_TO_CANONICAL_SKILL = (() => {
  const map = new Map<string, string>();
  for (const entry of ALL_SKILL_ENTRIES) {
    map.set(entry.key, entry.key);
    for (const alias of entry.aliases) {
      map.set(alias, entry.key);
    }
  }
  return map;
})();

const CATEGORY_TO_INTEREST: Record<string, string> = {
  komunikasi: "komunikasi",
  pr: "public relations",
  pemasaran: "pemasaran digital",
  desain: "desain grafis",
  data: "analisis data",
  tek: "teknologi & produk",
  pemrograman: "pengembangan perangkat lunak",
  web_mobile: "pengembangan web",
  devops: "teknologi & produk",
  qa_security: "teknologi & produk",
  bisnis: "bisnis & operasional",
  manajemen: "manajemen proyek",
  keuangan: "keuangan & akuntansi",
  hr: "human resources",
  teknik: "rekayasa & teknik",
  hukum: "hukum & kepatuhan",
};

const INTEREST_KEYWORDS: { label: string; pattern: RegExp }[] = [
  { label: "public relations", pattern: /\b(public\s+relations?|humas|corporate\s+comm)\b/i },
  { label: "pemasaran digital", pattern: /\b(digital\s+marketing|social\s+media|seo|sem|content\s+marketing|meta\s+ads)\b/i },
  { label: "pengembangan web", pattern: /\b(web\s+dev|frontend|front-end|backend|back-end|fullstack|full-stack|next\.?js|react|laravel)\b/i },
  { label: "pengembangan mobile", pattern: /\b(mobile\s+dev|flutter|kotlin|swift|android\s+dev|ios\s+dev)\b/i },
  { label: "desain ui/ux", pattern: /\b(ui\/?ux|product\s+design|figma|user\s+research|wirefram)\b/i },
  { label: "analisis data", pattern: /\b(data\s+analy|business\s+intelligence|data\s+science|tableau|power\s+bi|machine\s+learning)\b/i },
  { label: "desain grafis", pattern: /\b(graphic\s+design|desain\s+grafis|illustrator|photoshop|canva)\b/i },
  { label: "human resources", pattern: /\b(human\s+resources?|recruitment|talent\s+acquisition|people\s+ops)\b/i },
  { label: "keuangan", pattern: /\b(finance|accounting|akuntansi|audit|financial\s+modeling|perpajakan)\b/i },
  { label: "manajemen proyek", pattern: /\b(project\s+management|product\s+management|scrum|agile)\b/i },
];

type SectionKind =
  | "header"
  | "summary"
  | "education"
  | "experience"
  | "projects"
  | "skills"
  | "certifications"
  | "other";

const SECTION_PATTERNS: { kind: SectionKind; pattern: RegExp }[] = [
  {
    kind: "education",
    pattern:
      /^(?:riwayat\s+)?(?:pendidikan(?:\s+formal)?|education(?:\s+background)?|academic\s+background)$/i,
  },
  {
    kind: "projects",
    pattern:
      /^(?:daftar\s+)?(?:proyek(?:\s+(?:unggulan|terpilih|akademik|pribadi))?|portofolio\s+proyek|projects?(?:\s+(?:&|and)\s+portfolios?)?|selected\s+projects?|personal\s+projects?|academic\s+projects?)$/i,
  },
  {
    kind: "experience",
    pattern:
      /^(?:riwayat\s+)?(?:pengalaman(?:\s+(?:kerja|magang|organisasi|kepanitiaan|relawan|proyek|kerja\s*(?:&|dan)\s*magang|organisasi\s*(?:&|dan)\s*kepanitiaan))?|organisasi(?:\s*(?:&|dan)\s*kepanitiaan)?|kepanitiaan|pengalaman\s+magang|(?:work|working|internship|professional|organizational?|organization|leadership|volunteer(?:ing)?|relevant|practical)\s+experiences?(?:\s*(?:&|and)\s*(?:organizations?|projects?))?|experiences?|organizations?|activities)$/i,
  },
  {
    kind: "skills",
    pattern:
      /^(?:keahlian(?:\s*(?:&|dan)\s*(?:kompetensi|alat|tools))?|keterampilan(?:\s*(?:teknis|kerja))?|kemampuan(?:\s*(?:&|dan)\s*keahlian)?|kompetensi|skills?(?:\s*(?:&|and)\s*(?:tools|competencies|technologies|abilities))?|technical\s+skills?|hard\s+skills?|soft\s+skills?|hard\s*(?:&|and)\s*soft\s+skills?|tech\s+stack|tools(?:\s*(?:&|and)\s*technologies)?|core\s+competencies)$/i,
  },
  {
    kind: "certifications",
    pattern:
      /^(?:sertifikasi(?:\s*(?:&|dan)\s*(?:pelatihan|lisensi|penghargaan))?|pelatihan(?:\s*(?:&|dan)\s*sertifikasi)?|certifications?(?:\s*(?:&|and)\s*(?:licenses?|courses?|trainings?))?|licenses?(?:\s*(?:&|and)\s*certifications?)?|prestasi(?:\s*(?:&|dan)\s*penghargaan)?|penghargaan|achievements?(?:\s*(?:&|and)\s*awards?)?|awards?|honors?)$/i,
  },
  {
    kind: "summary",
    pattern:
      /^(?:tentang\s+saya|profil(?:\s+singkat)?|ringkasan(?:\s+profil)?|deskripsi\s+diri|about(?:\s+me)?|profile|summary|professional\s+summary|objective|career\s+objective)$/i,
  },
  {
    kind: "other",
    pattern:
      /^(?:bahasa|languages?|kontak|contact(?:\s+info(?:rmation)?)?|informasi\s+pribadi|data\s+pribadi|personal\s+(?:info(?:rmation)?|details?)|minat(?:\s*(?:&|dan)\s*hobi)?|hobi|interests?|hobbies|referensi|references?)$/i,
  },
];

const MONTH_TOKEN =
  "(?:jan(?:uari|uary)?|feb(?:ruari|ruary)?|mar(?:et|ch)?|apr(?:il)?|mei|may|jun(?:i|e)?|jul(?:i|y)?|agu(?:stus)?|aug(?:ust)?|sep(?:t(?:ember)?)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|des(?:ember)?|dec(?:ember)?)";

const PERIOD_RANGE_RE = new RegExp(
  `(?:(?:${MONTH_TOKEN}\\.?\\s+)?(?:20\\d{2}|19\\d{2})|(?:0?[1-9]|1[0-2])[/.](?:20\\d{2}))\\s*(?:[-–—~]|s\\.?/?d\\.?|sampai|hingga|to)\\s*(?:(?:${MONTH_TOKEN}\\.?\\s+)?(?:20\\d{2}|19\\d{2})|(?:0?[1-9]|1[0-2])[/.](?:20\\d{2})|sekarang|present|now|saat\\s+ini|kini|current|ongoing)`,
  "i",
);

const SINGLE_MONTH_YEAR_RE = new RegExp(
  `\\b${MONTH_TOKEN}\\.?\\s+20\\d{2}\\b`,
  "i",
);

const PII_LINE_RE =
  /(@[a-z0-9.-]+\.[a-z]{2,})|(\+62|(?<!\d)08\d{2}[-\s]?\d{3,4})|(linkedin\.com\/in\/)|(github\.com\/[^\s]+)|(instagram\.com\/)|(\bjl\.?\s+[a-z])|(\bjalan\s+[a-z])|(\bnik\s*[:=])|(\bnim\s*[:=])/i;

const DEGREE_PREFIX_RE =
  /\b(?:s-?1|d-?3|d-?4|sarjana|diploma|program\s+studi|prodi|jurusan|bachelor(?:\s+of(?:\s+science|\s+arts|\s+computer\s+science|\s+engineering|\s+economics)?)?(?:\s+in)?|major(?:ing)?\s+in|fakultas)\b/i;

const SKILL_NOISE_WORDS = new Set([
  "hard skills",
  "soft skills",
  "technical skills",
  "skills",
  "keahlian",
  "keterampilan",
  "bahasa",
  "languages",
  "tools",
  "frameworks",
  "framework",
  "libraries",
  "programming",
  "programming languages",
  "bahasa pemrograman",
  "databases",
  "database",
  "frontend",
  "backend",
  "fullstack",
  "mobile",
  "design",
  "desain",
  "lainnya",
  "others",
  "other",
  "intermediate",
  "advanced",
  "beginner",
  "basic",
  "fluent",
  "native",
  "proficient",
  "menengah",
  "mahir",
  "dasar",
  "aktif",
  "pasif",
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWordMatch(haystack: string, term: string): boolean {
  const escaped = escapeRegex(term.trim().toLowerCase());
  if (!escaped) return false;
  const pattern = new RegExp(`(?<![a-z0-9+#.])${escaped}(?![a-z0-9+#])`, "i");
  return pattern.test(haystack);
}

function cleanHeaderCandidate(line: string): string {
  return line
    .replace(/^[0-9]+[.)]\s*/, "")
    .replace(/^[-•*▪●═─—–_=|]+\s*/, "")
    .replace(/\s*[-•*▪●═─—–_=|:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function detectSectionHeader(line: string): SectionKind | null {
  if (line.length > 64) return null;
  const cleaned = cleanHeaderCandidate(line);
  if (!cleaned || cleaned.length > 52) return null;
  for (const { kind, pattern } of SECTION_PATTERNS) {
    if (pattern.test(cleaned)) return kind;
  }
  return null;
}

export function segmentCvSections(text: string): Record<SectionKind, string[]> {
  const sections: Record<SectionKind, string[]> = {
    header: [],
    summary: [],
    education: [],
    experience: [],
    projects: [],
    skills: [],
    certifications: [],
    other: [],
  };

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  let current: SectionKind = "header";
  for (const line of lines) {
    const heading = detectSectionHeader(line);
    if (heading) {
      current = heading;
      continue;
    }
    const inlineMatch = /^([A-Za-z][A-Za-z\s&/]{2,34})\s*:\s+(.+)$/.exec(line);
    if (inlineMatch) {
      const inlineHeading = detectSectionHeader(inlineMatch[1]);
      if (inlineHeading) {
        current = inlineHeading;
        sections[current].push(inlineMatch[2].trim());
        continue;
      }
    }
    sections[current].push(line);
  }
  return sections;
}

function findBestMajorInText(
  text: string,
  allowEducationOnlyAliases: boolean,
): string | null {
  const lower = text.toLowerCase();
  const candidates: { canonical: string; aliasLen: number; index: number }[] = [];

  for (const major of KNOWN_MAJORS) {
    const aliasPool = allowEducationOnlyAliases
      ? [...major.aliases, ...(major.educationOnlyAliases ?? [])]
      : major.aliases;

    for (const alias of aliasPool) {
      const escaped = escapeRegex(alias.trim().toLowerCase());
      const re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i");
      const m = re.exec(lower);
      if (m) {
        candidates.push({
          canonical: major.canonical,
          aliasLen: alias.length,
          index: m.index,
        });
      }
    }
  }

  if (candidates.length === 0) return null;
  // Longest match wins (e.g. "desain komunikasi visual" > "komunikasi"); tie-break by earliest occurrence
  candidates.sort((a, b) => b.aliasLen - a.aliasLen || a.index - b.index);
  return candidates[0].canonical;
}

function extractExplicitDegreeMajor(text: string): string | null {
  const explicit =
    /(?:program\s+studi|prodi|jurusan|s-?1|d-?3|d-?4|sarjana|bachelor\s+of(?:\s+science\s+in|\s+arts\s+in|\s+engineering\s+in)?|major(?:ing)?\s+in)\s*[:–-]?\s*([A-Za-z][A-Za-z\s&]{2,46})/i.exec(
      text,
    );
  if (!explicit) return null;

  const candidate = explicit[1]
    .split(/\r?\n|,|\||•|–|-|\(|ipk|gpa|cgpa|20\d{2}/i)[0]
    .replace(/\b(?:universitas|institut|politeknik|sekolah\s+tinggi|faculty|fakultas)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (candidate.length < 3 || candidate.length > 45) return null;
  if (/^(?:aktif|mahasiswa|student|semester|tingkat|ipk|gpa)$/i.test(candidate)) {
    return null;
  }
  return candidate;
}

function extractProgramName(
  sections: Record<SectionKind, string[]>,
  fullText: string,
): string | null {
  const educationText = sections.education.join("\n");

  // Priority 1: Known major match inside Education section (longest alias first)
  if (educationText) {
    const eduKnown = findBestMajorInText(educationText, true);
    if (eduKnown) return eduKnown;

    // Priority 2: Explicit "S1 Teknik Geologi" / "Program Studi ..." inside Education
    const eduExplicit = extractExplicitDegreeMajor(educationText);
    if (eduExplicit) return eduExplicit;
  }

  // Priority 3: Header / Summary block (often says "Mahasiswa S1 Teknik Informatika")
  const introText = [...sections.header, ...sections.summary].join("\n");
  if (introText) {
    const introKnown = findBestMajorInText(
      introText,
      DEGREE_PREFIX_RE.test(introText),
    );
    if (introKnown) return introKnown;
  }

  // Priority 4: Full CV fallback using ONLY unambiguous multi-word aliases
  const fullKnown = findBestMajorInText(fullText, false);
  if (fullKnown) return fullKnown;

  return extractExplicitDegreeMajor(fullText);
}

function parseValidGpaValue(rawNum: string): string | null {
  const numeric = Number(rawNum.replace(",", "."));
  if (Number.isNaN(numeric) || numeric < 0.5 || numeric > 4.0) return null;
  return numeric.toFixed(2).replace(".", ",");
}

function extractGpa(
  sections: Record<SectionKind, string[]>,
  fullText: string,
): string | null {
  const explicitRe =
    /(?:ipk|gpa|cgpa|indeks\s+prestasi(?:\s+kumulatif)?)\s*[:=(-]?\s*([0-4][.,]\d{1,2})(?:\s*\/\s*4(?:[.,]0{1,2})?)?/i;
  const bareScaleRe = /(?<![0-9])([1-4][.,]\d{1,2})\s*\/\s*4(?:[.,]0{1,2})?(?![0-9])/;

  const eduText = sections.education.join("\n");
  if (eduText) {
    const eduExplicit = explicitRe.exec(eduText);
    if (eduExplicit) {
      const v = parseValidGpaValue(eduExplicit[1]);
      if (v) return v;
    }
    const eduBare = bareScaleRe.exec(eduText);
    if (eduBare) {
      const v = parseValidGpaValue(eduBare[1]);
      if (v) return v;
    }
  }

  const fullExplicit = explicitRe.exec(fullText);
  if (fullExplicit) {
    const v = parseValidGpaValue(fullExplicit[1]);
    if (v) return v;
  }

  const fullBare = bareScaleRe.exec(fullText);
  if (fullBare) {
    const v = parseValidGpaValue(fullBare[1]);
    if (v) return v;
  }

  return null;
}

function estimateSemesterFromEntryYear(
  entryYear: number,
  now: Date,
): number | null {
  const currentYear = now.getFullYear();
  if (entryYear < currentYear - 7 || entryYear > currentYear) return null;
  // Indonesian academic year starts in August (month index 7)
  const monthsElapsed = (currentYear - entryYear) * 12 + (now.getMonth() - 7);
  if (monthsElapsed < 0) return 1;
  const sem = Math.floor(monthsElapsed / 6) + 1;
  return Math.max(1, Math.min(14, sem));
}

function extractSemester(
  sections: Record<SectionKind, string[]>,
  fullText: string,
  now: Date,
): {
  semester: string | null;
  semesterEstimated: boolean;
  semesterNote: string | null;
  finalYear: boolean;
} {
  const explicitFinalYear =
    /\b(?:tingkat\s+akhir|semester\s+akhir|mahasiswa\s+akhir|final[\s-]year|fresh\s+graduate)\b/i.test(
      fullText,
    );

  // Explicit Indonesian or English semester mention
  const semIdMatch = /\b(?:semester|smt\.?)\s*[:=]?\s*(1[0-4]|[1-9])\b/i.exec(
    fullText,
  );
  const semEnMatch = /\b(1[0-4]|[1-9])(?:st|nd|rd|th)\s+semester\b/i.exec(
    fullText,
  );
  const explicitSem = semIdMatch?.[1] ?? semEnMatch?.[1] ?? null;

  if (explicitSem) {
    const semNum = Number(explicitSem);
    return {
      semester: explicitSem,
      semesterEstimated: false,
      semesterNote: null,
      finalYear: explicitFinalYear || semNum >= 7,
    };
  }

  // Fallback: infer active semester from Education entry year ("2023 - Sekarang" / "Angkatan 2023" / "2023 - 2027")
  const eduText = sections.education.join("\n");
  if (eduText) {
    const ongoingMatch =
      /\b(20\d{2})\s*(?:[-–—~]|s\.?\/?d\.?|sampai|hingga|to)\s*(?:sekarang|present|now|saat\s+ini|kini|current|expected\s+20\d{2}|20\d{2})\b/i.exec(
        eduText,
      );
    const angkatanMatch = /\b(?:angkatan|class\s+of)\s*(20\d{2})\b/i.exec(eduText);

    let entryYear: number | null = null;
    if (ongoingMatch) {
      const startYr = Number(ongoingMatch[1]);
      const fullSpan = ongoingMatch[0].toLowerCase();
      const endYearMatch = /(?:20\d{2})$/.exec(fullSpan);
      const endYr = endYearMatch ? Number(endYearMatch[0]) : null;
      // Only treat as currently studying if ongoing word OR end year >= current year
      if (!endYr || endYr >= now.getFullYear()) {
        entryYear = startYr;
      }
    } else if (angkatanMatch) {
      entryYear = Number(angkatanMatch[1]);
    }

    if (entryYear !== null) {
      const estimated = estimateSemesterFromEntryYear(entryYear, now);
      if (estimated !== null) {
        return {
          semester: String(estimated),
          semesterEstimated: true,
          semesterNote: `estimasi dari tahun masuk ${entryYear}`,
          finalYear: explicitFinalYear || estimated >= 7,
        };
      }
    }
  }

  return {
    semester: null,
    semesterEstimated: false,
    semesterNote: null,
    finalYear: explicitFinalYear,
  };
}

function stripMatchedMajorTerms(text: string, programName: string | null): string {
  if (!programName) return text;
  let cleaned = text;
  const matchedEntry = KNOWN_MAJORS.find((m) => m.canonical === programName);
  const termsToStrip = matchedEntry
    ? [matchedEntry.canonical, ...matchedEntry.aliases]
    : [programName];
  for (const term of termsToStrip) {
    if (term.trim().length < 4) continue;
    const re = new RegExp(`(?<![a-z0-9])${escapeRegex(term)}(?![a-z0-9])`, "gi");
    cleaned = cleaned.replace(re, " ");
  }
  return cleaned;
}

function extractDirectSkillTokens(skillLines: string[]): string[] {
  const found: string[] = [];
  for (const rawLine of skillLines) {
    if (PII_LINE_RE.test(rawLine)) continue;
    // Strip category prefix like "Frontend: React, Next.js" or "Programming Languages - Python, SQL"
    const withoutPrefix = rawLine.replace(
      /^(?:[-•*▪●]\s*)?[A-Za-z0-9\s/&]{2,28}\s*:\s*/,
      "",
    );
    const tokens = withoutPrefix
      .split(/[,|•·▪●;]+|\s+\/\s+/)
      .map((part) =>
        part
          .replace(/^[-•*▪●]\s*/, "")
          .replace(/\s*\([^)]*\)\s*/g, " ")
          .replace(/\s+/g, " ")
          .trim(),
      )
      .filter(Boolean);

    for (const token of tokens) {
      const lower = token.toLowerCase();
      if (lower.length < 2 || lower.length > 34) continue;
      if (SKILL_NOISE_WORDS.has(lower)) continue;
      if (/^\d+$/.test(lower)) continue;
      if (/[.!?]/.test(lower) && !lower.includes(".js") && !lower.includes(".net")) {
        continue;
      }
      // Reject prose sentences (> 4 words)
      if (lower.split(/\s+/).length > 4) continue;

      const canonical = ALIAS_TO_CANONICAL_SKILL.get(lower);
      found.push(canonical ?? lower);
    }
  }
  return found;
}

function extractSkillsAndInterests(
  sections: Record<SectionKind, string[]>,
  fullText: string,
  programName: string | null,
): {
  skills: string[];
  interests: string[];
} {
  const categoryCounts = new Map<string, number>();

  // 1. Direct tokens from the CV's own Skills / Keahlian / Tech Stack section (highest priority)
  const directSkills = extractDirectSkillTokens(sections.skills);
  const orderedSkills: string[] = [...directSkills];

  // 2. Scan dictionary across Skills + Experience + Projects + Summary (stripping major name to prevent false "komunikasi" / "manajemen")
  const scanBody = stripMatchedMajorTerms(
    [
      ...sections.skills,
      ...sections.experience,
      ...sections.projects,
      ...sections.summary,
      ...sections.certifications,
    ].join("\n") || fullText,
    programName,
  ).toLowerCase();

  for (const item of ALL_SKILL_ENTRIES) {
    const terms = [item.key, ...item.aliases];
    const hit = terms.some((term) => hasWordMatch(scanBody, term));
    if (hit) {
      orderedSkills.push(item.key);
      categoryCounts.set(
        item.category,
        (categoryCounts.get(item.category) ?? 0) + 1,
      );
    }
  }

  // Count categories for direct skills that map to known entries
  for (const s of directSkills) {
    const match = ALL_SKILL_ENTRIES.find((e) => e.key === s);
    if (match) {
      categoryCounts.set(
        match.category,
        (categoryCounts.get(match.category) ?? 0) + 1,
      );
    }
  }

  const interests: string[] = [];
  for (const { label, pattern } of INTEREST_KEYWORDS) {
    if (pattern.test(scanBody)) {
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
    skills: normalizeSkills(orderedSkills, 20),
    interests: normalizeSkills(interests, 6),
  };
}

function extractDocuments(
  sections: Record<SectionKind, string[]>,
  fullText: string,
): string[] {
  const docs = new Set<string>(["cv"]);
  if (
    /\b(?:portofolio|portfolio|behance\.net|dribbble\.com|github\.com|gitlab\.com|vercel\.app)\b/i.test(
      fullText,
    ) ||
    sections.projects.length >= 2
  ) {
    docs.add("portofolio");
  }
  if (
    /\b(?:sertifikat|sertifikasi|certificate|certification|dicoding|coursera|bangkit|bnsp|toefl|ielts)\b/i.test(
      fullText,
    ) ||
    sections.certifications.length > 0
  ) {
    docs.add("sertifikat");
  }
  if (/\b(?:transkrip|transcript)\b/i.test(fullText)) {
    docs.add("transkrip");
  }
  return Array.from(docs);
}

function findPeriodInLine(line: string): string | null {
  const range = PERIOD_RANGE_RE.exec(line);
  if (range) return range[0].trim();
  const single = SINGLE_MONTH_YEAR_RE.exec(line);
  if (single) return single[0].trim();
  return null;
}

function splitRoleAndOrg(headerLine: string): {
  title: string;
  organization: string;
} {
  const clean = headerLine
    .replace(PERIOD_RANGE_RE, "")
    .replace(SINGLE_MONTH_YEAR_RE, "")
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/^[-•*▪●–—|]\s*/, "")
    .replace(/[|•,–—-]\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return { title: "", organization: "" };

  // Patterns: "Role — Org", "Role | Org", "Role at Org", "Role di Org"
  const sepMatch = /^(.+?)\s+(?:—|–|-|\||@|at|di)\s+(.+)$/i.exec(clean);
  if (sepMatch) {
    return {
      title: sepMatch[1].replace(/[|•,–—-]\s*$/, "").trim(),
      organization: sepMatch[2].replace(/^[|•,–—-]\s*/, "").trim(),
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

function parseExperienceBlock(lines: string[], defaultOrgLabel: string): ProfileExperience[] {
  const items: ProfileExperience[] = [];
  let current: ProfileExperience | null = null;

  const pushCurrent = () => {
    if (current && (current.title || current.organization)) {
      items.push({
        title: current.title || current.organization,
        organization: current.title ? current.organization || defaultOrgLabel : "",
        period: current.period,
        highlight: current.highlight,
      });
    }
    current = null;
  };

  for (const line of lines) {
    if (PII_LINE_RE.test(line)) continue;

    const isBullet = /^[-•*▪●◦]\s+/.test(line);
    const period = !isBullet ? findPeriodInLine(line) : null;

    if (period) {
      const { title, organization } = splitRoleAndOrg(line);

      // Pure date line (e.g. "Jan 2025 - Jun 2025" on the line right below the role/org!)
      if (!title && !organization) {
        if (current && !current.period) {
          current.period = period;
        }
        continue;
      }

      // Role + Date or Org + Date on a second line right after a title-only line without period/highlight
      if (
        current &&
        !current.period &&
        !current.highlight &&
        !current.organization &&
        !organization
      ) {
        current.organization = title;
        current.period = period;
        continue;
      }

      pushCurrent();
      current = { title, organization, period, highlight: "" };
      continue;
    }

    if (isBullet) {
      const bulletText = line.replace(/^[-•*▪●◦]\s+/, "").trim();
      if (!current) continue;
      if (!current.highlight) {
        current.highlight = bulletText;
      } else if (current.highlight.length < 150) {
        current.highlight = `${current.highlight}; ${bulletText}`;
      }
      continue;
    }

    // Non-bullet line without period
    const looksLikeProse =
      line.length > 95 || /[.!?]$/.test(line) || line.split(/\s+/).length > 13;

    if (!current) {
      if (!looksLikeProse && line.length >= 3) {
        const { title, organization } = splitRoleAndOrg(line);
        current = { title, organization, period: "", highlight: "" };
      }
      continue;
    }

    if (
      !current.organization &&
      !current.highlight &&
      !looksLikeProse &&
      line.length <= 80
    ) {
      const { title, organization } = splitRoleAndOrg(line);
      current.organization = organization ? `${title} (${organization})` : title;
    } else if (looksLikeProse && !current.highlight) {
      current.highlight = line;
    } else if (!looksLikeProse && current.highlight) {
      // Starting a new experience entry after previous entry's bullets (no date on line 1)
      pushCurrent();
      const { title, organization } = splitRoleAndOrg(line);
      current = { title, organization, period: "", highlight: "" };
    }
  }

  pushCurrent();
  return items;
}

function extractExperiences(
  sections: Record<SectionKind, string[]>,
): ProfileExperience[] {
  const fromExp = parseExperienceBlock(sections.experience, "");
  const fromProjects = parseExperienceBlock(sections.projects, "Proyek");
  return normalizeExperiences([...fromExp, ...fromProjects], 8);
}

/**
 * Deterministically parse plain text from a student's CV into profile suggestions.
 * Pure function — no network calls, no LLM, no PII output.
 */
export function parseCvText(
  rawText: string,
  referenceDate: Date = new Date(),
): ParsedCvProfile {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  const sections = segmentCvSections(normalized);

  const programName = extractProgramName(sections, normalized);
  const { semester, semesterEstimated, semesterNote, finalYear } =
    extractSemester(sections, normalized, referenceDate);
  const gpa = extractGpa(sections, normalized);
  const { skills, interests } = extractSkillsAndInterests(
    sections,
    normalized,
    programName,
  );
  const documents = extractDocuments(sections, normalized);
  const experiences = extractExperiences(sections);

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
    semesterEstimated,
    semesterNote,
    finalYear,
    gpa,
    skills,
    interests,
    documents,
    experiences,
    matchedCount,
  };
}

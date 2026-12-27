import { describe, expect, it } from "vitest";

import { parseCvText } from "./cv-parser";
import { reconstructPageLines, type PositionedPdfItem } from "./extract-pdf";

describe("parseCvText v2 (100% local deterministic CV parser)", () => {
  it("extracts Indonesian student CV profile, skills, documents, and experiences without PII", () => {
    const sample = `
      BUDI SANTOSO
      Email: budi.santoso@kampus.ac.id | HP: 0812-3456-7890
      Jl. Merdeka No. 10, Bandung | Portofolio: behance.net/budisantoso

      PENDIDIKAN
      Universitas Padjadjaran — S1 Ilmu Komunikasi
      Mahasiswa Semester 6 | IPK: 3,72 / 4,00

      PENGALAMAN ORGANISASI
      Koordinator Media Sosial — HMJ Ilmu Komunikasi (Jan 2025 - Des 2025)
      - Mengelola kalender editorial Instagram dan menaikkan jangkauan 35%.
      - Menyusun copywriting dan desain Canva untuk 40 kampanye kegiatan.
      Staf Humas — Festival Komunikasi Nasional (Agu 2024 - Nov 2024)
      - Menjalin relasi media dengan 12 media kampus lokal.

      KEAHLIAN
      Copywriting, Canva, Social Media Management, Public Speaking, Microsoft Excel

      SERTIFIKASI
      Sertifikat Digital Marketing Dasar (2025)
    `;

    const parsed = parseCvText(sample, new Date(2026, 11, 27));
    expect(parsed.programName).toBe("Ilmu Komunikasi");
    expect(parsed.semester).toBe("6");
    expect(parsed.semesterEstimated).toBe(false);
    expect(parsed.finalYear).toBe(false);
    expect(parsed.gpa).toBe("3,72");
    expect(parsed.skills).toEqual(
      expect.arrayContaining([
        "copywriting",
        "canva",
        "social media management",
        "excel",
      ]),
    );
    expect(parsed.documents).toEqual(
      expect.arrayContaining(["cv", "portofolio", "sertifikat"]),
    );
    expect(parsed.experiences).toHaveLength(2);
    expect(parsed.experiences[0].title).toBe("Koordinator Media Sosial");
    expect(parsed.experiences[0].organization).toBe("HMJ Ilmu Komunikasi");
    expect(parsed.experiences[0].period).toBe("Jan 2025 - Des 2025");
    expect(parsed.experiences[0].highlight).toContain("35%");

    // Ensure PII never leaks into parsed output
    const serialized = JSON.stringify(parsed).toLowerCase();
    expect(serialized).not.toContain("budi.santoso@kampus.ac.id");
    expect(serialized).not.toContain("0812-3456-7890");
    expect(serialized).not.toContain("merdeka");
  });

  it("extracts English / mixed final-year CV including modern tech stack skills", () => {
    const sample = `
      SITI RAHMA
      siti@example.com | github.com/sitirahma

      Education
      Institut Teknologi Bandung — Bachelor of Computer Science (Final-year student)
      CGPA: 3.85/4.00

      Work Experience
      Frontend Developer Intern | PT Teknologi Nusantara (Jun 2025 – Sep 2025)
      • Built responsive dashboards with React, Next.js, TypeScript, Figma, and SQL analytics.

      Skills
      Frontend: React, Next.js, TypeScript, Tailwind CSS
      Data & Tools: Python, SQL, Figma, Git, Data Analysis, Prisma
    `;

    const parsed = parseCvText(sample, new Date(2026, 11, 27));
    expect(parsed.programName).toBe("Teknik Informatika");
    expect(parsed.finalYear).toBe(true);
    expect(parsed.gpa).toBe("3,85");
    expect(parsed.skills).toEqual(
      expect.arrayContaining([
        "react",
        "next.js",
        "typescript",
        "tailwind css",
        "python",
        "sql",
        "figma",
        "git",
        "prisma",
      ]),
    );
    expect(parsed.documents).toEqual(expect.arrayContaining(["cv", "portofolio"]));
    expect(parsed.experiences).toHaveLength(1);
    expect(parsed.experiences[0].title).toBe("Frontend Developer Intern");
    expect(parsed.experiences[0].organization).toBe("PT Teknologi Nusantara");
    expect(parsed.experiences[0].period).toContain("2025");
  });

  it("never misclassifies Teknik Informatika student as Ilmu Komunikasi when soft skills mention komunikasi/manajemen", () => {
    const sample = `
      YOGA GUSTI
      yoga@example.com | 081299998888

      TENTANG SAYA
      Mahasiswa aktif dengan kemampuan komunikasi yang baik dan manajemen waktu yang rapi.

      RIWAYAT PENDIDIKAN
      Universitas Mercu Buana
      S1 Teknik Informatika | 2023 - Sekarang
      3.84 / 4.00

      PENGALAMAN KERJA & MAGANG
      Fullstack Web Developer Intern
      PT Solusi Digital Indonesia
      Februari 2025 - Agustus 2025
      - Mengembangkan REST API FastAPI dan dashboard Next.js dengan Supabase.

      PROYEK UNGGULAN
      TemuKampus — Platform Event Kampus (2025 - Sekarang)
      - Membangun sistem autentikasi dan integrasi Midtrans.

      KEAHLIAN & TOOLS
      TypeScript, Next.js, FastAPI, Supabase, Midtrans, Komunikasi, Manajemen Waktu
    `;

    const parsed = parseCvText(sample, new Date(2026, 11, 27));
    expect(parsed.programName).toBe("Teknik Informatika");
    expect(parsed.gpa).toBe("3,84");
    expect(parsed.semester).toBe("7");
    expect(parsed.semesterEstimated).toBe(true);
    expect(parsed.semesterNote).toContain("2023");
    expect(parsed.finalYear).toBe(true);
    expect(parsed.skills).toEqual(
      expect.arrayContaining([
        "typescript",
        "next.js",
        "fastapi",
        "supabase",
        "midtrans",
        "komunikasi",
      ]),
    );
    expect(parsed.experiences).toHaveLength(2);
    expect(parsed.experiences[0].title).toBe("Fullstack Web Developer Intern");
    expect(parsed.experiences[0].organization).toBe("PT Solusi Digital Indonesia");
    expect(parsed.experiences[0].period).toBe("Februari 2025 - Agustus 2025");
    expect(parsed.experiences[1].title).toBe("TemuKampus");
  });

  it("matches longest major (Desain Komunikasi Visual) without falsely adding komunikasi skill", () => {
    const sample = `
      PENDIDIKAN
      Institut Kesenian Jakarta — S1 Desain Komunikasi Visual (2024 - Sekarang)
      IPK 3.65

      KEAHLIAN
      Figma, Adobe Illustrator, Photoshop, CapCut
    `;

    const parsed = parseCvText(sample, new Date(2026, 11, 27));
    expect(parsed.programName).toBe("Desain Komunikasi Visual");
    expect(parsed.gpa).toBe("3,65");
    expect(parsed.skills).toEqual(
      expect.arrayContaining(["figma", "adobe illustrator", "photoshop", "capcut"]),
    );
    expect(parsed.skills).not.toContain("komunikasi");
  });

  it("reconstructs 2-column Canva/sidebar PDF layout cleanly without interleaving columns", () => {
    const pageWidth = 600;
    const items: PositionedPdfItem[] = [
      // Left sidebar (x = 30..180)
      { str: "KEAHLIAN", x: 30, y: 700, width: 80, height: 12 },
      { str: "React, Next.js", x: 30, y: 680, width: 110, height: 10 },
      { str: "TypeScript, SQL", x: 30, y: 664, width: 110, height: 10 },
      { str: "Docker, Git", x: 30, y: 648, width: 90, height: 10 },
      { str: "Figma, Notion", x: 30, y: 632, width: 95, height: 10 },
      { str: "BAHASA", x: 30, y: 600, width: 70, height: 12 },
      { str: "Bahasa Inggris", x: 30, y: 582, width: 100, height: 10 },

      // Right main column (x = 240..560) at overlapping Y coordinates!
      { str: "PENDIDIKAN", x: 240, y: 700, width: 90, height: 12 },
      { str: "Universitas Indonesia", x: 240, y: 680, width: 140, height: 10 },
      { str: "S1 Sistem Informasi", x: 240, y: 664, width: 130, height: 10 },
      { str: "2023 - Sekarang", x: 460, y: 664, width: 95, height: 10 },
      { str: "IPK 3.91 / 4.00", x: 240, y: 648, width: 110, height: 10 },
      { str: "PENGALAMAN", x: 240, y: 616, width: 100, height: 12 },
      { str: "Backend Intern", x: 240, y: 596, width: 100, height: 10 },
      { str: "PT Fintech Maju", x: 240, y: 580, width: 110, height: 10 },
      { str: "Jan 2025 - Jun 2025", x: 445, y: 580, width: 110, height: 10 },
      { str: "- Membangun layanan API pembayaran.", x: 240, y: 562, width: 220, height: 10 },
    ];

    const lines = reconstructPageLines(items, pageWidth);
    const parsed = parseCvText(lines.join("\n"), new Date(2026, 11, 27));

    expect(parsed.programName).toBe("Sistem Informasi");
    expect(parsed.gpa).toBe("3,91");
    expect(parsed.skills).toEqual(
      expect.arrayContaining(["react", "next.js", "typescript", "sql", "docker", "git", "figma"]),
    );
    expect(parsed.experiences).toHaveLength(1);
    expect(parsed.experiences[0].title).toBe("Backend Intern");
    expect(parsed.experiences[0].organization).toBe("PT Fintech Maju");
    expect(parsed.experiences[0].period).toBe("Jan 2025 - Jun 2025");
  });

  it("handles sparse text gracefully without guessing", () => {
    const parsed = parseCvText("Halo dunia ini dokumen kosong tanpa informasi magang.");
    expect(parsed.programName).toBeNull();
    expect(parsed.semester).toBeNull();
    expect(parsed.gpa).toBeNull();
    expect(parsed.skills).toEqual([]);
    expect(parsed.experiences).toEqual([]);
    expect(parsed.documents).toEqual(["cv"]);
    expect(parsed.matchedCount).toBe(0);
  });
});

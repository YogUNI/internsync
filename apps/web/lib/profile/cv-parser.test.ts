import { describe, expect, it } from "vitest";

import { parseCvText } from "./cv-parser";

describe("parseCvText (100% local deterministic CV parser)", () => {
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

    const parsed = parseCvText(sample);
    expect(parsed.programName).toBe("Ilmu Komunikasi");
    expect(parsed.semester).toBe("6");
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

  it("extracts English / mixed final-year CV accurately", () => {
    const sample = `
      SITI RAHMA
      siti@example.com | github.com/sitirahma

      Education
      Institut Teknologi Bandung — Bachelor of Computer Science (Final-year student)
      CGPA: 3.85/4.00

      Work Experience
      Frontend Developer Intern | PT Teknologi Nusantara (Jun 2025 – Sep 2025)
      • Built responsive dashboards with React, Figma, and SQL analytics.

      Skills
      Python, SQL, Figma, Git, Data Analysis
    `;

    const parsed = parseCvText(sample);
    expect(parsed.programName).toBe("Teknik Informatika");
    expect(parsed.finalYear).toBe(true);
    expect(parsed.gpa).toBe("3,85");
    expect(parsed.skills).toEqual(expect.arrayContaining(["figma"]));
    expect(parsed.documents).toEqual(expect.arrayContaining(["cv", "portofolio"]));
    expect(parsed.experiences).toHaveLength(1);
    expect(parsed.experiences[0].title).toBe("Frontend Developer Intern");
    expect(parsed.experiences[0].organization).toBe("PT Teknologi Nusantara");
    expect(parsed.experiences[0].period).toContain("2025");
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

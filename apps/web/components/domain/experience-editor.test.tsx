// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CvImportCard } from "./cv-import-card";
import { ExperienceEditor } from "./experience-editor";

afterEach(cleanup);

describe("CvImportCard & ExperienceEditor", () => {
  it("parses a local PDF file via injected extractor and applies parsed fields on click", async () => {
    const onApply = vi.fn();
    const fakeExtract = vi.fn().mockResolvedValue(`
      S1 Ilmu Komunikasi · Semester 6 · IPK 3,70
      PENGALAMAN
      Staf Humas — HMJ Komunikasi (Jan 2025 - Des 2025)
      - Mengelola publikasi kegiatan mahasiswa.
      KEAHLIAN: Copywriting, Canva, Excel
    `);

    render(<CvImportCard onApply={onApply} extractText={fakeExtract} />);

    const input = screen.getByLabelText("Pilih berkas CV PDF");
    const file = new File(["%PDF-1.4"], "cv-mahasiswa.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByTestId("cv-import-preview")).toBeInTheDocument();
    });
    expect(screen.getByText("Ilmu Komunikasi")).toBeInTheDocument();
    expect(screen.getByText("3,70")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Terapkan ke profil/i }));
    expect(onApply).toHaveBeenCalledOnce();
    expect(onApply.mock.calls[0][0].programName).toBe("Ilmu Komunikasi");
    expect(onApply.mock.calls[0][0].experiences).toHaveLength(1);
    expect(screen.getByTestId("cv-import-applied")).toBeInTheDocument();
  });

  it("lets students add and remove experience entries in ExperienceEditor", () => {
    const onChange = vi.fn();
    render(<ExperienceEditor experiences={[]} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /Tambah pengalaman/i }));
    fireEvent.change(screen.getByLabelText(/Peran \/ judul proyek/i), {
      target: { value: "UI/UX Intern" },
    });
    fireEvent.change(screen.getByLabelText(/Organisasi \/ perusahaan/i), {
      target: { value: "PT Kreatif Digital" },
    });
    fireEvent.change(screen.getByLabelText(/Periode/i), {
      target: { value: "Jun 2025 - Sep 2025" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Tambahkan ke daftar/i }));

    expect(onChange).toHaveBeenCalledWith([
      {
        title: "UI/UX Intern",
        organization: "PT Kreatif Digital",
        period: "Jun 2025 - Sep 2025",
        highlight: "",
      },
    ]);
  });
});

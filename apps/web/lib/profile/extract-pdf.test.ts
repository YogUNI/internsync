import { describe, expect, it } from "vitest";

import {
  cleanPdfChunk,
  CvPdfError,
  extractPdfTextLocally,
  MAX_CV_FILE_BYTES,
  MAX_GUIDE_FILE_BYTES,
  reconstructPageLines,
} from "./extract-pdf";

describe("extract-pdf local reader", () => {
  it("normalizes ligatures and strips private-use icon glyphs", () => {
    expect(cleanPdfChunk("Pro\uFB01l\u00A0Mahasiswa\uE001Aktif")).toBe(
      "Profil Mahasiswa Aktif",
    );
  });

  it("reconstructs single-column visual lines top-to-bottom", () => {
    const lines = reconstructPageLines(
      [
        { str: "Langkah 2: Minta tanda tangan", x: 40, y: 680, width: 180, height: 12 },
        { str: "Langkah 1: Isi formulir KP", x: 40, y: 720, width: 170, height: 12 },
      ],
      595,
    );
    expect(lines).toEqual([
      "Langkah 1: Isi formulir KP",
      "Langkah 2: Minta tanda tangan",
    ]);
  });

  it("rejects non-PDF, empty, and oversized files with contextual limits", async () => {
    const wrongExt = new File(["hello"], "panduan.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    await expect(extractPdfTextLocally(wrongExt)).rejects.toThrow(
      "Format berkas harus PDF (.pdf).",
    );

    const empty = new File([], "kosong.pdf", { type: "application/pdf" });
    await expect(extractPdfTextLocally(empty)).rejects.toThrow(
      "Berkas PDF kosong.",
    );

    const bigCv = new File([new Uint8Array(MAX_CV_FILE_BYTES + 1)], "cv.pdf", {
      type: "application/pdf",
    });
    await expect(extractPdfTextLocally(bigCv)).rejects.toBeInstanceOf(CvPdfError);
    await expect(extractPdfTextLocally(bigCv)).rejects.toThrow(
      "Ukuran berkas CV maksimal 5 MB.",
    );

    const bigGuide = new File(
      [new Uint8Array(MAX_GUIDE_FILE_BYTES + 1)],
      "panduan.pdf",
      { type: "application/pdf" },
    );
    await expect(
      extractPdfTextLocally(bigGuide, {
        maxBytes: MAX_GUIDE_FILE_BYTES,
        documentLabel: "panduan",
      }),
    ).rejects.toThrow("Ukuran berkas panduan maksimal 10 MB.");
  });
});

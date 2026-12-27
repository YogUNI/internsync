/**
 * 100% browser-local PDF text extraction via lazy-loaded pdfjs-dist (ADR 0014).
 *
 * The PDF file never leaves the user's browser: zero uploads, zero storage,
 * zero external CDN requests (uses local `/pdf.worker.min.mjs`).
 */

export const MAX_CV_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_CV_PAGES = 10;

export class CvPdfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CvPdfError";
  }
}

type PdfTextItem = {
  str?: string;
  hasEOL?: boolean;
};

export async function extractPdfTextLocally(file: File): Promise<string> {
  const isPdfMime = file.type === "application/pdf";
  const isPdfName = file.name.toLowerCase().endsWith(".pdf");
  if (!isPdfMime && !isPdfName) {
    throw new CvPdfError("Format berkas harus PDF (.pdf).");
  }
  if (file.size === 0) {
    throw new CvPdfError("Berkas PDF kosong.");
  }
  if (file.size > MAX_CV_FILE_BYTES) {
    throw new CvPdfError("Ukuran berkas CV maksimal 5 MB.");
  }

  const buffer = await file.arrayBuffer();
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  let task;
  let doc;
  try {
    task = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
    });
    doc = await task.promise;
  } catch {
    throw new CvPdfError(
      "Berkas PDF tidak bisa dibaca. Pastikan tidak terkunci kata sandi.",
    );
  }

  const totalPages = Math.min(doc.numPages, MAX_CV_PAGES);
  const pages: string[] = [];

  try {
    for (let pageNo = 1; pageNo <= totalPages; pageNo += 1) {
      const page = await doc.getPage(pageNo);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = "";

      for (const rawItem of content.items) {
        const item = rawItem as PdfTextItem;
        const chunk = typeof item.str === "string" ? item.str : "";
        if (chunk) {
          currentLine = currentLine ? `${currentLine} ${chunk}` : chunk;
        }
        if (item.hasEOL) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = "";
        }
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      pages.push(lines.join("\n"));
    }
  } finally {
    await task.destroy();
  }

  const joined = pages.join("\n\n").trim();
  if (joined.length < 30) {
    throw new CvPdfError(
      "PDF ini tampak berupa hasil scan gambar tanpa teks. Kamu bisa isi manual atau ekspor ulang CV sebagai PDF teks (dari Word/Google Docs/Canva).",
    );
  }
  return joined;
}

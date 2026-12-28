/**
 * 100% browser-local PDF text extraction via lazy-loaded pdfjs-dist (ADR 0014).
 *
 * Layout-aware reconstruction:
 * - Uses PDF glyph X/Y coordinates & bounding widths to cluster visual lines accurately
 * - Detects 2-column CVs (Canva, Figma, LaTeX, Word sidebars) and reads full-width header,
 *   then left column top-to-bottom, then right column top-to-bottom without mashing columns
 * - Preserves tabular boundaries (role vs right-aligned date) with clean " | " separators
 * - Normalizes Unicode ligatures and strips private-use icon glyphs
 *
 * The PDF file never leaves the user's browser: zero uploads, zero storage,
 * zero external CDN requests (uses local `/pdf.worker.min.mjs`).
 */

export const MAX_CV_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_CV_PAGES = 10;
export const MAX_GUIDE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_GUIDE_PAGES = 25;

export type ExtractPdfOptions = {
  maxBytes?: number;
  maxPages?: number;
  documentLabel?: string;
};

export class CvPdfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CvPdfError";
  }
}

export type PositionedPdfItem = {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasEOL?: boolean;
};

type RawPdfTextItem = {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  hasEOL?: boolean;
};

/** Clean ligatures, weird whitespace, and icon-font private-use code points. */
export function cleanPdfChunk(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\uE000-\uF8FF]/g, " ")
    .replace(/\u00A0/g, " ");
}

function buildVisualLines(items: PositionedPdfItem[]): string[] {
  if (items.length === 0) return [];

  // Sort top-to-bottom (higher Y first in PDF space), then left-to-right
  const sorted = [...items].sort((a, b) => {
    const yDiff = b.y - a.y;
    if (Math.abs(yDiff) > 2.5) return yDiff;
    return a.x - b.x;
  });

  type LineCluster = {
    y: number;
    avgHeight: number;
    items: PositionedPdfItem[];
  };

  const clusters: LineCluster[] = [];
  for (const item of sorted) {
    const h = item.height > 0 ? item.height : 10;
    const tolerance = Math.max(3.2, h * 0.48);
    let target: LineCluster | null = null;
    for (let i = clusters.length - 1; i >= Math.max(0, clusters.length - 4); i--) {
      if (Math.abs(clusters[i].y - item.y) <= tolerance) {
        target = clusters[i];
        break;
      }
    }
    if (target) {
      target.items.push(item);
      target.y =
        (target.y * (target.items.length - 1) + item.y) / target.items.length;
    } else {
      clusters.push({ y: item.y, avgHeight: h, items: [item] });
    }
  }

  clusters.sort((a, b) => b.y - a.y);

  const lines: string[] = [];
  for (const cluster of clusters) {
    const row = cluster.items.sort((a, b) => a.x - b.x);
    let line = "";
    let prevEndX = -1;
    let prevHeight = cluster.avgHeight;

    for (const item of row) {
      const text = cleanPdfChunk(item.str);
      if (!text.trim()) continue;

      if (!line) {
        line = text.trimStart();
      } else {
        const gap = prevEndX >= 0 ? item.x - prevEndX : 0;
        const fontSize = Math.max(8, item.height || prevHeight || 10);
        const charWidth = fontSize * 0.5;
        const endsWithSpace = /\s$/.test(line);
        const startsWithSpace = /^\s/.test(text);

        if (gap >= fontSize * 2.6 && !line.trimEnd().endsWith("|")) {
          // Wide horizontal gap on same row (e.g. Role on left, Date on right)
          line = `${line.trimEnd()} | ${text.trimStart()}`;
        } else if (endsWithSpace || startsWithSpace || gap > charWidth * 0.28) {
          line = `${line.trimEnd()} ${text.trimStart()}`;
        } else {
          // Tight glyph continuation (e.g. kerning split in Canva/LaTeX PDFs)
          line = `${line}${text}`;
        }
      }

      const estimatedWidth =
        item.width > 0
          ? item.width
          : text.length * Math.max(8, item.height || 10) * 0.5;
      prevEndX = item.x + estimatedWidth;
      if (item.height > 0) prevHeight = item.height;
    }

    const cleaned = line.replace(/\s+/g, " ").trim();
    if (cleaned) lines.push(cleaned);
  }

  return lines;
}

/**
 * Detect a clean 2-column vertical gutter (common in Canva / sidebar / LaTeX CVs)
 * and read Header -> Left Column -> Right Column instead of interleaving columns.
 */
export function reconstructPageLines(
  items: PositionedPdfItem[],
  pageWidth: number,
): string[] {
  const nonEmpty = items.filter((item) => cleanPdfChunk(item.str).trim().length > 0);
  if (nonEmpty.length === 0) return [];

  if (pageWidth <= 0 || nonEmpty.length < 16) {
    return buildVisualLines(nonEmpty);
  }

  // Test candidate vertical gutter X positions between 28% and 52% of page width
  let bestGutter: number | null = null;
  let bestScore = -1;

  for (let pct = 28; pct <= 52; pct += 2) {
    const splitX = (pageWidth * pct) / 100;
    const gutterBandHalf = Math.max(4, pageWidth * 0.012);
    let leftCount = 0;
    let rightCount = 0;
    let crossingCount = 0;

    for (const item of nonEmpty) {
      const startX = item.x;
      const endX = item.x + Math.max(item.width, 4);
      // Ignore full-width header/footer bands when scoring body gutter
      if (endX - startX > pageWidth * 0.62) continue;

      if (endX <= splitX + gutterBandHalf) {
        leftCount += 1;
      } else if (startX >= splitX - gutterBandHalf) {
        rightCount += 1;
      } else {
        crossingCount += 1;
      }
    }

    const bodyTotal = leftCount + rightCount + crossingCount;
    if (leftCount >= 6 && rightCount >= 8 && bodyTotal > 0) {
      const crossingRatio = crossingCount / bodyTotal;
      if (crossingRatio <= 0.08) {
        const balance = Math.min(leftCount, rightCount) / Math.max(leftCount, rightCount);
        const score = (1 - crossingRatio) * 10 + balance;
        if (score > bestScore) {
          bestScore = score;
          bestGutter = splitX;
        }
      }
    }
  }

  if (bestGutter === null) {
    return buildVisualLines(nonEmpty);
  }

  // Partition items into top full-width header, left column, and right column
  const splitX = bestGutter;
  const gutterTolerance = Math.max(4, pageWidth * 0.012);
  const fullWidthItems: PositionedPdfItem[] = [];
  const leftItems: PositionedPdfItem[] = [];
  const rightItems: PositionedPdfItem[] = [];

  for (const item of nonEmpty) {
    const startX = item.x;
    const endX = item.x + Math.max(item.width, 4);
    const spansAcross =
      startX < splitX - gutterTolerance && endX > splitX + gutterTolerance;

    if (spansAcross) {
      fullWidthItems.push(item);
    } else if (startX < splitX) {
      leftItems.push(item);
    } else {
      rightItems.push(item);
    }
  }

  // Any items sitting strictly ABOVE the top-most column split belong to the header
  const headerLines = buildVisualLines(fullWidthItems);
  const leftLines = buildVisualLines(leftItems);
  const rightLines = buildVisualLines(rightItems);

  return [...headerLines, ...leftLines, ...rightLines];
}

export async function extractPdfTextLocally(
  file: File,
  options: ExtractPdfOptions = {},
): Promise<string> {
  const maxBytes = options.maxBytes ?? MAX_CV_FILE_BYTES;
  const maxPages = options.maxPages ?? MAX_CV_PAGES;
  const documentLabel = options.documentLabel ?? "CV";
  const maxMb = Math.max(1, Math.round(maxBytes / (1024 * 1024)));

  const isPdfMime = file.type === "application/pdf";
  const isPdfName = file.name.toLowerCase().endsWith(".pdf");
  if (!isPdfMime && !isPdfName) {
    throw new CvPdfError("Format berkas harus PDF (.pdf).");
  }
  if (file.size === 0) {
    throw new CvPdfError("Berkas PDF kosong.");
  }
  if (file.size > maxBytes) {
    throw new CvPdfError(
      `Ukuran berkas ${documentLabel} maksimal ${maxMb} MB.`,
    );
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

  const totalPages = Math.min(doc.numPages, maxPages);
  const pages: string[] = [];

  try {
    for (let pageNo = 1; pageNo <= totalPages; pageNo += 1) {
      const page = await doc.getPage(pageNo);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();

      const positioned: PositionedPdfItem[] = [];
      for (const raw of content.items) {
        const item = raw as RawPdfTextItem;
        if (typeof item.str !== "string" || !item.str) continue;
        const transform = Array.isArray(item.transform) ? item.transform : null;
        const x = transform ? Number(transform[4] ?? 0) : 0;
        const y = transform ? Number(transform[5] ?? 0) : 0;
        const scaleHeight = transform
          ? Math.hypot(Number(transform[0] ?? 0), Number(transform[1] ?? 0))
          : 0;
        const height = item.height && item.height > 0 ? item.height : scaleHeight || 10;
        const width = typeof item.width === "number" ? item.width : 0;

        positioned.push({
          str: item.str,
          x,
          y,
          width,
          height,
          hasEOL: item.hasEOL,
        });
      }

      const pageLines = reconstructPageLines(positioned, viewport.width);
      if (pageLines.length > 0) {
        pages.push(pageLines.join("\n"));
      }
    }
  } finally {
    await task.destroy();
  }

  const joined = pages.join("\n\n").trim();
  if (joined.length < 30) {
    const hint =
      documentLabel === "CV"
        ? "PDF ini tampak berupa hasil scan gambar tanpa teks. Kamu bisa isi manual atau ekspor ulang CV sebagai PDF teks (dari Word/Google Docs/Canva)."
        : "PDF ini tampak berupa hasil scan gambar tanpa teks. Kamu bisa salin teks panduannya manual lalu tempel di kotak di bawah.";
    throw new CvPdfError(hint);
  }
  return joined;
}

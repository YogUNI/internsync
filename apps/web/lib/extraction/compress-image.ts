/**
 * 100% browser-local `<canvas>` poster auto-resize & compression (MAT-24).
 *
 * Accepts smartphone camera poster images above 5 MB (up to 25 MB) and compresses
 * them locally to <= 4 MB while preserving text sharpness (max edge 2048 px)
 * before sending to `/v1/extractions`. Zero new dependencies (Golden Rule #6).
 */

import type { PosterMime } from "@/lib/api/client";

export const ALLOWED_POSTER_MIMES = new Set<string>([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const TARGET_COMPRESSED_BYTES = 4 * 1024 * 1024;
export const MAX_RAW_CAMERA_BYTES = 25 * 1024 * 1024;
export const MAX_POSTER_EDGE_PX = 2048;

export type PreparedPoster = {
  base64: string;
  mime: PosterMime;
  name: string;
  sizeKb: number;
  originalSizeKb: number;
  compressed: boolean;
};

export type CanvasCompressor = (
  file: File,
  maxEdge: number,
  quality: number,
  outputMime: PosterMime,
) => Promise<Blob>;

export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge = MAX_POSTER_EDGE_PX,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: maxEdge, height: maxEdge };
  }
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const ratio = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",", 2)[1] : result;
      if (!base64) {
        reject(new Error("Gagal membaca isi berkas gambar."));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Gagal membaca berkas poster."));
    reader.readAsDataURL(blob);
  });
}

async function defaultCanvasCompress(
  file: File,
  maxEdge: number,
  quality: number,
  outputMime: PosterMime,
): Promise<Blob> {
  if (typeof document === "undefined") {
    throw new Error("Kompresi gambar hanya tersedia di browser.");
  }

  let sourceWidth = 0;
  let sourceHeight = 0;
  let drawTarget: CanvasImageSource;
  let cleanup: () => void = () => {};

  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    sourceWidth = bitmap.width;
    sourceHeight = bitmap.height;
    drawTarget = bitmap;
    cleanup = () => bitmap.close();
  } else {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Gagal memuat gambar untuk dikompres."));
        el.src = objectUrl;
      });
      sourceWidth = img.naturalWidth || img.width;
      sourceHeight = img.naturalHeight || img.height;
      drawTarget = img;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  try {
    const { width, height } = computeScaledDimensions(sourceWidth, sourceHeight, maxEdge);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D tidak tersedia di browser ini.");
    }
    // White background prevents transparent PNG turning black when exported as JPEG
    if (outputMime === "image/jpeg") {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(drawTarget, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((out) => resolve(out), outputMime, quality);
    });
    if (!blob) {
      throw new Error("Gagal mengompres gambar poster.");
    }
    return blob;
  } finally {
    cleanup();
  }
}

/**
 * Prepare a poster file for `/v1/extractions`.
 * Files <= 5 MB are encoded as-is; larger camera photos (up to 25 MB) are resized &
 * compressed locally via `<canvas>` to <= 4 MB while keeping text legible.
 */
export async function preparePosterImage(
  file: File,
  options?: {
    compress?: CanvasCompressor;
    maxUploadBytes?: number;
    targetBytes?: number;
  },
): Promise<PreparedPoster> {
  if (!ALLOWED_POSTER_MIMES.has(file.type)) {
    throw new Error("Format poster harus PNG, JPG, atau WebP.");
  }
  if (file.size > MAX_RAW_CAMERA_BYTES) {
    throw new Error("Ukuran foto terlalu besar (maksimal 25 MB sebelum kompresi).");
  }

  const maxUpload = options?.maxUploadBytes ?? MAX_UPLOAD_BYTES;
  const targetBytes = options?.targetBytes ?? TARGET_COMPRESSED_BYTES;
  const originalSizeKb = Math.max(1, Math.round(file.size / 1024));

  if (file.size <= maxUpload) {
    const base64 = await blobToBase64(file);
    return {
      base64,
      mime: file.type as PosterMime,
      name: file.name,
      sizeKb: originalSizeKb,
      originalSizeKb,
      compressed: false,
    };
  }

  const compress = options?.compress ?? defaultCanvasCompress;
  const outputMime: PosterMime = file.type === "image/webp" ? "image/webp" : "image/jpeg";
  const passes: [number, number][] = [
    [MAX_POSTER_EDGE_PX, 0.86],
    [MAX_POSTER_EDGE_PX, 0.74],
    [1600, 0.72],
    [1400, 0.62],
  ];

  let bestBlob: Blob | null = null;
  for (const [edge, quality] of passes) {
    const candidate = await compress(file, edge, quality, outputMime);
    if (!bestBlob || candidate.size < bestBlob.size) {
      bestBlob = candidate;
    }
    if (candidate.size <= targetBytes) {
      bestBlob = candidate;
      break;
    }
  }

  if (!bestBlob || bestBlob.size > maxUpload) {
    throw new Error(
      "Poster masih di atas 5 MB setelah diperkecil otomatis. Coba potong bagian kosong atau pakai foto beresolusi lebih kecil.",
    );
  }

  const base64 = await blobToBase64(bestBlob);
  return {
    base64,
    mime: (bestBlob.type && ALLOWED_POSTER_MIMES.has(bestBlob.type)
      ? bestBlob.type
      : outputMime) as PosterMime,
    name: file.name,
    sizeKb: Math.max(1, Math.round(bestBlob.size / 1024)),
    originalSizeKb,
    compressed: true,
  };
}

/**
 * 100% browser-local image compressors for INTERNSYNC Auto-Portfolio Builder
 * (docs/17 §3.3 / ADR 0017).
 *
 * Strict 4G LCP decoded-byte budgets:
 * - Avatar portrait: <= 80 KB (`maxSide 560px`)
 * - Project cover:   <= 160 KB (`maxWidth 1024px`)
 * - Custom block / certificate photo: <= 120 KB (`maxWidth 960px`)
 *
 * Zero external uploads: all resizing & WebP/JPEG encoding runs locally on `<canvas>`.
 */

import {
  estimateDataUrlBytes,
  MAX_AVATAR_BYTES,
  MAX_BLOCK_PHOTO_BYTES,
  MAX_COVER_DATA_URL_BYTES,
  MAX_PROJECT_COVER_BYTES,
} from "./layout";

const MAX_INPUT_BYTES = 8 * 1024 * 1024; // 8 MB raw file cap
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export class CoverImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CoverImageError";
  }
}

type CompressSpec = {
  maxWidth: number;
  maxHeight: number;
  maxDecodedBytes: number;
  attempts: readonly [string, number][];
  noun: string;
};

async function compressImageLocally(file: File, spec: CompressSpec): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new CoverImageError(`Gunakan ${spec.noun} berformat JPG, PNG, atau WebP.`);
  }
  if (file.size === 0) {
    throw new CoverImageError(`Berkas ${spec.noun} kosong.`);
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new CoverImageError(`Ukuran ${spec.noun} mentah maksimal 8 MB.`);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new CoverImageError(`${spec.noun} gagal dibaca oleh browser.`));
      el.src = objectUrl;
    });

    const ratio = Math.min(
      1,
      spec.maxWidth / img.naturalWidth,
      spec.maxHeight / img.naturalHeight,
    );
    const width = Math.max(1, Math.round(img.naturalWidth * ratio));
    const height = Math.max(1, Math.round(img.naturalHeight * ratio));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new CoverImageError(`Browser tidak mendukung pemrosesan ${spec.noun} lokal.`);
    }

    for (const [mime, quality] of spec.attempts) {
      ctx.clearRect(0, 0, width, height);
      if (mime === "image/jpeg") {
        // Fill solid white background so transparent PNGs never turn black in JPEG (B-07)
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, width, height);
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL(mime, quality);
      if (
        dataUrl.startsWith(`data:${mime};base64,`) &&
        dataUrl.length <= MAX_COVER_DATA_URL_BYTES &&
        estimateDataUrlBytes(dataUrl) <= spec.maxDecodedBytes
      ) {
        return dataUrl;
      }
    }

    throw new CoverImageError(
      `Ukuran ${spec.noun} masih terlalu besar setelah dikompresi. Pilih berkas yang lebih ringan.`,
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Compresses a project cover image locally to <= 160 KB (maxWidth 1024px). */
export async function compressProjectCoverLocally(file: File): Promise<string> {
  return compressImageLocally(file, {
    maxWidth: 1024,
    maxHeight: 640,
    maxDecodedBytes: MAX_PROJECT_COVER_BYTES,
    attempts: [
      ["image/webp", 0.8],
      ["image/webp", 0.66],
      ["image/jpeg", 0.76],
      ["image/jpeg", 0.58],
    ],
    noun: "gambar",
  });
}

/** Compresses an optional student portrait locally to <= 80 KB (maxSide 560px). */
export async function compressAvatarLocally(file: File): Promise<string> {
  return compressImageLocally(file, {
    maxWidth: 560,
    maxHeight: 560,
    maxDecodedBytes: MAX_AVATAR_BYTES,
    attempts: [
      ["image/webp", 0.78],
      ["image/webp", 0.62],
      ["image/jpeg", 0.74],
      ["image/jpeg", 0.56],
    ],
    noun: "foto",
  });
}

/** Compresses a custom block gallery or certificate photo locally to <= 120 KB (maxWidth 960px). */
export async function compressBlockPhotoLocally(file: File): Promise<string> {
  return compressImageLocally(file, {
    maxWidth: 960,
    maxHeight: 960,
    maxDecodedBytes: MAX_BLOCK_PHOTO_BYTES,
    attempts: [
      ["image/webp", 0.76],
      ["image/webp", 0.62],
      ["image/jpeg", 0.72],
      ["image/jpeg", 0.56],
    ],
    noun: "foto",
  });
}

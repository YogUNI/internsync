/**
 * 100% browser-local project cover image compressor for Auto-Portfolio Builder.
 * Resizes and compresses images via <canvas> into WebP/JPEG data URLs safely
 * below MAX_COVER_DATA_URL_BYTES without uploading to any external service.
 */

import { MAX_COVER_DATA_URL_BYTES } from "./schema";

const MAX_INPUT_BYTES = 8 * 1024 * 1024; // 8 MB raw file cap
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export class CoverImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CoverImageError";
  }
}

export async function compressProjectCoverLocally(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new CoverImageError("Gunakan gambar berformat JPG, PNG, atau WebP.");
  }
  if (file.size === 0) {
    throw new CoverImageError("Berkas gambar kosong.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new CoverImageError("Ukuran gambar mentah maksimal 8 MB.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new CoverImageError("Gambar gagal dibaca oleh browser."));
      el.src = objectUrl;
    });

    const maxWidth = 1120;
    const maxHeight = 700;
    const ratio = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
    const width = Math.max(1, Math.round(img.naturalWidth * ratio));
    const height = Math.max(1, Math.round(img.naturalHeight * ratio));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new CoverImageError("Browser tidak mendukung pemrosesan gambar lokal.");
    }
    ctx.drawImage(img, 0, 0, width, height);

    const attempts: [string, number][] = [
      ["image/webp", 0.82],
      ["image/webp", 0.68],
      ["image/jpeg", 0.78],
      ["image/jpeg", 0.6],
    ];

    for (const [mime, quality] of attempts) {
      const dataUrl = canvas.toDataURL(mime, quality);
      if (dataUrl.startsWith(`data:${mime};base64,`) && dataUrl.length <= MAX_COVER_DATA_URL_BYTES) {
        return dataUrl;
      }
    }

    throw new CoverImageError(
      "Gambar masih terlalu besar setelah dikompresi. Coba pilih tangkapan layar yang lebih ringan.",
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Compresses an optional student portrait locally into a crisp 640px vertical portrait. */
export async function compressAvatarLocally(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new CoverImageError("Gunakan foto berformat JPG, PNG, atau WebP.");
  }
  if (file.size === 0) {
    throw new CoverImageError("Berkas foto kosong.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new CoverImageError("Ukuran foto mentah maksimal 8 MB.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new CoverImageError("Foto gagal dibaca oleh browser."));
      el.src = objectUrl;
    });

    const maxSide = 680;
    const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * ratio));
    const height = Math.max(1, Math.round(img.naturalHeight * ratio));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new CoverImageError("Browser tidak mendukung pemrosesan foto lokal.");
    }
    ctx.drawImage(img, 0, 0, width, height);

    const attempts: [string, number][] = [
      ["image/webp", 0.84],
      ["image/jpeg", 0.8],
      ["image/jpeg", 0.65],
    ];
    for (const [mime, quality] of attempts) {
      const dataUrl = canvas.toDataURL(mime, quality);
      if (dataUrl.startsWith(`data:${mime};base64,`) && dataUrl.length <= 220_000) {
        return dataUrl;
      }
    }

    throw new CoverImageError("Foto masih terlalu besar setelah dikompresi.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

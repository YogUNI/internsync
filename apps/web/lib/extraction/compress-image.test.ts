// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

import {
  computeScaledDimensions,
  preparePosterImage,
} from "./compress-image";

function makeFakeFile(name: string, type: string, sizeBytes: number): File {
  const blob = new Blob([new Uint8Array(Math.min(sizeBytes, 128))], { type });
  const file = new File([blob], name, { type });
  Object.defineProperty(file, "size", { value: sizeBytes });
  return file;
}

describe("browser-local poster auto-compress (MAT-24)", () => {
  it("scales large camera dimensions while preserving aspect ratio", () => {
    expect(computeScaledDimensions(4000, 3000, 2048)).toEqual({
      width: 2048,
      height: 1536,
    });
    expect(computeScaledDimensions(1080, 1920, 2048)).toEqual({
      width: 1080,
      height: 1920,
    });
  });

  it("passes through posters <= 5 MB without recompression", async () => {
    const file = makeFakeFile("poster.png", "image/png", 1_200_000);
    const compressSpy = vi.fn();
    const res = await preparePosterImage(file, { compress: compressSpy });
    expect(compressSpy).not.toHaveBeenCalled();
    expect(res.compressed).toBe(false);
    expect(res.mime).toBe("image/png");
    expect(res.base64.length).toBeGreaterThan(0);
  });

  it("compresses phone camera posters > 5 MB locally until <= 4 MB", async () => {
    const bigPhoto = makeFakeFile("IMG_4021.jpg", "image/jpeg", 8_200_000);
    let call = 0;
    const compressSpy = vi.fn(async () => {
      call += 1;
      const outBlob = new Blob([new Uint8Array(64)], { type: "image/jpeg" });
      Object.defineProperty(outBlob, "size", {
        value: call === 1 ? 4_600_000 : 1_800_000,
      });
      return outBlob;
    });

    const res = await preparePosterImage(bigPhoto, { compress: compressSpy });
    expect(compressSpy).toHaveBeenCalledTimes(2);
    expect(res.compressed).toBe(true);
    expect(res.originalSizeKb).toBe(Math.round(8_200_000 / 1024));
    expect(res.sizeKb).toBe(Math.round(1_800_000 / 1024));
    expect(res.mime).toBe("image/jpeg");
  });

  it("rejects unsupported MIME types and files above 25 MB", async () => {
    const badMime = makeFakeFile("doc.gif", "image/gif", 500_000);
    await expect(preparePosterImage(badMime)).rejects.toThrow(/PNG, JPG, atau WebP/i);

    const hugeFile = makeFakeFile("huge.jpg", "image/jpeg", 30_000_000);
    await expect(preparePosterImage(hugeFile)).rejects.toThrow(/25 MB/i);
  });
});

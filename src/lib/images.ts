import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { getConfig } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { putObject, deleteObject } from "@/lib/storage";

const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);

/** Content-based sniffing so renamed executables/SVG never reach the decoder. */
function sniff(bytes: Uint8Array): "jpeg" | "png" | "webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

export type ProcessedImage = {
  key: string;
  bytes: Uint8Array;
  mimeType: string;
  size: number;
};

/**
 * Validates and re-encodes an uploaded image: strips metadata, bounds the
 * dimensions and normalizes to WebP. Object keys are random and never derived
 * from user input.
 */
export async function processImageUpload(
  file: File,
  shopId: string,
): Promise<ProcessedImage> {
  const config = getConfig();
  if (file.size <= 0) throw new AppError("validation.imageType");
  if (file.size > config.MAX_IMAGE_BYTES) throw new AppError("validation.imageSize");

  const input = new Uint8Array(await file.arrayBuffer());
  const format = sniff(input);
  if (!format || !ALLOWED_FORMATS.has(format)) throw new AppError("validation.imageType");

  let output: Buffer;
  try {
    const pipeline = sharp(input, {
      limitInputPixels: 40_000_000,
      failOn: "error",
      sequentialRead: true,
    });
    const metadata = await pipeline.metadata();
    if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
      throw new AppError("validation.imageType");
    }
    output = await pipeline
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("validation.imageType");
  }

  const key = `${shopId}/${randomUUID()}.webp`;
  await putObject(key, new Uint8Array(output), "image/webp");

  return {
    key,
    bytes: new Uint8Array(output),
    mimeType: "image/webp",
    size: output.byteLength,
  };
}

/** Best-effort cleanup used when a surrounding DB transaction fails. */
export async function discardUploads(keys: string[]): Promise<void> {
  await Promise.all(keys.map((key) => deleteObject(key).catch(() => undefined)));
}

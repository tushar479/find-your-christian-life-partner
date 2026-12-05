import "server-only";
import sharp from "sharp";
import {
  MAX_DECODED_PIXELS,
  MAX_PROCESSED_DIMENSION,
  PhotoProcessingError,
  type PhotoSource,
  mapSharpError,
  validatePhotoSource,
} from "./validation";

const TARGET_OUTPUT_BYTES = 1_000_000;
const STORAGE_OUTPUT_LIMIT_BYTES = 1_310_720;
const COMPRESSION_QUALITIES = [85, 80, 75] as const;
const REDUCED_DIMENSIONS = [1_440, 1_280, 1_120, 960, 800, 640, 480, 400];

export interface ProcessedPhoto {
  buffer: Buffer;
  mimeType: "image/webp";
  width: number;
  height: number;
  byteLength: number;
}

function getDimensionLimits(longestSourceEdge: number): number[] {
  const initialLimit = Math.min(
    longestSourceEdge,
    MAX_PROCESSED_DIMENSION,
  );
  return [
    initialLimit,
    ...REDUCED_DIMENSIONS.filter((dimension) => dimension < initialLimit),
  ];
}

async function validateOutput(buffer: Buffer): Promise<{
  width: number;
  height: number;
}> {
  let metadata;
  try {
    metadata = await sharp(buffer, {
      failOn: "warning",
      limitInputPixels: MAX_DECODED_PIXELS,
    }).metadata();
  } catch (error) {
    throw mapSharpError(error, "compression_failed");
  }

  if (
    metadata.format !== "webp" ||
    !metadata.width ||
    !metadata.height ||
    Math.max(metadata.width, metadata.height) > MAX_PROCESSED_DIMENSION ||
    metadata.hasAlpha ||
    metadata.exif ||
    metadata.icc ||
    metadata.iptc ||
    metadata.xmp
  ) {
    throw new PhotoProcessingError("compression_failed");
  }

  return { width: metadata.width, height: metadata.height };
}

export async function processProfilePhoto(
  source: PhotoSource,
): Promise<ProcessedPhoto> {
  const validatedSource = await validatePhotoSource(source);
  const longestSourceEdge = Math.max(
    validatedSource.width,
    validatedSource.height,
  );

  for (const dimensionLimit of getDimensionLimits(longestSourceEdge)) {
    for (const quality of COMPRESSION_QUALITIES) {
      let output: Buffer;
      try {
        output = await sharp(source.buffer, {
          failOn: "warning",
          limitInputPixels: MAX_DECODED_PIXELS,
        })
          .rotate()
          .flatten({ background: "#ffffff" })
          .resize({
            width: dimensionLimit,
            height: dimensionLimit,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality })
          .toBuffer();
      } catch (error) {
        throw mapSharpError(error, "compression_failed");
      }

      if (output.byteLength > STORAGE_OUTPUT_LIMIT_BYTES) {
        continue;
      }
      if (output.byteLength > TARGET_OUTPUT_BYTES) {
        continue;
      }

      const { width, height } = await validateOutput(output);
      return {
        buffer: output,
        mimeType: "image/webp",
        width,
        height,
        byteLength: output.byteLength,
      };
    }
  }

  throw new PhotoProcessingError("compression_failed");
}

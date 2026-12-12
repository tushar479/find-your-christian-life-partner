import "server-only";
import sharp from "sharp";

export const MAX_SOURCE_BYTES = 10_000_000;
export const MIN_SOURCE_DIMENSION = 400;
export const MAX_PROCESSED_DIMENSION = 1_600;

// A 20 MP limit bounds a single decoded RGBA frame to roughly 80 MB.
export const MAX_DECODED_PIXELS = 20_000_000;

export const PHOTO_PROCESSING_ERROR_CATEGORIES = [
  "empty_file",
  "file_too_large",
  "unsupported_format",
  "invalid_image",
  "animated_image",
  "image_too_small",
  "image_too_large_to_decode",
  "compression_failed",
] as const;

export type PhotoProcessingErrorCategory =
  (typeof PHOTO_PROCESSING_ERROR_CATEGORIES)[number];

export class PhotoProcessingError extends Error {
  constructor(readonly category: PhotoProcessingErrorCategory) {
    super("Photo processing failed.");
    this.name = "PhotoProcessingError";
  }
}

export interface PhotoSource {
  buffer: Buffer;
  mimeType?: string;
  framingStatus?: "likely_full_body" | "likely_cropped" | "uncertain" | "no_person";
  manualReviewRequested?: boolean;
}

export interface ValidatedPhotoSource {
  format: "jpeg" | "png" | "webp";
  width: number;
  height: number;
}

const MIME_TYPES = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function hasPngAnimationControlChunk(buffer: Buffer): boolean {
  if (
    buffer.byteLength < PNG_SIGNATURE.byteLength ||
    !buffer.subarray(0, PNG_SIGNATURE.byteLength).equals(PNG_SIGNATURE)
  ) {
    return false;
  }

  let offset = PNG_SIGNATURE.byteLength;
  while (offset + 12 <= buffer.byteLength) {
    const dataLength = buffer.readUInt32BE(offset);
    const chunkEnd = offset + dataLength + 12;
    if (chunkEnd > buffer.byteLength) {
      return false;
    }

    const chunkType = buffer.toString("ascii", offset + 4, offset + 8);
    if (chunkType === "acTL") {
      return true;
    }
    if (chunkType === "IEND") {
      return false;
    }
    offset = chunkEnd;
  }

  return false;
}

export function mapSharpError(
  error: unknown,
  fallback: PhotoProcessingErrorCategory,
): PhotoProcessingError {
  const message = error instanceof Error ? error.message : "";

  if (/pixel limit|exceed(?:s|ed)?[^.]*pixels?/i.test(message)) {
    return new PhotoProcessingError("image_too_large_to_decode");
  }
  if (/unsupported image format|unsupported format/i.test(message)) {
    return new PhotoProcessingError("unsupported_format");
  }
  if (
    /corrupt|truncated|premature|end of (?:file|stream)|unable to (?:read|decode)|not enough data|load_buffer|failed to load/i.test(
      message,
    )
  ) {
    return new PhotoProcessingError("invalid_image");
  }

  return new PhotoProcessingError(fallback);
}

export async function validatePhotoSource(
  source: PhotoSource,
): Promise<ValidatedPhotoSource> {
  if (!Buffer.isBuffer(source.buffer) || source.buffer.byteLength === 0) {
    throw new PhotoProcessingError("empty_file");
  }
  if (source.buffer.byteLength > MAX_SOURCE_BYTES) {
    throw new PhotoProcessingError("file_too_large");
  }

  let metadata;
  try {
    metadata = await sharp(source.buffer, {
      failOn: "warning",
      limitInputPixels: MAX_DECODED_PIXELS,
    }).metadata();
  } catch (error) {
    throw mapSharpError(error, "invalid_image");
  }

  if (
    metadata.format !== "jpeg" &&
    metadata.format !== "png" &&
    metadata.format !== "webp"
  ) {
    throw new PhotoProcessingError("unsupported_format");
  }

  const suppliedMimeType = source.mimeType?.trim().toLowerCase();
  if (
    suppliedMimeType &&
    suppliedMimeType !== MIME_TYPES[metadata.format]
  ) {
    throw new PhotoProcessingError("unsupported_format");
  }

  if (
    (metadata.format === "png" && hasPngAnimationControlChunk(source.buffer)) ||
    (metadata.pages ?? 1) > 1 ||
    (metadata.pageHeight !== undefined &&
      metadata.height !== undefined &&
      metadata.pageHeight < metadata.height)
  ) {
    throw new PhotoProcessingError("animated_image");
  }

  if (!metadata.width || !metadata.height) {
    throw new PhotoProcessingError("invalid_image");
  }
  if (metadata.width * metadata.height > MAX_DECODED_PIXELS) {
    throw new PhotoProcessingError("image_too_large_to_decode");
  }

  const width = metadata.autoOrient.width;
  const height = metadata.autoOrient.height;

  if (width < MIN_SOURCE_DIMENSION || height < MIN_SOURCE_DIMENSION) {
    throw new PhotoProcessingError("image_too_small");
  }

  return { format: metadata.format, width, height };
}

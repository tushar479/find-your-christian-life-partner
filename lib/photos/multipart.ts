import "server-only";

import Busboy from "busboy";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { MAX_SOURCE_BYTES, type PhotoSource } from "./validation";

export const MAX_MULTIPART_REQUEST_BYTES = 10_065_536;

export type MultipartRequestErrorCode =
  | "invalid_content_type"
  | "invalid_content_length"
  | "payload_too_large"
  | "invalid_multipart"
  | "invalid_file";

export class MultipartRequestError extends Error {
  constructor(readonly code: MultipartRequestErrorCode) {
    super("Invalid photo upload request.");
    this.name = "MultipartRequestError";
  }
}

async function* readWebStream(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<Uint8Array> {
  const reader = stream.getReader();
  let completed = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        completed = true;
        return;
      }
      yield value;
    }
  } finally {
    if (!completed) {
      await reader.cancel().catch(() => undefined);
    }
    reader.releaseLock();
  }
}

function readContentLength(value: string | null): number | null {
  if (value === null) {
    return null;
  }

  if (!/^\d+$/.test(value)) {
    throw new MultipartRequestError("invalid_content_length");
  }

  const length = Number(value);
  if (!Number.isSafeInteger(length)) {
    throw new MultipartRequestError("invalid_content_length");
  }
  if (length > MAX_MULTIPART_REQUEST_BYTES) {
    throw new MultipartRequestError("payload_too_large");
  }

  return length;
}

export async function parsePhotoMultipart(
  request: Request,
): Promise<PhotoSource> {
  const contentType = request.headers.get("content-type");
  if (
    !contentType ||
    contentType.split(";", 1)[0].trim().toLowerCase() !==
      "multipart/form-data"
  ) {
    throw new MultipartRequestError("invalid_content_type");
  }

  readContentLength(request.headers.get("content-length"));

  if (!request.body) {
    throw new MultipartRequestError("invalid_multipart");
  }

  let parser: ReturnType<typeof Busboy>;
  try {
    parser = Busboy({
      headers: { "content-type": contentType },
      limits: {
        fileSize: MAX_SOURCE_BYTES,
        files: 2,
        fields: 2,
        parts: 4,
        fieldNameSize: 64,
        fieldSize: 128,
      },
    });
  } catch {
    throw new MultipartRequestError("invalid_multipart");
  }

  let totalBytes = 0;
  let fileCount = 0;
  let fileBytes = 0;
  let fileMimeType = "";
  let framingStatus:
    | "likely_full_body"
    | "likely_cropped"
    | "uncertain"
    | "no_person"
    | undefined;
  let manualReviewRequested = false;
  let failure: MultipartRequestError | null = null;
  const chunks: Buffer[] = [];

  parser.on("file", (fieldName, file, info) => {
    fileCount += 1;
    fileMimeType = info.mimeType.toLowerCase();

    if (
      fieldName !== "photo" ||
      fileCount !== 1 ||
      !["image/jpeg", "image/png", "image/webp"].includes(fileMimeType)
    ) {
      failure ??= new MultipartRequestError("invalid_file");
      file.resume();
      return;
    }

    file.on("data", (chunk: Buffer) => {
      fileBytes += chunk.byteLength;
      chunks.push(chunk);
    });
    file.once("limit", () => {
      failure = new MultipartRequestError("payload_too_large");
      chunks.length = 0;
    });
  });
  parser.on("field", (fieldName, value) => {
    if (fieldName === "framing_status") {
      if (
        value === "likely_full_body" ||
        value === "likely_cropped" ||
        value === "uncertain" ||
        value === "no_person"
      ) {
        framingStatus = value;
      } else {
        failure ??= new MultipartRequestError("invalid_file");
      }
      return;
    }
    if (fieldName === "manual_review_requested") {
      if (value === "true") {
        manualReviewRequested = true;
      } else if (value !== "false") {
        failure ??= new MultipartRequestError("invalid_file");
      }
      return;
    }
    failure ??= new MultipartRequestError("invalid_file");
  });
  parser.once("filesLimit", () => {
    failure ??= new MultipartRequestError("invalid_file");
  });
  parser.once("fieldsLimit", () => {
    failure ??= new MultipartRequestError("invalid_file");
  });
  parser.once("partsLimit", () => {
    failure ??= new MultipartRequestError("invalid_file");
  });

  const bodyLimiter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      totalBytes += chunk.byteLength;
      if (totalBytes > MAX_MULTIPART_REQUEST_BYTES) {
        callback(new MultipartRequestError("payload_too_large"));
        return;
      }
      callback(null, chunk);
    },
  });

  try {
    await pipeline(Readable.from(readWebStream(request.body)), bodyLimiter, parser);
  } catch (error) {
    if (failure) {
      throw failure;
    }
    if (error instanceof MultipartRequestError) {
      throw error;
    }
    throw new MultipartRequestError("invalid_multipart");
  }

  if (failure) {
    throw failure;
  }
  if (fileCount !== 1 || fileBytes > MAX_SOURCE_BYTES) {
    throw new MultipartRequestError("invalid_file");
  }

  return {
    buffer: Buffer.concat(chunks, fileBytes),
    mimeType: fileMimeType,
    framingStatus,
    manualReviewRequested,
  };
}

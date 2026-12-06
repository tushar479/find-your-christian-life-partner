import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_MULTIPART_REQUEST_BYTES,
  MultipartRequestError,
  parsePhotoMultipart,
} from "./multipart";
import { MAX_SOURCE_BYTES } from "./validation";

function multipartRequest(
  parts: string | Buffer,
  options: { contentLength?: string; contentType?: string } = {},
) {
  const boundary = "photo-upload-boundary";
  const prefix = [
    `--${boundary}`,
    'Content-Disposition: form-data; name="photo"; filename="source.jpg"',
    "Content-Type: image/jpeg",
    "",
  ].join("\r\n");
  const suffix = [
    `--${boundary}--`,
    "",
  ].join("\r\n");
  const body = Buffer.concat([
    Buffer.from(prefix, "utf8"),
    Buffer.from("\r\n"),
    Buffer.isBuffer(parts) ? parts : Buffer.from(parts, "utf8"),
    Buffer.from(`\r\n${suffix}`, "utf8"),
  ]);

  return new Request("https://example.test/api/photos", {
    method: "POST",
    headers: {
      "content-type":
        options.contentType ?? `multipart/form-data; boundary=${boundary}`,
      ...(options.contentLength
        ? { "content-length": options.contentLength }
        : {}),
    },
    body,
  });
}

test("parses exactly one image file without trusting its filename", async () => {
  const body = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const request = multipartRequest(body);
  const parsed = await parsePhotoMultipart(request);

  assert.deepEqual(parsed.buffer, body);
  assert.equal(parsed.mimeType, "image/jpeg");
});

test("rejects multipart requests containing extra files", async () => {
  const request = multipartRequest("not-an-image");
  const boundary = "photo-upload-boundary";
  const body = [
    `--${boundary}`,
    'Content-Disposition: form-data; name="photo"; filename="one.jpg"',
    "Content-Type: image/jpeg",
    "",
    "one",
    `--${boundary}`,
    'Content-Disposition: form-data; name="photo"; filename="two.jpg"',
    "Content-Type: image/jpeg",
    "",
    "two",
    `--${boundary}--`,
    "",
  ].join("\r\n");
  const twoFiles = new Request(request.url, {
    method: "POST",
    headers: request.headers,
    body,
  });

  await assert.rejects(
    parsePhotoMultipart(twoFiles),
    (error: unknown) =>
      error instanceof MultipartRequestError && error.code === "invalid_file",
  );
});

test("rejects multipart fields instead of accepting browser metadata", async () => {
  const boundary = "photo-upload-boundary";
  const body = [
    `--${boundary}`,
    'Content-Disposition: form-data; name="owner"',
    "",
    "browser-controlled",
    `--${boundary}--`,
    "",
  ].join("\r\n");
  const request = new Request("https://example.test/api/photos", {
    method: "POST",
    headers: {
      "content-type": `multipart/form-data; boundary=${boundary}`,
    },
    body,
  });

  await assert.rejects(
    parsePhotoMultipart(request),
    (error: unknown) =>
      error instanceof MultipartRequestError && error.code === "invalid_file",
  );
});

test("rejects a file over the source-size limit while streaming", async () => {
  await assert.rejects(
    parsePhotoMultipart(multipartRequest(Buffer.alloc(MAX_SOURCE_BYTES + 1))),
    (error: unknown) =>
      error instanceof MultipartRequestError &&
      error.code === "payload_too_large",
  );
});

test("rejects a request over the total body limit before parsing", async () => {
  await assert.rejects(
    parsePhotoMultipart(
      multipartRequest("unused", {
        contentLength: String(MAX_MULTIPART_REQUEST_BYTES + 1),
      }),
    ),
    (error: unknown) =>
      error instanceof MultipartRequestError &&
      error.code === "payload_too_large",
  );
});

test("rejects non-multipart requests", async () => {
  await assert.rejects(
    parsePhotoMultipart(
      multipartRequest("unused", { contentType: "application/json" }),
    ),
    (error: unknown) =>
      error instanceof MultipartRequestError &&
      error.code === "invalid_content_type",
  );
});

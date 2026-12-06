import assert from "node:assert/strict";
import test from "node:test";
import {
  createPhotoStorage,
  PHOTO_STORAGE_BUCKET,
  SIGNED_PREVIEW_TTL_SECONDS,
} from "./storage";

function createHarness() {
  const calls: {
    bucket?: string;
    upload?: [string, Buffer, { contentType: string; upsert: false }];
    signed?: [string, number];
    remove?: string[][];
  } = {};
  const bucket = {
    async upload(
      path: string,
      file: Buffer,
      options: { contentType: string; upsert: false },
    ) {
      calls.upload = [path, file, options];
      return { data: { path }, error: null };
    },
    async createSignedUrl(path: string, expiresIn: number) {
      calls.signed = [path, expiresIn];
      return { data: { signedUrl: "https://signed.example.test/opaque" }, error: null };
    },
    async remove(paths: string[]) {
      calls.remove = [paths];
      return { data: paths, error: null };
    },
  };
  const storage = createPhotoStorage({
    from(bucketName) {
      calls.bucket = bucketName;
      return bucket;
    },
  });

  return { calls, storage };
}

test("uploads WebP without upserting and to the private photo bucket", async () => {
  const { calls, storage } = createHarness();
  const bytes = Buffer.from("webp");
  const result = await storage.upload(
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.webp",
    bytes,
  );

  assert.deepEqual(result, { ok: true });
  assert.equal(calls.bucket, PHOTO_STORAGE_BUCKET);
  assert.equal(calls.upload?.[1], bytes);
  assert.deepEqual(calls.upload?.[2], {
    contentType: "image/webp",
    upsert: false,
  });
});

test("creates short-lived signed previews", async () => {
  const { calls, storage } = createHarness();
  const result = await storage.createSignedPreview(
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.webp",
  );

  assert.deepEqual(result, {
    ok: true,
    signedUrl: "https://signed.example.test/opaque",
  });
  assert.deepEqual(calls.signed, [
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.webp",
    SIGNED_PREVIEW_TTL_SECONDS,
  ]);
});

test("treats a not-found delete as already cleaned", async () => {
  const bucket = {
    async upload() {
      return { data: null, error: null };
    },
    async createSignedUrl() {
      return { data: null, error: null };
    },
    async remove() {
      return {
        data: null,
        error: { statusCode: 404, message: "Not Found" },
      };
    },
  };
  const storage = createPhotoStorage({ from: () => bucket });

  assert.deepEqual(
    await storage.remove(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.webp",
    ),
    { ok: true },
  );
});

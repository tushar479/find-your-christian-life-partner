import assert from "node:assert/strict";
import test from "node:test";
import {
  createPhotoUploadService,
  tryAcquirePhotoProcessingSlot,
  type PhotoRpcResult,
  type PhotoUploadRpc,
  type PhotoUploadServiceDependencies,
} from "./service";
import { PhotoProcessingError } from "./validation";

const memberId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const operationId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const photoId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const processingToken = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const uploadToken = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const idempotencyKey = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const storagePath = `${memberId}/${photoId}.webp`;
const authenticatedAccess = {
  status: "authenticated",
  userId: memberId,
  supabase: {} as never,
} as const;

function result(data: unknown): PhotoRpcResult {
  return { data, error: null };
}

function failure(message: string): PhotoRpcResult {
  return { data: null, error: { message } };
}

interface HarnessOptions {
  reservationStatus?: string;
  claimResult?: PhotoRpcResult;
  reconcileResult?: PhotoRpcResult;
  beginResult?: PhotoRpcResult;
  confirmResult?: PhotoRpcResult;
  finalizeResult?: PhotoRpcResult;
  uploadResult?: { ok: true } | { ok: false; category: "unavailable" };
  processingError?: Error;
  slotAvailable?: boolean;
  isPrimary?: boolean;
  displayOrder?: number;
}

function createHarness(options: HarnessOptions = {}) {
  const calls: string[] = [];
  const rpc: PhotoUploadRpc = {
    async reserve(key) {
      calls.push(`reserve:${key}`);
      return result([
        {
          operation_id: operationId,
          photo_id: photoId,
          operation_status: options.reservationStatus ?? "reserved",
        },
      ]);
    },
    async claim(id) {
      calls.push(`claim:${id}`);
      return (
        options.claimResult ??
        result([
          {
            processing_lease_token: processingToken,
            prior_upload_lease_token: null,
          },
        ])
      );
    },
    async begin(id, token, priorToken) {
      calls.push(`begin:${id}:${token}:${priorToken ?? "null"}`);
      return (
        options.beginResult ??
        result([
          {
            photo_id: photoId,
            storage_path: storagePath,
            upload_lease_until: "2026-12-05T21:00:00.000Z",
            upload_lease_token: uploadToken,
          },
        ])
      );
    },
    async reconcile(id) {
      calls.push(`reconcile:${id}`);
      return options.reconcileResult ?? failure("photo_storage_object_invalid");
    },
    async confirm(id) {
      calls.push(`confirm:${id}`);
      return options.confirmResult ?? result(512_000);
    },
    async fail(id, code) {
      calls.push(`fail:${id}:${code}`);
      return result("failed");
    },
    async finalize(id) {
      calls.push(`finalize:${id}`);
      return (
        options.finalizeResult ??
        result([
          {
            photo_id: photoId,
            display_order: options.displayOrder ?? 1,
            is_primary: options.isPrimary ?? true,
            review_status: "pending",
            operation_status: "completed",
          },
        ])
      );
    },
    async setFraming(id, framingStatus, manualReviewRequested) {
      calls.push(
        `setFraming:${id}:${framingStatus}:${manualReviewRequested}`,
      );
      return result(null);
    },
  };

  const dependencies: PhotoUploadServiceDependencies = {
    rpc,
    async uploadStorageObject(path, buffer) {
      calls.push(`upload:${path}:${buffer.toString()}`);
      return options.uploadResult ?? { ok: true };
    },
    async processPhoto(source) {
      calls.push(`process:${source.buffer.toString()}`);
      if (options.processingError) {
        throw options.processingError;
      }
      return {
        buffer: Buffer.from("processed"),
        mimeType: "image/webp",
        width: 800,
        height: 800,
        byteLength: 512_000,
      };
    },
    tryAcquireProcessingSlot() {
      calls.push("slot");
      return options.slotAvailable === false ? null : () => calls.push("release");
    },
    logFailure(stage) {
      calls.push(`log:${stage}`);
    },
  };

  return {
    calls,
    service: createPhotoUploadService(dependencies),
  };
}

test("upload flow claims, processes, hands off, uploads once, confirms, and finalizes", async () => {
  const harness = createHarness();
  const response = await harness.service.upload(
    authenticatedAccess,
    idempotencyKey,
    { buffer: Buffer.from("source") },
  );

  assert.deepEqual(response, {
    ok: true,
    code: "uploaded",
    photo: {
      id: photoId,
      displayOrder: 1,
      isPrimary: true,
      reviewStatus: "pending",
    },
  });
  assert.deepEqual(
    harness.calls.filter((call) =>
      ["claim", "process", "begin", "upload", "confirm", "finalize"].some(
        (stage) => call.startsWith(`${stage}:`),
      ),
    ),
    [
      `claim:${operationId}`,
      "process:source",
      `begin:${operationId}:${processingToken}:null`,
      `upload:${storagePath}:processed`,
      `confirm:${operationId}`,
      `finalize:${operationId}`,
    ],
  );
});

test("replacement photo remains pending and records manual review without approval", async () => {
  const harness = createHarness({
    isPrimary: false,
    displayOrder: 2,
  });
  const response = await harness.service.upload(
    authenticatedAccess,
    idempotencyKey,
    {
      buffer: Buffer.from("replacement"),
      framingStatus: "uncertain",
      manualReviewRequested: true,
    },
  );

  assert.deepEqual(response, {
    ok: true,
    code: "uploaded",
    photo: {
      id: photoId,
      displayOrder: 2,
      isPrimary: false,
      reviewStatus: "pending",
    },
  });
  assert.equal(
    harness.calls.includes(
      `setFraming:${photoId}:uncertain:true`,
    ),
    true,
  );
  assert.equal(
    harness.calls.some((call) => call.startsWith("admin_review_photo:")),
    false,
  );
});

test("active upload recovery reconciles without processing or a second write", async () => {
  const harness = createHarness({
    reservationStatus: "uploading",
    reconcileResult: result(512_000),
  });
  const response = await harness.service.upload(
    authenticatedAccess,
    idempotencyKey,
    { buffer: Buffer.from("retry") },
  );

  assert.equal(response.ok, true);
  assert.equal(harness.calls.some((call) => call.startsWith("process:")), false);
  assert.equal(harness.calls.some((call) => call.startsWith("upload:")), false);
  assert.equal(harness.calls.includes(`finalize:${operationId}`), true);
});

test("a current processing claim prevents duplicate Sharp work", async () => {
  const harness = createHarness({
    claimResult: failure("photo_processing_already_claimed"),
  });
  const response = await harness.service.upload(
    authenticatedAccess,
    idempotencyKey,
    { buffer: Buffer.from("source") },
  );

  assert.deepEqual(response, { ok: true, code: "processing" });
  assert.equal(harness.calls.some((call) => call.startsWith("process:")), false);
  assert.equal(harness.calls.some((call) => call.startsWith("upload:")), false);
});

test("an ambiguous Storage failure remains recoverable and is not retried inline", async () => {
  const harness = createHarness({
    uploadResult: { ok: false, category: "unavailable" },
  });
  const response = await harness.service.upload(
    authenticatedAccess,
    idempotencyKey,
    { buffer: Buffer.from("source") },
  );

  assert.deepEqual(response, { ok: true, code: "processing" });
  assert.equal(harness.calls.filter((call) => call.startsWith("upload:")).length, 1);
  assert.equal(harness.calls.some((call) => call.startsWith("confirm:")), false);
  assert.equal(harness.calls.some((call) => call.startsWith("finalize:")), false);
});

test("processing validation failures fail the operation without starting Storage", async () => {
  const harness = createHarness({
    processingError: new PhotoProcessingError("invalid_image"),
  });
  const response = await harness.service.upload(
    authenticatedAccess,
    idempotencyKey,
    { buffer: Buffer.from("bad") },
  );

  assert.deepEqual(response, { ok: false, code: "invalid_image" });
  assert.equal(harness.calls.includes(`fail:${operationId}:processing_failed`), true);
  assert.equal(harness.calls.some((call) => call.startsWith("upload:")), false);
});

test("the local processing semaphore rejects work when saturated", async () => {
  const harness = createHarness({ slotAvailable: false });
  const response = await harness.service.upload(
    authenticatedAccess,
    idempotencyKey,
    { buffer: Buffer.from("source") },
  );

  assert.deepEqual(response, { ok: false, code: "unavailable" });
  assert.equal(harness.calls.some((call) => call.startsWith("reserve:")), false);
});

test("the per-instance semaphore caps concurrent photo processing at two", () => {
  const first = tryAcquirePhotoProcessingSlot();
  const second = tryAcquirePhotoProcessingSlot();
  const third = tryAcquirePhotoProcessingSlot();

  assert.notEqual(first, null);
  assert.notEqual(second, null);
  assert.equal(third, null);
  first?.();
  second?.();

  const next = tryAcquirePhotoProcessingSlot();
  assert.notEqual(next, null);
  next?.();
});

test("unauthenticated requests never reach photo RPCs", async () => {
  const harness = createHarness();
  const response = await harness.service.upload(
    { status: "unauthenticated" },
    idempotencyKey,
    { buffer: Buffer.from("source") },
  );

  assert.deepEqual(response, { ok: false, code: "unauthenticated" });
  assert.equal(harness.calls.some((call) => call.startsWith("reserve:")), false);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  createPhotoCleanupService,
  type PhotoCleanupRpc,
  type PhotoCleanupServiceDependencies,
} from "./cleanup";
import type { PhotoRpcResult } from "./service";

const cleanupId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const leaseToken = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const userId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const photoId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const storagePath = `${userId}/${photoId}.webp`;

function result(data: unknown): PhotoRpcResult {
  return { data, error: null };
}

function createHarness(options: {
  removeResult?: { ok: true } | { ok: false; category: "timeout" };
  path?: string;
} = {}) {
  const calls: string[] = [];
  const rpc: PhotoCleanupRpc = {
    async discover(limit) {
      calls.push(`discover:${limit}`);
      return result(1);
    },
    async claim(limit) {
      calls.push(`claim:${limit}`);
      return result([
        {
          cleanup_id: cleanupId,
          bucket_id: "profile-photos",
          storage_path: options.path ?? storagePath,
          lease_token: leaseToken,
        },
      ]);
    },
    async complete(id, token) {
      calls.push(`complete:${id}:${token}`);
      return result(null);
    },
    async fail(id, token, code) {
      calls.push(`fail:${id}:${token}:${code}`);
      return result("retry");
    },
  };
  const dependencies: PhotoCleanupServiceDependencies = {
    rpc,
    async removeStorageObject(path) {
      calls.push(`remove:${path}`);
      return options.removeResult ?? { ok: true };
    },
    logFailure(stage) {
      calls.push(`log:${stage}`);
    },
  };
  return { calls, service: createPhotoCleanupService(dependencies) };
}

test("discovers bounded jobs, removes canonical paths, and completes leases", async () => {
  const harness = createHarness();
  const resultValue = await harness.service.run();

  assert.deepEqual(resultValue, {
    ok: true,
    discovered: 1,
    claimed: 1,
    completed: 1,
    failed: 0,
  });
  assert.deepEqual(harness.calls, [
    "discover:20",
    "claim:20",
    `remove:${storagePath}`,
    `complete:${cleanupId}:${leaseToken}`,
  ]);
});

test("records failed deletes with a safe retry category", async () => {
  const harness = createHarness({
    removeResult: { ok: false, category: "timeout" },
  });
  const resultValue = await harness.service.run();

  assert.equal(resultValue.ok, true);
  assert.equal(
    harness.calls.includes(`fail:${cleanupId}:${leaseToken}:timeout`),
    true,
  );
  assert.equal(harness.calls.some((call) => call.startsWith("complete:")), false);
});

test("rejects malformed or non-canonical paths before Storage deletion", async () => {
  const harness = createHarness({ path: "other-user/arbitrary.webp" });
  const resultValue = await harness.service.run();

  assert.deepEqual(resultValue, { ok: false });
  assert.equal(harness.calls.some((call) => call.startsWith("remove:")), false);
});

import "server-only";

import {
  PHOTO_STORAGE_BUCKET,
  type PhotoStorageFailure,
  type PhotoStorageResult,
} from "./storage";
import type { PhotoRpcResult } from "./service";

const MAX_CLEANUP_BATCH_SIZE = 20;
export type PhotoCleanupBatchSize = 1 | typeof MAX_CLEANUP_BATCH_SIZE;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CANONICAL_PHOTO_PATH =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/i;

export interface PhotoCleanupRpc {
  discover(limit: number): PromiseLike<PhotoRpcResult>;
  claim(limit: number): PromiseLike<PhotoRpcResult>;
  complete(cleanupId: string, leaseToken: string): PromiseLike<PhotoRpcResult>;
  fail(
    cleanupId: string,
    leaseToken: string,
    errorCode:
      | "storage_unavailable"
      | "rate_limited"
      | "timeout"
      | "permission_denied"
      | "unknown",
  ): PromiseLike<PhotoRpcResult>;
}

export interface PhotoCleanupServiceDependencies {
  batchSize: PhotoCleanupBatchSize;
  rpc: PhotoCleanupRpc;
  removeStorageObject(path: string): Promise<PhotoStorageResult>;
  logFailure(stage: string): void;
}

export type PhotoCleanupResult =
  | {
      ok: true;
      discovered: number;
      claimed: number;
      completed: number;
      failed: number;
    }
  | { ok: false };

interface CleanupJob {
  cleanupId: string;
  leaseToken: string;
  path: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function rpcError(result: PhotoRpcResult | null): boolean {
  return result === null || Boolean(result.error);
}

async function callRpc(
  call: () => PromiseLike<PhotoRpcResult>,
  dependencies: PhotoCleanupServiceDependencies,
  stage: string,
): Promise<PhotoRpcResult | null> {
  try {
    const result = await call();
    if (result.error) {
      dependencies.logFailure(stage);
    }
    return result;
  } catch {
    dependencies.logFailure(stage);
    return null;
  }
}

function readScalarCount(value: unknown, batchSize: number): number | null {
  const count = typeof value === "string" ? Number(value) : value;
  return typeof count === "number" &&
    Number.isInteger(count) &&
    count >= 0 &&
    count <= batchSize &&
    count <= MAX_CLEANUP_BATCH_SIZE
    ? count
    : null;
}

function readCleanupJobs(
  value: unknown,
  batchSize: number,
): CleanupJob[] | null {
  if (
    !Array.isArray(value) ||
    value.length > batchSize ||
    value.length > MAX_CLEANUP_BATCH_SIZE
  ) {
    return null;
  }

  const jobs: CleanupJob[] = [];
  for (const candidate of value) {
    if (
      !isRecord(candidate) ||
      typeof candidate.cleanup_id !== "string" ||
      !UUID_PATTERN.test(candidate.cleanup_id) ||
      typeof candidate.lease_token !== "string" ||
      !UUID_PATTERN.test(candidate.lease_token) ||
      candidate.bucket_id !== PHOTO_STORAGE_BUCKET ||
      typeof candidate.storage_path !== "string" ||
      !CANONICAL_PHOTO_PATH.test(candidate.storage_path)
    ) {
      return null;
    }

    jobs.push({
      cleanupId: candidate.cleanup_id,
      leaseToken: candidate.lease_token,
      path: candidate.storage_path,
    });
  }
  return jobs;
}

function cleanupErrorCode(
  category: PhotoStorageFailure,
): "storage_unavailable" | "rate_limited" | "timeout" | "permission_denied" | "unknown" {
  if (
    category === "rate_limited" ||
    category === "timeout" ||
    category === "permission_denied"
  ) {
    return category;
  }
  if (category === "unavailable") {
    return "storage_unavailable";
  }
  return "unknown";
}

export function createPhotoCleanupService(
  dependencies: PhotoCleanupServiceDependencies,
) {
  async function run(): Promise<PhotoCleanupResult> {
    const batchSize = dependencies.batchSize;
    const discoveredResult = await callRpc(
      () => dependencies.rpc.discover(batchSize),
      dependencies,
      "photo_expiry_discovery",
    );
    if (!discoveredResult || discoveredResult.error) {
      return { ok: false };
    }

    const discovered = readScalarCount(discoveredResult.data, batchSize);
    if (discovered === null) {
      dependencies.logFailure("photo_expiry_discovery_response");
      return { ok: false };
    }

    const claimResult = await callRpc(
      () => dependencies.rpc.claim(batchSize),
      dependencies,
      "photo_cleanup_claim",
    );
    if (!claimResult || claimResult.error) {
      return { ok: false };
    }

    const jobs = readCleanupJobs(claimResult.data, batchSize);
    if (!jobs) {
      dependencies.logFailure("photo_cleanup_claim_response");
      return { ok: false };
    }

    let completed = 0;
    let failed = 0;

    for (const job of jobs) {
      let removal: PhotoStorageResult;
      try {
        removal = await dependencies.removeStorageObject(job.path);
      } catch {
        removal = { ok: false, category: "unavailable" };
      }

      if (removal.ok) {
        const completeResult = await callRpc(
          () => dependencies.rpc.complete(job.cleanupId, job.leaseToken),
          dependencies,
          "photo_cleanup_completion",
        );
        if (rpcError(completeResult)) {
          failed += 1;
          continue;
        }
        completed += 1;
        continue;
      }

      const failResult = await callRpc(
        () =>
          dependencies.rpc.fail(
            job.cleanupId,
            job.leaseToken,
            cleanupErrorCode(removal.category),
          ),
        dependencies,
        "photo_cleanup_failure_recording",
      );
      if (rpcError(failResult)) {
        dependencies.logFailure("photo_cleanup_failure_recording");
      }
      failed += 1;
    }

    return {
      ok: true,
      discovered,
      claimed: jobs.length,
      completed,
      failed,
    };
  }

  return { run };
}

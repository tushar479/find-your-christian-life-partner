import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createPhotoCleanupService,
  type PhotoCleanupBatchSize,
} from "@/lib/photos/cleanup";
import { createPhotoStorage } from "@/lib/photos/storage";

function jsonResponse(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function hasCleanupAuthorization(request: Request, secret: string): boolean {
  const supplied = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected);
  if (
    supplied.length > 512 ||
    suppliedBytes.byteLength !== expectedBytes.byteLength
  ) {
    return false;
  }

  return timingSafeEqual(suppliedBytes, expectedBytes);
}

export async function POST(request: Request) {
  const secret = process.env.PHOTO_CLEANUP_SECRET;
  if (!secret || secret.length < 32) {
    console.error("Photo cleanup authorization is not configured.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }
  if (!hasCleanupAuthorization(request, secret)) {
    return jsonResponse({ ok: false, code: "unauthorized" }, 401);
  }

  const batchSize: PhotoCleanupBatchSize =
    process.env.NODE_ENV === "development" ? 1 : 20;
  const admin = createAdminClient();
  if (!admin.ok) {
    console.error("Photo cleanup service configuration is unavailable.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  const storage = createPhotoStorage(admin.client.storage);
  const cleanup = createPhotoCleanupService({
    batchSize,
    rpc: {
      discover(limit) {
        return admin.client.rpc("discover_expired_photo_uploads", {
          p_limit: limit,
        });
      },
      claim(limit) {
        return admin.client.rpc("claim_photo_cleanup", {
          p_limit: limit,
        });
      },
      complete(cleanupId, leaseToken) {
        return admin.client.rpc("complete_photo_cleanup", {
          p_cleanup_id: cleanupId,
          p_lease_token: leaseToken,
        });
      },
      fail(cleanupId, leaseToken, errorCode) {
        return admin.client.rpc("fail_photo_cleanup", {
          p_cleanup_id: cleanupId,
          p_lease_token: leaseToken,
          p_error_code: errorCode,
        });
      },
    },
    removeStorageObject: storage.remove,
    logFailure(stage) {
      console.error("Photo cleanup operation failed.", { stage });
    },
  });

  try {
    const result = await cleanup.run();
    return result.ok
      ? jsonResponse(result, 200)
      : jsonResponse({ ok: false, code: "unavailable" }, 503);
  } catch {
    console.error("Photo cleanup operation failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }
}

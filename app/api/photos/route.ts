import { createAdminClient } from "@/lib/supabase/admin";
import { getOnboardingAccess } from "@/lib/onboarding/auth";
import { parsePhotoMultipart, MultipartRequestError } from "@/lib/photos/multipart";
import {
  createPhotoUploadService,
  tryAcquirePhotoProcessingSlot,
} from "@/lib/photos/service";
import { processProfilePhoto } from "@/lib/photos/processing";
import { createPhotoStorage } from "@/lib/photos/storage";
import type { PhotoSource } from "@/lib/photos/validation";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonResponse(
  body: unknown,
  status: number,
  headers: Record<string, string> = {},
) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return false;
  }

  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function multipartErrorStatus(code: MultipartRequestError["code"]): number {
  if (code === "payload_too_large") {
    return 413;
  }
  if (code === "invalid_content_type") {
    return 415;
  }
  return 400;
}

function uploadResultStatus(code: string): number {
  switch (code) {
    case "uploaded":
      return 201;
    case "processing":
      return 202;
    case "unauthenticated":
      return 401;
    case "email_unconfirmed":
    case "ineligible":
      return 403;
    case "invalid_input":
      return 400;
    case "upload_in_progress":
    case "operation_inactive":
    case "photo_limit_reached":
    case "operation_expired":
      return 409;
    case "empty_file":
    case "file_too_large":
    case "unsupported_format":
    case "invalid_image":
    case "animated_image":
    case "image_too_small":
    case "image_too_large_to_decode":
    case "compression_failed":
      return 422;
    default:
      return 503;
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ ok: false, code: "forbidden" }, 403);
  }

  let access: Awaited<ReturnType<typeof getOnboardingAccess>>;
  try {
    access = await getOnboardingAccess();
  } catch {
    console.error("Photo upload authorization was unavailable.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  if (access.status === "unauthenticated") {
    return jsonResponse({ ok: false, code: "unauthenticated" }, 401);
  }
  if (access.status === "email-unconfirmed") {
    return jsonResponse({ ok: false, code: "email_unconfirmed" }, 403);
  }
  if (access.status !== "authenticated") {
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  const idempotencyKey = request.headers.get("idempotency-key");
  if (!idempotencyKey || !UUID_PATTERN.test(idempotencyKey)) {
    return jsonResponse({ ok: false, code: "invalid_input" }, 400);
  }

  const releaseSlot = tryAcquirePhotoProcessingSlot();
  if (!releaseSlot) {
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  try {
    let source: PhotoSource;
    try {
      source = await parsePhotoMultipart(request);
    } catch (error) {
      if (error instanceof MultipartRequestError) {
        return jsonResponse(
          { ok: false, code: error.code },
          multipartErrorStatus(error.code),
        );
      }
      console.error("Photo multipart parsing failed.");
      return jsonResponse({ ok: false, code: "invalid_multipart" }, 400);
    }

    const admin = createAdminClient();
    if (!admin.ok) {
      console.error("Photo upload service configuration is unavailable.");
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    const storage = createPhotoStorage(admin.client.storage);
    const service = createPhotoUploadService({
      rpc: {
        reserve(idempotencyKeyValue) {
          return access.supabase.rpc("reserve_own_photo_upload", {
            p_idempotency_key: idempotencyKeyValue,
          });
        },
        claim(operationId) {
          return admin.client.rpc("claim_photo_processing", {
            p_operation_id: operationId,
          });
        },
        begin(operationId, processingLeaseToken, priorUploadLeaseToken) {
          return admin.client.rpc("begin_photo_upload", {
            p_operation_id: operationId,
            p_processing_lease_token: processingLeaseToken,
            p_upload_lease_token: priorUploadLeaseToken,
          });
        },
        reconcile(operationId) {
          return admin.client.rpc("reconcile_photo_upload", {
            p_operation_id: operationId,
          });
        },
        confirm(operationId) {
          return admin.client.rpc("confirm_photo_upload", {
            p_operation_id: operationId,
          });
        },
        fail(operationId, failureCode) {
          return admin.client.rpc("fail_photo_upload", {
            p_operation_id: operationId,
            p_failure_code: failureCode,
          });
        },
        finalize(operationId) {
          return access.supabase.rpc("finalize_own_photo_upload", {
            p_operation_id: operationId,
          });
        },
        setFraming(photoId, framingStatus, manualReviewRequested) {
          return access.supabase.rpc("set_own_photo_framing", {
            p_photo_id: photoId,
            p_framing_status: framingStatus,
            p_manual_review_requested: manualReviewRequested,
          });
        },
      },
      uploadStorageObject: storage.upload,
      processPhoto: processProfilePhoto,
      tryAcquireProcessingSlot: tryAcquirePhotoProcessingSlot,
      logFailure(stage) {
        console.error("Photo upload operation failed.", { stage });
      },
    });

    const result = await service.upload(
      access,
      idempotencyKey,
      source,
      releaseSlot,
    );
    if (result.ok && result.code === "processing") {
      return jsonResponse(result, 202);
    }
    return jsonResponse(result, uploadResultStatus(result.code));
  } catch {
    console.error("Photo upload operation failed.", {
      stage: "request",
    });
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  } finally {
    releaseSlot();
  }
}

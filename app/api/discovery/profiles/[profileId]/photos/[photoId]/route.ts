import { createAdminClient } from "@/lib/supabase/admin";
import { getOnboardingAccess } from "@/lib/onboarding/auth";
import {
  createPhotoStorage,
  SIGNED_PREVIEW_TTL_SECONDS,
} from "@/lib/photos/storage";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATABASE_ERROR_CODE_PATTERN = /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/;

function jsonResponse(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function sanitizedDatabaseErrorCode(code: string | undefined): string {
  const normalizedCode = code?.toUpperCase();
  return normalizedCode && DATABASE_ERROR_CODE_PATTERN.test(normalizedCode)
    ? normalizedCode
    : "unknown";
}

export async function GET(
  _request: Request,
  context: {
    params: Promise<{ profileId: string; photoId: string }>;
  },
) {
  let access: Awaited<ReturnType<typeof getOnboardingAccess>>;
  try {
    access = await getOnboardingAccess();
  } catch {
    console.error("Discovery photo authorization was unavailable.");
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

  const { profileId, photoId } = await context.params;
  if (!UUID_PATTERN.test(profileId) || !UUID_PATTERN.test(photoId)) {
    return jsonResponse({ ok: false, code: "not_found" }, 404);
  }

  const admin = createAdminClient();
  if (!admin.ok) {
    console.error("Discovery photo signing is unavailable.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  try {
    const { data: storagePath, error } = await admin.client.rpc(
      "resolve_discoverable_photo_storage_path",
      {
        p_requester_user_id: access.userId,
        p_profile_id: profileId,
        p_photo_id: photoId,
      },
    );

    if (error) {
      console.error("Discovery photo authorization lookup failed.", {
        code: sanitizedDatabaseErrorCode(error.code),
      });
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }
    if (typeof storagePath !== "string" || storagePath.length === 0) {
      return jsonResponse({ ok: false, code: "not_found" }, 404);
    }

    const storage = createPhotoStorage(admin.client.storage);
    const signedPreview = await storage.createSignedPreview(storagePath);
    if (!signedPreview.ok) {
      console.error("Discovery photo signing failed.", {
        category: signedPreview.category,
      });
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    return jsonResponse(
      {
        ok: true,
        url: signedPreview.signedUrl,
        expiresInSeconds: SIGNED_PREVIEW_TTL_SECONDS,
      },
      200,
    );
  } catch {
    console.error("Discovery photo request failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }
}

import { createAdminClient } from "@/lib/supabase/admin";
import { getOnboardingAccess } from "@/lib/onboarding/auth";
import {
  createPhotoStorage,
  SIGNED_PREVIEW_TTL_SECONDS,
} from "@/lib/photos/storage";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATABASE_ERROR_CODE_PATTERN = /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/;
const PREVIEW_ELIGIBLE_ACCOUNT_STATUSES = ["pending", "active"];
const PREVIEW_ELIGIBLE_PROFILE_STATUSES = [
  "draft",
  "incomplete",
  "payment_pending",
  "changes_required",
  "under_review",
  "approved",
  "rejected",
  "suspended",
];

function sanitizedDatabaseErrorCode(code: string | undefined): string {
  const normalizedCode = code?.toUpperCase();
  return normalizedCode && DATABASE_ERROR_CODE_PATTERN.test(normalizedCode)
    ? normalizedCode
    : "unknown";
}

function jsonResponse(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ photoId: string }> },
) {
  let access: Awaited<ReturnType<typeof getOnboardingAccess>>;
  try {
    access = await getOnboardingAccess();
  } catch {
    console.error("Photo preview authorization was unavailable.");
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

  const { photoId } = await context.params;
  if (!UUID_PATTERN.test(photoId)) {
    return jsonResponse({ ok: false, code: "not_found" }, 404);
  }

  try {
    const [accountResult, profileResult, photoResult, adminCheckResult] =
      await Promise.all([
      access.supabase
        .from("users")
        .select("id, account_status")
        .eq("id", access.userId)
        .maybeSingle(),
      access.supabase
        .from("profiles")
        .select("user_id, profile_status")
        .eq("user_id", access.userId)
        .maybeSingle(),
      access.supabase
        .from("photos")
        .select("id, storage_path")
        .eq("id", photoId)
        .eq("user_id", access.userId)
        .is("removed_at", null)
        .maybeSingle(),
      access.supabase.rpc("is_current_user_admin"),
    ]);

    const lookupErrors: Array<{
      lookup: "account" | "profile" | "photo" | "admin_check";
      code: string;
    }> = [];
    if (accountResult.error) {
      lookupErrors.push({
        lookup: "account",
        code: sanitizedDatabaseErrorCode(accountResult.error.code),
      });
    }
    if (profileResult.error) {
      lookupErrors.push({
        lookup: "profile",
        code: sanitizedDatabaseErrorCode(profileResult.error.code),
      });
    }
    if (photoResult.error) {
      lookupErrors.push({
        lookup: "photo",
        code: sanitizedDatabaseErrorCode(photoResult.error.code),
      });
    }
    if (adminCheckResult.error) {
      lookupErrors.push({
        lookup: "admin_check",
        code: sanitizedDatabaseErrorCode(adminCheckResult.error.code),
      });
    }

    if (lookupErrors.length > 0) {
      for (const lookupError of lookupErrors) {
        console.error("Photo preview authorization lookup failed.", lookupError);
      }
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    if (typeof adminCheckResult.data !== "boolean") {
      console.error("Photo preview authorization lookup failed.", {
        lookup: "admin_check",
        code: "unknown",
      });
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    if (
      adminCheckResult.data ||
      !accountResult.data ||
      accountResult.data.id !== access.userId ||
      !PREVIEW_ELIGIBLE_ACCOUNT_STATUSES.includes(
        accountResult.data.account_status,
      ) ||
      !profileResult.data ||
      profileResult.data.user_id !== access.userId ||
      !PREVIEW_ELIGIBLE_PROFILE_STATUSES.includes(
        profileResult.data.profile_status,
      )
    ) {
      return jsonResponse({ ok: false, code: "ineligible" }, 403);
    }

    const expectedPath = `${access.userId}/${photoId}.webp`;
    if (
      !photoResult.data ||
      photoResult.data.id !== photoId ||
      photoResult.data.storage_path !== expectedPath
    ) {
      return jsonResponse({ ok: false, code: "not_found" }, 404);
    }

    const admin = createAdminClient();
    if (!admin.ok) {
      console.error("Photo preview service configuration is unavailable.");
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    const storage = createPhotoStorage(admin.client.storage);
    const signedPreview = await storage.createSignedPreview(expectedPath);
    if (!signedPreview.ok) {
      console.error("Photo preview signing failed.", {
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
    console.error("Photo preview request failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }
}

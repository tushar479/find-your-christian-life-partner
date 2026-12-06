import { createAdminClient } from "@/lib/supabase/admin";
import { getOnboardingAccess } from "@/lib/onboarding/auth";
import { createPhotoStorage } from "@/lib/photos/storage";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

  const admin = createAdminClient();
  if (!admin.ok) {
    console.error("Photo preview service configuration is unavailable.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  try {
    const [accountResult, profileResult, photoResult] = await Promise.all([
      admin.client
        .from("users")
        .select("role, account_status")
        .eq("id", access.userId)
        .maybeSingle(),
      admin.client
        .from("profiles")
        .select("profile_status")
        .eq("user_id", access.userId)
        .maybeSingle(),
      admin.client
        .from("photos")
        .select("id, storage_path")
        .eq("id", photoId)
        .eq("user_id", access.userId)
        .is("removed_at", null)
        .maybeSingle(),
    ]);

    if (accountResult.error || profileResult.error || photoResult.error) {
      console.error("Photo preview authorization lookup failed.");
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    if (
      accountResult.data?.role !== "member" ||
      accountResult.data.account_status !== "pending" ||
      !["draft", "changes_required"].includes(
        profileResult.data?.profile_status ?? "",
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
        expiresInSeconds: 300,
      },
      200,
    );
  } catch {
    console.error("Photo preview request failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }
}

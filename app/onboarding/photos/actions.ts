"use server";

import { revalidatePath } from "next/cache";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EDITABLE_PROFILE_STATUSES = ["draft", "changes_required"];

export type PhotoActionResult =
  | { ok: true }
  | {
      ok: false;
      code:
        | "unauthenticated"
        | "email_unconfirmed"
        | "unavailable"
        | "ineligible"
        | "profile_locked"
        | "invalid_photo"
        | "photo_not_found"
        | "failed";
    };

type AuthenticatedPageAccess = Extract<
  Awaited<ReturnType<typeof requireOnboardingPageAccess>>,
  { status: "authenticated" }
>;
type PhotoActionFailureCode = Extract<
  PhotoActionResult,
  { ok: false }
>["code"];

type PhotoEditGate =
  | { ok: true; access: AuthenticatedPageAccess }
  | { ok: false; code: PhotoActionFailureCode };

function logLookupFailure(lookup: string, errorCode?: string) {
  console.error("Photo action authorization lookup failed.", {
    lookup,
    code:
      errorCode && /^[0-9A-Z]{5}$/.test(errorCode.toUpperCase())
        ? errorCode.toUpperCase()
        : "unknown",
  });
}

async function checkPhotoEditAccess(photoId: string): Promise<PhotoEditGate> {
  const access = await requireOnboardingPageAccess();
  if (access.status !== "authenticated") {
    return { ok: false, code: "unavailable" };
  }

  if (!UUID_PATTERN.test(photoId)) {
    return { ok: false, code: "invalid_photo" };
  }

  try {
    const [accountResult, profileResult, adminCheckResult] =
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
        access.supabase.rpc("is_current_user_admin"),
      ]);

    if (accountResult.error) {
      logLookupFailure("account", accountResult.error.code);
    }
    if (profileResult.error) {
      logLookupFailure("profile", profileResult.error.code);
    }
    if (adminCheckResult.error) {
      logLookupFailure("admin_check", adminCheckResult.error.code);
    }
    if (
      accountResult.error ||
      profileResult.error ||
      adminCheckResult.error ||
      typeof adminCheckResult.data !== "boolean"
    ) {
      if (!adminCheckResult.error && typeof adminCheckResult.data !== "boolean") {
        logLookupFailure("admin_check");
      }
      return { ok: false, code: "unavailable" };
    }

    if (
      adminCheckResult.data ||
      !accountResult.data ||
      accountResult.data.id !== access.userId
    ) {
      return { ok: false, code: "ineligible" };
    }

    if (
      accountResult.data.account_status !== "pending" ||
      !profileResult.data ||
      profileResult.data.user_id !== access.userId ||
      !EDITABLE_PROFILE_STATUSES.includes(profileResult.data.profile_status)
    ) {
      return { ok: false, code: "profile_locked" };
    }

    const photoResult = await access.supabase
      .from("photos")
      .select("id")
      .eq("id", photoId)
      .eq("user_id", access.userId)
      .is("removed_at", null)
      .maybeSingle();

    if (photoResult.error) {
      logLookupFailure("photo", photoResult.error.code);
      return { ok: false, code: "unavailable" };
    }
    if (!photoResult.data || photoResult.data.id !== photoId) {
      return { ok: false, code: "photo_not_found" };
    }

    return { ok: true, access };
  } catch {
    console.error("Photo action authorization was unavailable.");
    return { ok: false, code: "unavailable" };
  }
}

async function updatePhoto(photoId: string, rpcName: string) {
  const gate = await checkPhotoEditAccess(photoId);
  if (!gate.ok) {
    return gate;
  }

  try {
    const { error } = await gate.access.supabase.rpc(rpcName, {
      p_photo_id: photoId,
    });
    if (error) {
      console.error("Photo management update failed.");
      return { ok: false as const, code: "failed" as const };
    }

    revalidatePath("/onboarding/photos");
    return { ok: true as const };
  } catch {
    console.error("Photo management update was unavailable.");
    return { ok: false as const, code: "failed" as const };
  }
}

export async function setPrimaryPhotoAction(
  photoId: string,
): Promise<PhotoActionResult> {
  return updatePhoto(photoId, "set_own_primary_photo");
}

export async function removePhotoAction(
  photoId: string,
): Promise<PhotoActionResult> {
  return updatePhoto(photoId, "remove_own_photo");
}

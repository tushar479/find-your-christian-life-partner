import "server-only";

import { getOnboardingAccess } from "@/lib/onboarding/auth";

const DATABASE_ERROR_CODE_PATTERN = /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/;

function sanitizedDatabaseErrorCode(code: string | undefined): string {
  const normalizedCode = code?.toUpperCase();
  return normalizedCode && DATABASE_ERROR_CODE_PATTERN.test(normalizedCode)
    ? normalizedCode
    : "unknown";
}

export type AdminAccessResult =
  | {
      status: "authorized";
      userId: string;
      supabase: Extract<
        Awaited<ReturnType<typeof getOnboardingAccess>>,
        { status: "authenticated" }
      >["supabase"];
    }
  | {
      status:
        | "unauthenticated"
        | "email-unconfirmed"
        | "forbidden"
        | "unavailable";
    };

export async function getAdminAccess(): Promise<AdminAccessResult> {
  try {
    const access = await getOnboardingAccess();
    if (access.status !== "authenticated") {
      return { status: access.status };
    }

    const { data, error } = await access.supabase.rpc(
      "is_current_user_admin",
    );
    if (error) {
      console.error("Admin authorization lookup failed.", {
        code: sanitizedDatabaseErrorCode(error.code),
      });
      return { status: "unavailable" };
    }
    if (typeof data !== "boolean") {
      console.error("Admin authorization lookup failed.", {
        code: "invalid_result",
      });
      return { status: "unavailable" };
    }
    if (!data) {
      return { status: "forbidden" };
    }

    return {
      status: "authorized",
      userId: access.userId,
      supabase: access.supabase,
    };
  } catch {
    console.error("Admin authorization was unavailable.");
    return { status: "unavailable" };
  }
}

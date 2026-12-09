import type { createClient } from "@/lib/supabase/server";

export type MembershipEligibilityClient = Awaited<
  ReturnType<typeof createClient>
>;

export type MembershipCheckoutEligibility =
  | { status: "unavailable"; errorCode: string | null }
  | { status: "account-missing" }
  | { status: "account-ineligible" }
  | { status: "profile-missing" }
  | { status: "profile-unapproved" }
  | { status: "eligible"; countryCode: string | null };

function getErrorCode(value: unknown): string | null {
  if (
    typeof value === "object"
    && value !== null
    && "code" in value
    && typeof value.code === "string"
  ) {
    return value.code;
  }
  return null;
}

export async function loadMembershipCheckoutEligibility(
  supabase: MembershipEligibilityClient,
  userId: string,
): Promise<MembershipCheckoutEligibility> {
  try {
    const [accountResult, profileResult] = await Promise.all([
      supabase
        .from("users")
        .select("account_status")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("profile_status,country_code")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    if (accountResult.error || profileResult.error) {
      return {
        status: "unavailable",
        errorCode:
          getErrorCode(accountResult.error) ??
          getErrorCode(profileResult.error),
      };
    }

    if (!accountResult.data) {
      return { status: "account-missing" };
    }
    if (accountResult.data.account_status !== "pending") {
      return { status: "account-ineligible" };
    }
    if (!profileResult.data) {
      return { status: "profile-missing" };
    }
    if (profileResult.data.profile_status !== "approved") {
      return { status: "profile-unapproved" };
    }

    return {
      status: "eligible",
      countryCode:
        typeof profileResult.data.country_code === "string"
          ? profileResult.data.country_code
          : null,
    };
  } catch {
    return { status: "unavailable", errorCode: null };
  }
}

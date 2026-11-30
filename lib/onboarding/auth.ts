import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function getOnboardingAccess() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  if (error) {
    console.error("Unable to verify onboarding session.", {
      errorName: error.name,
    });
    return { status: "unavailable" as const };
  }

  if (!data.user) {
    return { status: "unauthenticated" as const };
  }

  if (!data.user.email_confirmed_at) {
    return {
      status: "email-unconfirmed" as const,
      userId: data.user.id,
    };
  }

  return {
    status: "authenticated" as const,
    userId: data.user.id,
    supabase,
  };
}

export async function requireOnboardingPageAccess() {
  const access = await getOnboardingAccess();

  if (access.status === "unauthenticated") {
    redirect("/login");
  }

  if (access.status === "email-unconfirmed") {
    redirect("/account");
  }

  return access;
}

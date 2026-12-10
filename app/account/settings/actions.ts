"use server";

import { revalidatePath } from "next/cache";
import { getMemberDashboardAccess } from "@/lib/member/dashboard";

type SettingsActionState = {
  status: "success" | "error";
  message: string;
} | null;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACCOUNT_STATUSES = new Set([
  "pending",
  "active",
  "suspended",
  "deletion_requested",
]);

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

async function getEligibleMember() {
  const access = await getMemberDashboardAccess();
  if (access.status !== "member") {
    return null;
  }

  const { data, error } = await access.supabase
    .from("users")
    .select("id,role,account_status,deleted_at")
    .eq("id", access.userId)
    .maybeSingle();

  if (error) {
    console.error("Member settings authorization lookup failed.", {
      code: error.code,
    });
    return null;
  }

  if (
    !data ||
    data.id !== access.userId ||
    data.role !== "member" ||
    data.deleted_at !== null ||
    typeof data.account_status !== "string" ||
    !ACCOUNT_STATUSES.has(data.account_status)
  ) {
    return null;
  }

  return { ...access, accountStatus: data.account_status };
}

type EligibleMember = NonNullable<Awaited<ReturnType<typeof getEligibleMember>>>;

async function verifyCurrentPassword(
  access: EligibleMember,
  password: string,
) {
  const { data: identity, error: identityError } =
    await access.supabase.auth.getUser();

  if (identityError) {
    console.error("Member settings identity verification failed.", {
      code: identityError.code,
    });
    return false;
  }

  if (
    !identity.user ||
    identity.user.id !== access.userId ||
    !identity.user.email
  ) {
    return false;
  }

  const { data, error } = await access.supabase.auth.signInWithPassword({
    email: identity.user.email,
    password,
  });

  return (
    !error &&
    data.user?.id === access.userId &&
    typeof data.session?.access_token === "string" &&
    data.session.access_token.length > 0
  );
}

function isSafeConsentUrl(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    );
  } catch {
    return false;
  }
}

export async function updateMemberPasswordAction(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  void previousState;
  const currentPassword = getString(formData, "currentPassword");
  const newPassword = getString(formData, "newPassword");
  const confirmPassword = getString(formData, "confirmPassword");

  if (!currentPassword || !newPassword || !confirmPassword) {
    return { status: "error", message: "Complete all password fields." };
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return {
      status: "error",
      message: "Your new password must be between 8 and 128 characters.",
    };
  }
  if (newPassword !== confirmPassword) {
    return { status: "error", message: "Your new passwords do not match." };
  }
  if (newPassword === currentPassword) {
    return {
      status: "error",
      message: "Choose a new password different from your current password.",
    };
  }

  try {
    const access = await getEligibleMember();
    if (!access) {
      return {
        status: "error",
        message: "Account security settings are unavailable.",
      };
    }
    if (!(await verifyCurrentPassword(access, currentPassword))) {
      return {
        status: "error",
        message: "We couldn't verify your current password. Check it and try again.",
      };
    }

    const { error } = await access.supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) {
      console.error("Member password update failed.", { code: error.code });
      return {
        status: "error",
        message: "We couldn't update your password. Refresh and try again.",
      };
    }

    revalidatePath("/account/settings");
    return { status: "success", message: "Your password has been updated." };
  } catch {
    console.error("Member password update was unavailable.");
    return {
      status: "error",
      message: "We couldn't update your password. Refresh and try again.",
    };
  }
}

export async function manageProfileVisibilityConsentAction(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  void previousState;
  const operation = getString(formData, "operation");
  const documentId = getString(formData, "documentId");

  if (
    !UUID_PATTERN.test(documentId) ||
    (operation !== "accept" && operation !== "withdraw")
  ) {
    return {
      status: "error",
      message: "This profile-visibility consent request is invalid.",
    };
  }

  try {
    const access = await getEligibleMember();
    if (!access) {
      return {
        status: "error",
        message: "Privacy settings are unavailable.",
      };
    }

    const { data: document, error: documentError } = await access.supabase
      .from("consent_documents")
      .select("id,document_url")
      .eq("id", documentId)
      .eq("consent_type", "approved_profile_visibility")
      .eq("is_current", true)
      .lte("effective_at", new Date().toISOString())
      .maybeSingle();

    if (documentError) {
      console.error("Profile-visibility consent lookup failed.", {
        code: documentError.code,
      });
      return {
        status: "error",
        message: "We couldn't verify the current consent document.",
      };
    }
    if (!document || document.id !== documentId) {
      return {
        status: "error",
        message: "This consent document is no longer current.",
      };
    }

    if (operation === "accept") {
      if (formData.get("acceptance") !== "on") {
        return {
          status: "error",
          message: "Confirm that you have reviewed and accept the current document.",
        };
      }
      if (
        !["pending", "active"].includes(access.accountStatus) ||
        !isSafeConsentUrl(document.document_url)
      ) {
        return {
          status: "error",
          message: "Profile-visibility consent cannot be accepted right now.",
        };
      }

      const { data, error } = await access.supabase.rpc(
        "accept_current_consent",
        { p_document_id: documentId },
      );
      if (error || typeof data !== "string") {
        console.error("Profile-visibility consent acceptance failed.", {
          code: error?.code ?? "invalid_result",
        });
        return {
          status: "error",
          message: "We couldn't save your consent. Refresh and try again.",
        };
      }

      revalidatePath("/account/settings");
      revalidatePath("/account/discover");
      revalidatePath("/account");
      return {
        status: "success",
        message: "Your profile-visibility consent has been recorded.",
      };
    }

    if (formData.get("withdrawalConfirmation") !== "on") {
      return {
        status: "error",
        message: "Confirm that you want to withdraw profile-visibility consent.",
      };
    }

    const consentRecordId = getString(formData, "consentRecordId");
    if (!UUID_PATTERN.test(consentRecordId)) {
      return {
        status: "error",
        message: "This consent record is invalid.",
      };
    }

    const { data: record, error: recordError } = await access.supabase
      .from("consent_records")
      .select("id")
      .eq("id", consentRecordId)
      .eq("user_id", access.userId)
      .eq("document_id", documentId)
      .maybeSingle();

    if (recordError) {
      console.error("Profile-visibility consent ownership lookup failed.", {
        code: recordError.code,
      });
      return {
        status: "error",
        message: "We couldn't verify your consent record.",
      };
    }
    if (!record || record.id !== consentRecordId) {
      return {
        status: "error",
        message: "This consent record is unavailable.",
      };
    }

    const { data, error } = await access.supabase.rpc(
      "withdraw_own_consent",
      { p_consent_record_id: consentRecordId },
    );
    if (error || typeof data !== "string") {
      console.error("Profile-visibility consent withdrawal failed.", {
        code: error?.code ?? "invalid_result",
      });
      return {
        status: "error",
        message: "We couldn't withdraw your consent. Refresh and try again.",
      };
    }

    revalidatePath("/account/settings");
    revalidatePath("/account/discover");
    revalidatePath("/account");
    return {
      status: "success",
      message: "Your profile-visibility consent has been withdrawn.",
    };
  } catch {
    console.error("Profile-visibility consent update was unavailable.");
    return {
      status: "error",
      message: "We couldn't update your privacy choice. Refresh and try again.",
    };
  }
}

export async function requestAccountDeletionAction(
  previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  void previousState;
  const currentPassword = getString(formData, "currentPassword");
  if (!currentPassword || formData.get("confirmation") !== "on") {
    return {
      status: "error",
      message: "Confirm the request and enter your current password.",
    };
  }

  try {
    const access = await getEligibleMember();
    if (!access) {
      return {
        status: "error",
        message: "Account deletion requests are unavailable.",
      };
    }
    if (!(await verifyCurrentPassword(access, currentPassword))) {
      return {
        status: "error",
        message: "We couldn't verify your current password. Check it and try again.",
      };
    }

    const { data, error } = await access.supabase.rpc(
      "request_own_account_deletion",
    );
    if (
      error ||
      (data !== "requested" && data !== "already_requested")
    ) {
      console.error("Member account deletion request failed.", {
        code: error?.code ?? "invalid_result",
      });
      return {
        status: "error",
        message: "We couldn't record your deletion request. Refresh and try again.",
      };
    }

    revalidatePath("/account/settings");
    revalidatePath("/account");
    return {
      status: "success",
      message: "Your account deletion request has been recorded.",
    };
  } catch {
    console.error("Member account deletion request was unavailable.");
    return {
      status: "error",
      message: "We couldn't record your deletion request. Refresh and try again.",
    };
  }
}

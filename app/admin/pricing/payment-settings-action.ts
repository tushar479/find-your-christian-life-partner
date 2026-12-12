"use server";

import { revalidatePath } from "next/cache";
import { getAdminAccess } from "@/lib/admin/access";

export async function setPaymentSettingAction(
  _previous: { status: string; message: string },
  formData: FormData,
) {
  const setting = formData.get("setting");
  const enabled = formData.get("enabled");
  if (
    (setting !== "payments_enabled" && setting !== "temporary_free_access_enabled") ||
    (enabled !== "true" && enabled !== "false")
  ) {
    return { status: "error", message: "Invalid setting. Refresh and try again." };
  }
  const access = await getAdminAccess();
  if (access.status !== "authorized") {
    return { status: "error", message: "Administrator access is required." };
  }
  let result;
  try {
    result = await access.supabase.rpc("admin_set_matchmaking_setting", {
      p_setting: setting,
      p_enabled: enabled === "true",
    });
  } catch {
    console.error("Unable to update matchmaking setting.");
    return { status: "error", message: "The setting could not be saved. Try again." };
  }
  const { data, error } = result;
  if (error || data !== true) {
    console.error("Unable to update matchmaking setting.", { code: error?.code });
    return { status: "error", message: "The setting could not be saved. Try again." };
  }
  revalidatePath("/admin/pricing");
  return { status: "success", message: "Setting updated." };
}

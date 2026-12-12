"use server";

import { revalidatePath } from "next/cache";
import { getMemberDashboardAccess } from "@/lib/member/dashboard";

export async function saveAutomaticContactAction(
  _previous: { status: string; message: string },
  formData: FormData,
) {
  const shareEmail = formData.get("shareEmail") === "on";
  const sharePhone = formData.get("sharePhone") === "on";
  const emailValue = formData.get("contactEmail");
  const contactEmail = typeof emailValue === "string" ? emailValue.trim() : "";
  const acknowledgedVersion = formData.get("acknowledged");
  if ((shareEmail || sharePhone) && acknowledgedVersion !== "automatic-contact-v1") {
    return { status: "error", message: "Confirm your choice before enabling automatic sharing." };
  }
  if (shareEmail && !contactEmail) {
    return { status: "error", message: "Enter the contact email you want to share." };
  }
  const access = await getMemberDashboardAccess();
  if (access.status !== "member") {
    return { status: "error", message: "Member access could not be verified." };
  }
  let result;
  try {
    result = await access.supabase.rpc("set_own_automatic_contact_preferences", {
      p_share_email: shareEmail,
      p_contact_email: shareEmail ? contactEmail : null,
      p_share_phone: sharePhone,
      p_acknowledged_version: shareEmail || sharePhone ? "automatic-contact-v1" : null,
    });
  } catch {
    console.error("Unable to save automatic contact preferences.");
    return { status: "error", message: "Your choices could not be saved. Try again." };
  }
  const { data, error } = result;
  if (error || data !== true) {
    console.error("Unable to save automatic contact preferences.", { code: error?.code });
    return {
      status: "error",
      message: error?.message === "member_contact_phone_unverified"
        ? "Verify your phone number before choosing to share it."
        : error?.message === "automatic_contact_email_invalid"
          ? "Enter a valid contact email different from your sign-in email."
        : "Your choices could not be saved. Check your email and try again.",
    };
  }
  revalidatePath("/account/settings");
  return { status: "success", message: "Automatic sharing choices saved." };
}

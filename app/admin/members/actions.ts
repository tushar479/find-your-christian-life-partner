"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin/access";
import { parseReason, parseUuid } from "@/lib/admin/f3-validation";

type MemberAction = "suspend" | "reactivate";

export async function suspendMemberAction(formData: FormData): Promise<void> {
  await updateMember(formData, "suspend");
}

export async function reactivateMemberAction(formData: FormData): Promise<void> {
  await updateMember(formData, "reactivate");
}

async function updateMember(
  formData: FormData,
  action: MemberAction,
): Promise<void> {
  const destination = "/admin/members?result=failed";
  const access = await getAdminAccess();
  if (access.status !== "authorized") redirect(destination);
  const memberId = parseUuid(formData.get("memberId"));
  const reason = parseReason(formData.get("reason"));
  if (!memberId || !reason) redirect("/admin/members?result=invalid");

  const operation =
    action === "suspend" ? "admin_suspend_member" : "admin_reactivate_member";
  try {
    const { error } = await access.supabase.rpc(operation, {
      p_member_user_id: memberId,
      p_reason: reason,
    });
    if (error) {
      console.error("Administrator member action failed.", {
        operation,
        code:
          typeof error.code === "string" && /^[0-9A-Z]{5}$/i.test(error.code)
            ? error.code.toUpperCase()
            : "unknown",
      });
      redirect(destination);
    }
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "digest" in error
    ) {
      throw error;
    }
    console.error("Administrator member action was unavailable.", { operation });
    redirect(destination);
  }

  revalidatePath("/admin/members");
  revalidatePath(`/admin/members/${memberId}`);
  redirect(`/admin/members/${memberId}?result=success`);
}

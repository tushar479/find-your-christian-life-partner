"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin/access";
import { isPlatformOwner } from "@/lib/admin/f3-access";
import { parseReason, parseUuid } from "@/lib/admin/f3-validation";

type RevocationKind = "administrator" | "invitation";

function logFailure(operation: string, code: unknown) {
  console.error("Administrator user action failed.", {
    operation,
    code:
      typeof code === "string" && /^[0-9A-Z]{5}$/i.test(code)
        ? code.toUpperCase()
        : "unknown",
  });
}

export async function revokeAdministratorAction(formData: FormData): Promise<void> {
  await revoke(formData, "administrator");
}

export async function revokeAdminInvitationAction(formData: FormData): Promise<void> {
  await revoke(formData, "invitation");
}

async function revoke(formData: FormData, kind: RevocationKind): Promise<void> {
  const failurePath = "/admin/users?result=failed";
  const access = await getAdminAccess();
  if (access.status !== "authorized") redirect(failurePath);
  if (!(await isPlatformOwner(access.supabase))) redirect(failurePath);

  const targetId = parseUuid(formData.get(kind === "administrator" ? "adminUserId" : "invitationId"));
  const reason = parseReason(formData.get("reason"));
  if (!targetId || !reason) redirect("/admin/users?result=invalid");

  const operation =
    kind === "administrator" ? "revoke_administrator" : "revoke_admin_invitation";
  try {
    const { error } = await access.supabase.rpc(operation, {
      ...(kind === "administrator"
        ? { p_admin_user_id: targetId }
        : { p_invitation_id: targetId }),
      p_reason: reason,
    });
    if (error) {
      logFailure(operation, error.code);
      redirect(failurePath);
    }
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "digest" in error
    ) {
      throw error;
    }
    console.error("Administrator user action was unavailable.", { operation });
    redirect(failurePath);
  }

  revalidatePath("/admin/users");
  redirect("/admin/users?result=success");
}

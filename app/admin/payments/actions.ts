"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin/access";
import { parseChoice, parseReason, parseUuid } from "@/lib/admin/f3-validation";

const REVIEW_STATUSES = [
  "pending",
  "additional_info_required",
  "refund_recommended",
  "closed",
] as const;

export async function updateCountryMismatchReviewAction(
  formData: FormData,
): Promise<void> {
  const destination = "/admin/payments?result=failed";
  const access = await getAdminAccess();
  if (access.status !== "authorized") redirect(destination);

  const paymentId = parseUuid(formData.get("paymentId"));
  const reviewStatus = parseChoice(
    typeof formData.get("reviewStatus") === "string"
      ? String(formData.get("reviewStatus"))
      : undefined,
    REVIEW_STATUSES,
  );
  const reason = parseReason(formData.get("reason"));
  if (!paymentId || !reviewStatus || !reason) {
    redirect("/admin/payments?result=invalid");
  }

  try {
    const { error } = await access.supabase.rpc(
      "admin_update_country_mismatch_review",
      {
        p_payment_id: paymentId,
        p_review_status: reviewStatus,
        p_reason: reason,
      },
    );
    if (error) {
      console.error("Country-mismatch review update failed.", {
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
    console.error("Country-mismatch review update was unavailable.");
    redirect(destination);
  }

  revalidatePath("/admin/payments");
  redirect("/admin/payments?result=success");
}

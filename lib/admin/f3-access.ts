import "server-only";

import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getAdminAccess, type AdminAccessResult } from "@/lib/admin/access";

export async function requireAdminPageAccess(): Promise<
  Extract<AdminAccessResult, { status: "authorized" }>
> {
  await connection();
  const access = await getAdminAccess();

  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "email-unconfirmed") redirect("/account");
  if (access.status === "forbidden") notFound();
  if (access.status !== "authorized") redirect("/admin?access=unavailable");

  return access;
}

export async function isPlatformOwner(
  supabase: Extract<
    AdminAccessResult,
    { status: "authorized" }
  >["supabase"],
): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc(
      "is_current_user_platform_owner",
    );
    if (error || typeof data !== "boolean") {
      console.error("Platform-owner authorization lookup failed.", {
        code:
          typeof error?.code === "string" && /^[0-9A-Z]{5}$/i.test(error.code)
            ? error.code.toUpperCase()
            : "unknown",
      });
      return false;
    }
    return data;
  } catch {
    console.error("Platform-owner authorization lookup was unavailable.");
    return false;
  }
}

import "server-only";

import { notFound, redirect } from "next/navigation";
import { getMemberDashboardAccess } from "@/lib/member/dashboard";

export async function requireMemberPageAccess() {
  const access = await getMemberDashboardAccess();

  if (access.status === "unauthenticated") {
    redirect("/login");
  }
  if (access.status === "email-unconfirmed") {
    redirect("/account");
  }
  if (access.status === "forbidden") {
    notFound();
  }

  return access;
}

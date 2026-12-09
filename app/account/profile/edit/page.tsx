import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import MemberShell from "@/app/account/_components/member-shell";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import { getResumeDestination } from "@/lib/onboarding/data";

export default function EditMemberProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Checking your profile editing access...</p>
        </main>
      }
    >
      <EditMemberProfilePageContent />
    </Suspense>
  );
}

async function EditMemberProfilePageContent() {
  await connection();
  const access = await requireMemberPageAccess();

  if (access.status === "unavailable") {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t verify your profile access. Refresh the page to try
          again.
        </p>
      </main>
    );
  }

  const isPendingDraft =
    access.accountStatus === "pending" &&
    ["draft", "incomplete", "payment_pending", "changes_required"].includes(
      access.profileStatus ?? "",
    );

  if (isPendingDraft) {
    const destination = await getResumeDestination(access.supabase, access.userId);
    if (destination.ok) {
      redirect(destination.values);
    }

    return (
      <MemberShell email={access.email} title="Edit Profile">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t determine the next profile section. Your saved
          information has not been changed.
        </p>
      </MemberShell>
    );
  }

  return (
    <MemberShell
      description="Profile changes follow the existing onboarding and moderation workflow."
      email={access.email}
      title="Edit Profile"
    >
      <section className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7">
        <h2 className="font-serif text-2xl font-semibold">
          {access.profileStatus === "under_review"
            ? "Your profile is under review"
            : access.profileStatus === "approved"
              ? "Approved profile details are read-only"
              : "Profile editing is unavailable"}
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
          {access.profileStatus === "approved"
            ? "An approved-profile revision workflow is not available yet. Public profile details will not be changed directly. You can still manage eligible photos and partner preferences."
            : "No profile edits were made. Check your profile status or contact support if you believe this is an error."}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            className="inline-flex min-h-11 items-center rounded-lg border border-[#d6c49e] px-4 py-2 text-sm font-semibold hover:bg-[#fbf8f0]"
            href="/onboarding/photos"
          >
            Manage Photos
          </Link>
          <Link
            className="inline-flex min-h-11 items-center rounded-lg border border-[#d6c49e] px-4 py-2 text-sm font-semibold hover:bg-[#fbf8f0]"
            href="/account/preferences"
          >
            Partner Preferences
          </Link>
        </div>
      </section>
    </MemberShell>
  );
}

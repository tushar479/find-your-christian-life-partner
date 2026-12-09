import { Suspense } from "react";
import { connection } from "next/server";
import MemberShell from "@/app/account/_components/member-shell";
import { requireMemberPageAccess } from "@/lib/member/page-access";

export default function MemberSettingsPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading your settings...</p>
        </main>
      }
    >
      <MemberSettingsPageContent />
    </Suspense>
  );
}

async function MemberSettingsPageContent() {
  await connection();
  const access = await requireMemberPageAccess();

  if (access.status === "unavailable") {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t verify your account. Refresh the page to try again.
        </p>
      </main>
    );
  }

  return (
    <MemberShell
      description="Settings features will be introduced in later implementation phases."
      email={access.email}
      title="Settings"
    >
      <section className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7">
        <h2 className="font-serif text-2xl font-semibold">
          Account settings are coming soon
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
          Privacy controls, security settings, and account deletion are not
          available here yet. No settings have been changed.
        </p>
        <ul className="mt-5 grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
          {["Privacy", "Security", "Account deletion"].map((item) => (
            <li
              className="flex items-center justify-between rounded-lg bg-[#f8f6f1] p-4"
              key={item}
            >
              <span>{item}</span>
              <span className="text-xs font-medium">Coming soon</span>
            </li>
          ))}
        </ul>
      </section>
    </MemberShell>
  );
}

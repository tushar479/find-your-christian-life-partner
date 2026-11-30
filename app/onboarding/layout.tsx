import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import OnboardingShell from "@/app/onboarding/_components/onboarding-shell";
import { getOnboardingAccess } from "@/lib/onboarding/auth";

type OnboardingLayoutProps = {
  children: React.ReactNode;
};

export default function OnboardingLayout({
  children,
}: OnboardingLayoutProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f8f6f1] px-4 py-10 text-slate-900">
          <p className="mx-auto mt-12 max-w-xl" role="status">
            Checking your sign-in...
          </p>
        </main>
      }
    >
      <OnboardingLayoutContent>{children}</OnboardingLayoutContent>
    </Suspense>
  );
}

async function OnboardingLayoutContent({
  children,
}: OnboardingLayoutProps) {
  await connection();
  const access = await getOnboardingAccess();

  if (access.status === "unauthenticated") {
    redirect("/login");
  }

  if (access.status === "email-unconfirmed") {
    return (
      <main className="min-h-screen bg-[#f8f6f1] px-4 py-10 text-slate-900 sm:px-6">
        <section
          aria-labelledby="email-required-heading"
          className="mx-auto mt-12 max-w-xl rounded-2xl border border-[#e5d9bd] bg-white p-6 shadow-sm sm:p-8"
          role="status"
        >
          <h1
            className="text-2xl font-semibold text-[#18314f]"
            id="email-required-heading"
          >
            Confirm your email first
          </h1>
          <p className="mt-3 leading-7 text-slate-700">
            Profile drafts are available after you confirm the email address
        associated with your account.
          </p>
          <Link
            className="mt-5 inline-flex rounded-lg bg-[#18314f] px-4 py-2.5 font-medium text-white hover:bg-[#10253e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
            href="/account"
          >
            Return to your account
          </Link>
        </section>
      </main>
    );
  }

  if (access.status === "unavailable") {
    return (
      <main className="min-h-screen bg-[#f8f6f1] px-4 py-10 text-slate-900 sm:px-6">
        <section
          aria-labelledby="session-check-heading"
          className="mx-auto mt-12 max-w-xl rounded-2xl border border-[#e5d9bd] bg-white p-6 shadow-sm sm:p-8"
          role="alert"
        >
          <h1
            className="text-2xl font-semibold text-[#18314f]"
            id="session-check-heading"
          >
            We couldn&apos;t verify your sign-in
          </h1>
          <p className="mt-3 leading-7 text-slate-700">
            Refresh the page to try again. Your saved draft has not been
            changed.
          </p>
          <Link
            className="mt-5 inline-flex rounded-lg border border-slate-300 px-4 py-2.5 font-medium text-[#18314f] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
            href="/login"
          >
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  return <OnboardingShell>{children}</OnboardingShell>;
}
